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
  for (const asset of selected) {
    const id = asset.dateAdded;
    const start = getStartDate(asset);
    const finalDeposit = finalCashDepositDate(asset);
    const cashFrom = finalDeposit < times.at(-1)
      ? times.findIndex(time => time > finalDeposit)
      : Infinity;
    const deposits = scheduledAmounts(asset, asset.originalDeposit, times, now);
    const assetEvents = sorted.filter(event =>
      event.assetId != null && event.assetId === id && event.date >= start);
    const values = {};
    const annualRates = {};
    const grossRates = {};
    for (const key of keys) {
      grossRates[key] = getGrossRate(asset, key);
      annualRates[key] = tax.get(id)?.[key]?.netRate ?? grossRates[key];
      values[key] = Forecast.projectAsset({
        opening: Number(asset.value) || 0,
        annualReturn: annualRates[key],
        fee: tax.get(id)?.[key],
        start: start <= now ? times[0] : start,
        times, deposits, cashFrom, events: assetEvents,
      });
      values[key].forEach((value, i) => { totals[key][i] += value; });
    }
    if (!asset.excludeNetCashflow) {
      deposits.forEach((amount, i) => { transfers[i] += amount; });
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
      details.push({ id, name: asset.name, ...values, cashFrom, annualRates, grossRates, tax: tax.get(id) });
    }
  }

  if (maturedCash) {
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

function buildForecastScenarios(yearsOverride = null, opts: { passiveOnly?: boolean; includeBreakdown?: boolean; chartOnly?: boolean } = {}) {
  const { passiveOnly = false, includeBreakdown = false } = opts;
  const labels = yearsOverride > 0 ? getForecastLabels(yearsOverride) : getGoalLabels();
  const times = labels.map(Number);
  const selected = passiveOnly ? assets.filter(a => a.includeInPassive !== false) : assets;
  const { totals, transfers, details } = projectPortfolio(
    selected, times, scenarioEventsEnabled ? simEvents : [], SCENARIO_KEYS, includeBreakdown,
  );

  if (!passiveOnly) {
    const now = Date.now();
    const flows = times.map(() => 0);
    for (const item of incomes) {
      scheduledAmounts(item, item.amount, times, now).forEach((amount, i) => { flows[i] += amount; });
    }
    for (const item of expenses) {
      scheduledAmounts(item, item.amount, times, now).forEach((amount, i) => { flows[i] -= amount; });
    }

    for (const loan of liabilities) {
      const start = getStartDate(loan);
      let active = start <= now;
      let month = Forecast.elapsedMonths(start, now);
      let balance = active ? calculateCurrentLiability(loan, now) : loan.value;
      const outstanding = times.map((time, i) => {
        if (!active && time < start) return 0;
        if (active && i > 0 && balance > 0) {
          const step = Forecast.loanMonth(loan, balance, ++month);
          balance = step.balance;
          transfers[i] += step.payment;
        }
        active = true;
        return -balance;
      });
      if (includeBreakdown) {
        details.push({
          name: loan.name || "Liability", isLiability: true,
          base: outstanding, low: outstanding, high: outstanding,
        });
      }
      for (const key of SCENARIO_KEYS) {
        outstanding.forEach((value, i) => { totals[key][i] += value; });
      }
    }

    // With income recorded, use the remaining cash, not gross income plus
    // the investments and principal repayments already funded by that cash.
    const trackIncome = incomes.some(item => item.amount > 0 && DEPOSIT_MONTH_STEPS[item.frequency]);
    let running = 0;
    const cash = flows.map((amount, i) => {
      running += amount - (trackIncome ? transfers[i] : 0);
      return running;
    });
    for (const key of SCENARIO_KEYS) {
      cash.forEach((value, i) => { totals[key][i] += value; });
    }
    if (includeBreakdown && cash.some(value => value !== 0)) {
      details.push({
        id: "__cashflow_surplus__", name: "Cumulative cash balance",
        base: cash, low: cash, high: cash, isIncomeSurplus: true,
      });
    }
  }

  const scenarios: { labels: Date[]; base: number[]; low: number[]; high: number[]; currentBaseline: number; minSeriesValue: number; assetDetails?: typeof details } = {
    labels, ...totals,
    minSeriesValue: Math.min(...totals.base, ...totals.low, ...totals.high),
    currentBaseline: passiveOnly ? calculatePassiveWorth() : calculateNetWorth(),
  };
  if (includeBreakdown) scenarios.assetDetails = details;
  if (!passiveOnly && !opts.chartOnly) lastForecastScenarios = scenarios;
  return scenarios;
}

function getSnapshotForecastSeries(scenarios, scenario = "base") {
  // Save only investment growth between points. Cash, debt payments, new
  // holdings and one-off events belong to their exact forecast boundaries.
  const growth = scenarios.labels.map(() => 0);
  for (const row of scenarios.assetDetails) {
    if (!row.annualRates) continue;
    const step = Forecast.growthStep(row.annualRates[scenario], row.tax?.[scenario]);
    for (let i = 1; i < growth.length; i++) {
      const opening = row[scenario][i - 1];
      growth[i] += step(opening) - opening;
    }
  }
  return scenarios.labels.map((label, index) => ({
    date: label.toISOString(),
    value: scenarios[scenario][index],
    growth: growth[index],
  }));
}

// Compare at currency precision, keeping full precision during compounding.
function reachesGoal(value: number) {
  return Math.round(value * 100) >= Math.round(goalValue * 100);
}

function getGoalAchievementDatesFromScenarios(scenarios) {
  if (!scenarios || !(goalValue > 0)) {
    return { low: null, base: null, high: null };
  }
  const findHitDate = (series) => {
    if (!Array.isArray(series)) return null;
    for (let i = 0; i < series.length; i++) {
      if (reachesGoal(series[i])) {
        const label = scenarios.labels?.[i];
        return label instanceof Date ? label.toISOString() : null;
      }
    }
    return null;
  };
  return {
    low: findHitDate(scenarios.low),
    base: findHitDate(scenarios.base),
    high: findHitDate(scenarios.high),
  };
}

function getCurrentGoalAchievementDates() {
  const scenarios = lastForecastScenarios || buildForecastScenarios();
  return getGoalAchievementDatesFromScenarios(scenarios);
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
