const calculateCurrentValue = (asset: Asset, now = Date.now()): number => {
  if (!asset) return 0;
  const start = getStartDate(asset);
  if (now < start) return 0;
  const value = Number.parseFloat(String(asset.value));
  return Number.isFinite(value) ? value : 0;
};

const getPassiveIncomeTargetDate = () => {
  const today = startOfToday();
  if (Number.isFinite(passiveIncomeAsOf)) {
    return Math.max(passiveIncomeAsOf, today);
  }
  return today;
};

// Keep every segment on the same calendar. An event on 28 February
// must not move a 31 January investment's next anniversary to 28 March.
const passiveMonthsAt = (start, time) => {
  if (time <= start) return 0;
  const origin = new Date(start);
  const anniversary = offset => {
    const date = new Date(addMonthsForDeposit(start, offset, origin.getDate()));
    return date.setHours(origin.getHours(), origin.getMinutes(), origin.getSeconds(), origin.getMilliseconds());
  };
  let months = Forecast.elapsedMonths(start, time);
  if (months > 0 && time < anniversary(months)) months--;
  const previous = anniversary(months);
  const next = anniversary(months + 1);
  return months + (time - previous) / (next - previous);
};

const applyPassiveGrowth = (value, fromTime, toTime, annualRate, start = fromTime, fee = null) => {
  if (!(toTime > fromTime) || !Number.isFinite(value)) return value || 0;
  const years = (passiveMonthsAt(start, toTime) - passiveMonthsAt(start, fromTime)) / 12;
  if (!(years > 0)) return value || 0;
  if (fee?.annualFeeCap > 0 && fee.annualFeeRate > 0) {
    const applyGrowth = Forecast.growthStep(annualRate, fee);
    const months = years * 12;
    const whole = Math.floor(months);
    for (let i = 0; i < whole; i++) value = applyGrowth(value);
    return months > whole ? Forecast.growthStep(annualRate, fee, months - whole)(value) : value;
  }
  const rateDecimal = (parseFloat(annualRate) || 0) / 100;
  if (rateDecimal === 0) return value || 0;
  const base = 1 + rateDecimal;
  if (base <= 0) return 0;
  const factor = Math.pow(base, years);
  if (!Number.isFinite(factor)) return value || 0;
  return (value || 0) * factor;
};

const applyEventToValue = (value, event) => {
  if (!event) return value || 0;
  if (event.isPercent) {
    const factor = 1 + (parseFloat(event.amount) || 0) / 100;
    return (value || 0) * factor;
  }
  return (value || 0) + (parseFloat(event.amount) || 0);
};

const calculatePassiveAssetValueAt = (
  asset,
  targetTs,
  eventsByAsset,
  nowTs = Date.now(),
) => {
  if (!asset) return 0;
  const startTimestamp = getStartDate(asset);
  if (!(targetTs >= startTimestamp)) return 0;
  const assetEventsRaw = eventsByAsset.get(asset.dateAdded) || [];
  const relevantEvents = [];
  for (let i = 0; i < assetEventsRaw.length; i++) {
    const ev = assetEventsRaw[i];
    if (!ev) continue;
    if (ev.date < startTimestamp) continue;
    if (ev.date > targetTs) break;
    relevantEvents.push(ev);
  }

  const cutoff = Math.min(targetTs, nowTs);
  let value;
  let referenceTime;
  if (cutoff >= startTimestamp) {
    value = calculateCurrentValue(asset, cutoff);
    for (let i = 0; i < relevantEvents.length; i++) {
      const ev = relevantEvents[i];
      if (ev.date > cutoff) break;
      value = applyEventToValue(value, ev);
    }
    referenceTime = cutoff;
  } else {
    value = parseFloat(asset.value) || 0;
    for (let i = 0; i < relevantEvents.length; i++) {
      const ev = relevantEvents[i];
      if (ev.date > startTimestamp) break;
      value = applyEventToValue(value, ev);
    }
    referenceTime = startTimestamp;
  }

  if (targetTs <= referenceTime) return value || 0;

  let prevTime = referenceTime;
  const end = guaranteeEnd(asset);
  const grow = (opening, from, to) => {
    const detail = computeAssetTaxDetails(from).projected.get(asset.dateAdded)?.base;
    const rate = detail?.netRate ?? getGrossRate(asset, "base", from);
    return applyPassiveGrowth(opening, from, to, rate, referenceTime, detail);
  };
  const growThroughTerm = (opening, from, to) => from < end && end < to
    ? grow(grow(opening, from, end), end, to)
    : grow(opening, from, to);
  for (let i = 0; i < relevantEvents.length; i++) {
    const ev = relevantEvents[i];
    if (ev.date <= referenceTime) continue;
    if (ev.date > targetTs) break;
    value = growThroughTerm(value, prevTime, ev.date);
    prevTime = ev.date;
    value = applyEventToValue(value, ev);
  }
  if (targetTs > prevTime) {
    value = growThroughTerm(value, prevTime, targetTs);
  }
  return value || 0;
};

const liabilityBalanceAfterMonths = (liability, months) => {
  let balance = liability.value;
  for (let month = 1; month <= months && balance > 0; month++) {
    balance = Forecast.loanMonth(liability, balance, month).balance;
  }
  return balance;
};

const calculateCurrentLiability = (liability: Liability, now = Date.now()): number => {
  if (!liability) return 0;
  const start = getStartDate(liability);
  if (now < start) return 0;
  const months = Forecast.elapsedMonths(start, now);
  return liabilityBalanceAfterMonths(liability, months);
};

type Holdings = Pick<Profile, "assets" | "liabilities">;

function profileWorth({ assets, liabilities }: Holdings, now = Date.now()): number {
  const totalAssets = assets.reduce(
    (sum, asset) => sum + calculateCurrentValue(asset, now),
    0,
  );
  const totalLiabilities = liabilities.reduce(
    (sum, liability) => sum + calculateCurrentLiability(liability, now),
    0,
  );
  return totalAssets - totalLiabilities;
}

function calculateNetWorth(now = Date.now()): number {
  return profileWorth({ assets, liabilities }, now);
}

function calculatePassiveWorth(now = Date.now()) {
  return assets.reduce((sum, asset) => {
    if (!asset || asset.includeInPassive === false) return sum;
    return sum + calculateCurrentValue(asset, now);
  }, 0);
}

// A chart point represents the opening of a month. Rebuild on each forecast
// so a tab left open over a month boundary never reuses stale dates.
