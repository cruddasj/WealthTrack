function invalidateGoalForecast() {
  lastForecastScenarios = null;
}

function refreshGoalForecast(): ForecastResult {
  lastForecastScenarios = buildForecastScenarios(null, { includeBreakdown: true });
  return lastForecastScenarios;
}

function updateWealthChart() {
  const hasData = assets.length > 0 || liabilities.length > 0 || incomes.length > 0;
  $("wealthChart").hidden = !hasData;
  if ($("forecastBrowse")) $("forecastBrowse").hidden = !hasData;
  if ($("wealthChartMessage")) $("wealthChartMessage").hidden = hasData;
  if (!hasData) {
    invalidateGoalForecast();
    clearWealthChart();
    updateFuturePortfolioCard();
    updateInflationImpactCard();
    updateFireForecastCard();
    updateForecastRecommendationsCard();
    refreshFireProjection();
    return;
  }

  const goal = refreshGoalForecast();
  const { labels, base, low, high, currentBaseline } = goal;
  const { hits, end } = goalWindow([low, base, high]);
  drawForecast(goal, end, hits);
  renderForecastControls(labels, hits, currentBaseline, years => {
    // A fixed range ends on a whole month even for a December goal.
    const range = years ? buildForecastScenarios(years, { includeBreakdown: true }) : goal;
    renderForecastRange(range, years);
  });
  updateForecastRecommendationsCard(labels, low, base, high, currentBaseline);
  updateFuturePortfolioCard(goal);
  updateInflationImpactCard(goal);
  updateProgressCheckResult();
  refreshFireProjection();
  updateFireForecastCard();
}
