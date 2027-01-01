type FinancialChange = "profile" | "asset" | "income" | "expense" | "liability" | "event" | "tax";

// Only call this after a model change. Sorting and filtering render rows directly.
function refreshFinancialViews(change: FinancialChange, labelsOnly = false) {
  const all = change === "profile";
  const holdings = all || change === "asset";
  const debt = all || change === "liability";
  const rates = holdings || change === "tax";
  if (rates && !labelsOnly) invalidateTaxCache();

  if (rates) renderAssets();
  if (all || change === "income") renderIncomes();
  if (all || change === "expense") renderExpenses();
  if (debt) renderLiabilities();
  if (holdings || change === "event") renderEvents();
  if (holdings) {
    renderEventAssetOptions();
    renderTaxCalculatorOptions();
    renderStressAssetOptions();
    renderPassiveAssetPickerOptions();
    renderAssetBreakdownChart();
  }
  if (holdings || debt) updateTotals();
  if (change !== "event" && change !== "tax") updateNetCashFlowCard();

  refreshFinancialReview(change);
  // Picker refreshes can prune deleted assets from the saved selection.
  persist();
  if (!labelsOnly) {
    updateWealthChart();
  } else if (holdings || debt) {
    updateFuturePortfolioCard();
  }
  if (rates || change === "event") updatePassiveIncome(false);
  if (all) renderSnapshots();
  else if (holdings || debt) {
    updateSnapshotComparisonCard();
    renderMobileComparison();
  }
  if (change !== "tax" && !labelsOnly) updateEmptyStates();
}
