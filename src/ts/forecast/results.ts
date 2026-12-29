// Compare at currency precision, keeping full precision during compounding.
function reachesGoal(value: number) {
  return Math.round(value * 100) >= Math.round(goalValue * 100);
}

function firstGoalIndex(series: number[]) {
  return goalValue > 0 && Array.isArray(series) ? series.findIndex(reachesGoal) : -1;
}

function goalWindow(series: number[][]) {
  const hits = series.map(firstGoalIndex);
  const end = series[0].length - 1;
  const lastHit = Math.max(...hits);
  return { hits, end: lastHit < 0 ? end : Math.min(end, lastHit + 6) };
}

function forecastGoalDates(result: ForecastResult) {
  const dateFor = (series: number[]) => result.labels?.[firstGoalIndex(series)] ?? null;
  return {
    low: dateFor(result.low),
    base: dateFor(result.base),
    high: dateFor(result.high),
  };
}

function getGoalAchievementDatesFromScenarios(result: ForecastResult | null) {
  const dates = result && forecastGoalDates(result);
  return {
    low: dates?.low?.toISOString() ?? null,
    base: dates?.base?.toISOString() ?? null,
    high: dates?.high?.toISOString() ?? null,
  };
}

function getCurrentGoalAchievementDates() {
  const scenarios = lastForecastScenarios || buildForecastScenarios();
  return getGoalAchievementDatesFromScenarios(scenarios);
}

function calculateMilestone(lowValue: number, baseValue: number, highValue: number) {
  const availableValues = [lowValue, baseValue, highValue].filter((v) =>
    Number.isFinite(v),
  );
  if (availableValues.length === 0) return null;

  const average =
    availableValues.reduce((sum, value) => sum + value, 0) /
    availableValues.length;

  const roundedDefault = Math.round(average / 10000) * 10000;
  let milestoneTarget = roundedDefault;
  let milestoneSource = "rounded";

  if (Number.isFinite(highValue) && average >= 200000) {
    const optimisticCandidate = Math.ceil(average / 100000) * 100000;
    const hasHeadroom =
      optimisticCandidate > milestoneTarget &&
      optimisticCandidate > 0 &&
      highValue >= optimisticCandidate;
    const notTooFar =
      optimisticCandidate - average <= Math.max(average * 0.12, 200000);
    const meaningfulJump = optimisticCandidate - milestoneTarget >= 50000;
    if (hasHeadroom && notTooFar && meaningfulJump) {
      milestoneTarget = optimisticCandidate;
      milestoneSource = "stretch";
    }
  }

  const optimistic = milestoneTarget > average;

  return { average, milestoneTarget, milestoneSource, optimistic };
}

function inflationValues(value: number, rate: number, months: number) {
  const factor = Math.pow(1 + rate, months / 12);
  return { present: value / factor, future: value * factor };
}
