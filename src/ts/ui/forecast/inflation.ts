function updateInflationImpactCard(projection = lastForecastScenarios) {
  const lowEl = $("inflLow"),
    expEl = $("inflExpected"),
    highEl = $("inflHigh");
  const lowYearEl = $("inflLowYear"),
    expYearEl = $("inflExpectedYear"),
    highYearEl = $("inflHighYear");
  const lowEqEl = $("inflLowEq"),
    expEqEl = $("inflExpectedEq"),
    highEqEl = $("inflHighEq");
  const rateInput = $("inflationRate");
  const container = $("inflationImpactCard");
  if (!lowEl || !expEl || !highEl || !container) return;
  const hasPrereq =
    goalValue > 0 && (assets.length > 0 || liabilities.length > 0);
  const rate =
    Math.max(0, parseFloat(rateInput?.value ?? inflationRate) || 0) / 100;
  const hits = projection && goalValue > 0 ? forecastGoalDates(projection) : null;
  const valuesFor = (date: Date | null) => date
    ? inflationValues(goalValue, rate, projection.labels.indexOf(date))
    : null;
  const missText = () => {
    const y = getGoalTargetYear();
    return y ? `Not met by ${y}` : "Not met in 30 years";
  };
  const setVal = (el, yearEl, date, val) => {
    if (!el) return;
    if (!date) {
      el.textContent = missText();
      el.className = "mt-1 text-red-600";
      if (yearEl) yearEl.textContent = "";
    } else {
      el.textContent = fmtCurrency(val || 0);
      el.className = "mt-1 text-green-500";
      if (yearEl) {
        yearEl.textContent = `Year: ${new Date(date).getFullYear()}`;
        yearEl.className = "text-xs text-gray-500 dark:text-gray-400";
      }
    }
  };
  if (!hasPrereq) {
    if (lowEl) {
      lowEl.textContent = "N/A";
      lowEl.className = "mt-1";
    }
    if (expEl) {
      expEl.textContent = "N/A";
      expEl.className = "mt-1";
    }
    if (highEl) {
      highEl.textContent = "N/A";
      highEl.className = "mt-1";
    }
    if (lowYearEl) lowYearEl.textContent = "";
    if (expYearEl) expYearEl.textContent = "";
    if (highYearEl) highYearEl.textContent = "";
    if (lowEqEl) lowEqEl.textContent = "";
    if (expEqEl) expEqEl.textContent = "";
    if (highEqEl) highEqEl.textContent = "";
    return;
  }
  const low = valuesFor(hits?.low);
  const base = valuesFor(hits?.base);
  const high = valuesFor(hits?.high);
  setVal(lowEl, lowYearEl, hits?.low, low?.present);
  setVal(expEl, expYearEl, hits?.base, base?.present);
  setVal(highEl, highYearEl, hits?.high, high?.present);
  if (lowEqEl)
    lowEqEl.textContent = hits?.low
      ? `Equivalent that year: ${fmtCurrency(low?.future || 0)}`
      : "";
  if (expEqEl)
    expEqEl.textContent = hits?.base
      ? `Equivalent that year: ${fmtCurrency(base?.future || 0)}`
      : "";
  if (highEqEl)
    highEqEl.textContent = hits?.high
      ? `Equivalent that year: ${fmtCurrency(high?.future || 0)}`
      : "";
}
