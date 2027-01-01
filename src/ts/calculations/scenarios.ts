function getForecastLabels(years) {
  const now = new Date();
  return Array.from({ length: years * 12 + 1 }, (_, i) =>
    new Date(now.getFullYear(), now.getMonth() + i, 1));
}

function scheduledAmounts(item, amount, times, now) {
  const iterator = createDepositIterator({
    ...item, originalDeposit: amount,
  }, now);
  return times.map(time => iterator?.consumeBefore(time) || 0);
}

// Both stress tests and the main chart use the same start, contribution and
// event ordering. A stress run only needs one scenario and its selected assets.
function projectPortfolio(selected, times, events, keys, includeBreakdown = false) {
  const now = Date.now();
  const totals = Object.fromEntries(keys.map(key => [key, times.map(() => 0)])) as Record<"base" | "low" | "high", number[]>;
  const transfers = times.map(() => 0);
  const details = [];
  let maturedCash;
  const tax = computeAssetTaxDetails().projected;
  const sorted = [...events].sort((a, b) => a.date - b.date);
  // Process term accounts before their ongoing destinations, regardless of
  // display order. Internal proceeds are separate from out-of-pocket deposits.
  const incoming = new Map<Asset, Record<string, number[]>>();
  function credit(target: Asset, key: string, index: number, amount: number) {
    if (!incoming.has(target)) incoming.set(target, {});
    const row = incoming.get(target);
    row[key] ??= times.map(() => 0);
    row[key][index] += amount;
  }
  const ordered = selected.some(a => a.guarantee?.balanceTo || a.guarantee?.depositTo)
    ? [...selected].sort((a, b) => Number(!!b.guarantee?.until) - Number(!!a.guarantee?.until)) : selected;
  for (const asset of ordered) {
    const id = asset.dateAdded;
    const start = getStartDate(asset);
    const cutoff = cashCutoff(asset);
    const cashFrom = cutoff < times.at(-1)
      ? times.findIndex(time => time > cutoff)
      : Infinity;
    const destination = maturityTarget(asset, asset.guarantee?.balanceTo, selected);
    const redirect = maturityTarget(asset, asset.guarantee?.depositTo, selected);
    const { own: deposits, outgoing } = maturityDeposits(asset, times, now, !!redirect);
    const assetEvents = sorted.filter(event =>
      event.assetId != null && event.assetId === id && event.date >= start);
    const end = guaranteeEnd(asset);
    const opening = tax.get(id)?.base;
    const fixed = end > Math.max(start, now)
      ? { end, rate: opening?.netRate ?? asset.guarantee.rate, fee: opening }
      : undefined;
    // An open-ended guarantee has no future rate change to price.
    const expires = fixed && Number.isFinite(end);
    const rates = expires ? computeAssetTaxDetails(end).projected.get(id) : tax.get(id);
    const values = {};
    const annualRates = {};
    const grossRates = {};
    for (const key of keys) {
      grossRates[key] = getGrossRate(asset, key, expires ? end : Math.max(start, now));
      annualRates[key] = rates?.[key]?.netRate ?? grossRates[key];
      values[key] = Forecast.projectAsset({
        opening: Number(asset.value) || 0,
        annualReturn: annualRates[key],
        fee: rates?.[key], fixed,
        start: start <= now ? times[0] : start,
        times, cashFrom, events: assetEvents,
        transferAtMaturity: destination ? amount => credit(destination, key, cashFrom, amount) : undefined,
        deposits: incoming.has(asset)
          ? deposits.map((value, i) => value + (incoming.get(asset)[key]?.[i] ?? 0)) : deposits,
      });
      if (outgoing) outgoing.forEach((amount, i) => credit(redirect, key, i, amount));
      values[key].forEach((value, i) => { totals[key][i] += value; });
    }
    if (!asset.excludeNetCashflow) {
      deposits.forEach((amount, i) => { transfers[i] += amount + (outgoing?.[i] ?? 0); });
    }
    if (includeBreakdown) {
      // Totals already include the proceeds. Only move them in the breakdown.
      if (Number.isFinite(cashFrom)) {
        maturedCash ??= Object.fromEntries(keys.map(key => [key, times.map(() => 0)]));
        for (const key of keys) {
          for (let i = cashFrom; i < times.length; i++) {
            maturedCash[key][i] += values[key][i];
            values[key][i] = 0;
          }
        }
      }
      details.push({ id, destination, get name() { return asset.name; }, ...values, cashFrom, annualRates, grossRates, tax: rates, fixed });
    }
  }

  if (includeBreakdown && ordered !== selected) {
    const order = new Map(selected.map((a, i) => [a.dateAdded, i] as const));
    details.sort((a, b) => Number(order.get(a.id)) - Number(order.get(b.id)));
  }
  if (maturedCash && Object.values(maturedCash).some((line: number[]) => line.some(Boolean))) {
    details.push({ name: "Cash from matured accounts", isMaturedCash: true, ...maturedCash });
  }

  // Global shocks are one-off cash adjustments. A percentage applies to the
  // balance at the event, never to subsequent deposits.
  const globalEvents = sorted.filter(event => event.assetId == null);
  if (globalEvents.length) {
    const adjustments = {};
    for (const key of keys) {
      let cash = 0;
      let next = 0;
      adjustments[key] = times.map((time, i) => {
        while (next < globalEvents.length && globalEvents[next].date <= time) {
          const event = globalEvents[next++];
          cash += event.isPercent ? (totals[key][i] + cash) * event.amount / 100 : event.amount;
        }
        totals[key][i] += cash;
        return cash;
      });
    }
    if (includeBreakdown) {
      details.push({ id: "__global_events__", name: "One-off events (net)", ...adjustments, isGlobalEvent: true });
    }
  }
  return { totals, transfers, details };
}

function getSnapshotForecastSeries(scenarios, scenario = "base") {
  // Save only investment growth between points. Cash, debt payments, new
  // holdings and one-off events belong to their exact forecast boundaries.
  const growth = scenarios.labels.map(() => 0);
  for (const row of scenarios.assetDetails) {
    if (!row.annualRates) continue;
    const step = Forecast.periodGrowth(row.annualRates[scenario], row.tax?.[scenario], row.fixed);
    for (let i = 1; i < growth.length; i++) {
      const opening = row[scenario][i - 1];
      growth[i] += step(opening, +scenarios.labels[i - 1], +scenarios.labels[i]) - opening;
    }
  }
  return scenarios.labels.map((label, index) => ({
    date: label.toISOString(),
    value: scenarios[scenario][index],
    growth: growth[index],
  }));
}

function describeGoalDateImpact(baseDateIso, comparedDateIso) {
  if (!baseDateIso && !comparedDateIso) {
    return {
      impactLabel: "Not projected in either view",
      impactClass: "text-gray-600 dark:text-gray-300",
    };
  }
  if (!baseDateIso && comparedDateIso) {
    return {
      impactLabel: "Now projected (was not previously met)",
      impactClass: "text-green-600 dark:text-green-400",
    };
  }
  if (baseDateIso && !comparedDateIso) {
    return {
      impactLabel: "No longer projected within the forecast horizon",
      impactClass: "text-red-600 dark:text-red-400",
    };
  }

  const baseDate = Date.parse(baseDateIso);
  const comparedDate = Date.parse(comparedDateIso);
  if (!Number.isFinite(baseDate) || !Number.isFinite(comparedDate)) {
    return {
      impactLabel: "Date comparison unavailable",
      impactClass: "text-gray-600 dark:text-gray-300",
    };
  }

  const dayDiff = Math.round((comparedDate - baseDate) / (1000 * 60 * 60 * 24));
  if (Math.abs(dayDiff) <= 15) {
    return {
      impactLabel: "On roughly the same timeline",
      impactClass: "text-blue-600 dark:text-blue-400",
    };
  }

  const absMonths = Math.max(1, Math.round(Math.abs(dayDiff) / 30.44));
  const monthsLabel = `${absMonths} month${absMonths === 1 ? "" : "s"}`;
  if (dayDiff < 0) {
    return {
      impactLabel: `${monthsLabel} faster`,
      impactClass: "text-green-600 dark:text-green-400",
    };
  }
  return {
    impactLabel: `${monthsLabel} slower`,
    impactClass: "text-red-600 dark:text-red-400",
  };
}

function getGoalTargetYear() {
  return goalTargetDate ? new Date(goalTargetDate).getFullYear() : null;
}
// Whole-year charts can extend beyond the selected goal. Keep the final
// December closing payment but exclude January events and later growth.
function getGoalLabels() {
  const labels = getForecastLabels(getGoalHorizonYears());
  if (!goalTargetDate) return labels;
  const end = new Date(goalTargetDate);
  end.setHours(23, 59, 59, 999);
  const within = labels.filter(date => date <= end);
  if (!within.length) return [labels[0]];
  if (end.getDate() !== 1) within.push(end);
  return within;
}

function getGoalHorizonYears() {
  if (!goalTargetDate) return 30;
  const now = new Date();
  const target = new Date(goalTargetDate);
  const diff = (+target - +now) / (1000 * 60 * 60 * 24 * 365.25);
  return diff > 1 ? Math.ceil(diff) : 1;
}
