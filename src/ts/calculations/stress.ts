function generateRandomEvents(labels, assetIdSet = null) {
  if (!assets.length) return [];
  const events = [];
  const assetList = assetIdSet
    ? assets.filter((a) => assetIdSet.has(a.dateAdded))
    : assets;
  // One trial per twelve projected months. Partial years have proportionally
  // fewer chances of a shock. Never move a past shock into tomorrow.
  for (let i = 1; i < labels.length; i += 12) {
    const periods = labels.slice(i, i + 12);
    for (const asset of assetList) {
      const start = getStartDate(asset);
      const end = guaranteeEnd(asset);
      const maturity = finalCashDepositDate(asset);
      const eligible = periods.filter(date => date >= start && +date >= end && +date <= maturity);
      if (Math.random() >= 0.3 * eligible.length / 12) continue;
      const date = eligible[Math.floor(Math.random() * eligible.length)];
      events.push({
        name: asset.name,
        assetId: asset.dateAdded,
        amount: Math.max(-15, Math.min(15, randomNormal(0, 5))),
        isPercent: true,
        date: date.getTime(),
      });
    }
  }
  return events;
}

function forecastGoalDate(
  extraEvents = [],
  scenario = "base",
  assetIdSet = null,
) {
  const labels = getGoalLabels();
  const times = labels.map(Number);
  const selected = assetIdSet ? assets.filter(a => assetIdSet.has(a.dateAdded)) : assets;
  const events = [...(scenarioEventsEnabled ? simEvents : []), ...extraEvents];
  const { totals } = projectPortfolio(selected, times, events, [scenario]);
  const base = totals[scenario];
  const hitIdx = base.findIndex((v) => reachesGoal(v));
  return { hitDate: hitIdx >= 0 ? labels[hitIdx] : null };
}

function runStressTest(iterations, scenario, assetIds) {
  const labels = getGoalLabels();
  const runs = Number.isFinite(iterations) ? Math.max(5, Math.min(1000, Math.trunc(iterations))) : 100;
  const idSet = new Set(assetIds);
  const baseline = forecastGoalDate([], scenario, idSet).hitDate;
  const results = [];
  let sample = null;
  for (let i = 0; i < runs; i++) {
    const randomEvents = generateRandomEvents(labels, idSet);
    const { hitDate } = forecastGoalDate(randomEvents, scenario, idSet);
    results.push(hitDate);
    // Keep the events from the latest successful run, even if later trials miss.
    if (!sample || (hitDate && (!sample.hitDate || hitDate > sample.hitDate))) {
      sample = { events: randomEvents, hitDate };
    }
  }
  const reached = results.filter((d) => !!d).sort((a, b) => a - b);
  const pct = (reached.length / runs) * 100;
  const middle = Math.floor(reached.length / 2);
  const median = reached.length % 2
    ? reached[middle]
    : reached.length
      ? new Date((Number(reached[middle - 1]) + Number(reached[middle])) / 2)
      : null;
  return {
    runs,
    successes: reached.length,
    baseline,
    pct,
    earliest: reached[0] || null,
    median,
    latest: reached[reached.length - 1] || null,
    sample,
  };
}
