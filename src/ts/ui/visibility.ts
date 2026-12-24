function canRunStressTest() {
  return goalValue > 0 && goalTargetDate != null && assets.length > 0;
}

function updateEmptyStates() {
  const hasAssets = assets.length > 0;
  const hasIncome = incomes.length > 0;
  const hasExpenses = expenses.length > 0;
  const hasLiabs = liabilities.length > 0;
  const hasGoalData = goalValue > 0 || goalTargetDate;
  const hasGoal = goalValue > 0 && goalTargetDate;
  const canForecast = hasAssets || hasLiabs || hasIncome || hasExpenses;
  const goalInsightsAvailable = canForecast && hasGoal;
  const canStressTest = canRunStressTest();
  const hasAnyData =
    hasAssets ||
    hasIncome ||
    hasExpenses ||
    hasLiabs ||
    snapshots.length > 0 ||
    simEvents.length > 0 ||
    hasGoalData;
  const isFresh = !hasAnyData;
  const hasPortfolioInsights =
    hasAssets || hasIncome || hasExpenses || hasLiabs;

  // Save Snapshot gating
  const snapBtn = $("snapshotBtn");
  const snapHint = $("snapshotEmptyHint");
  if (snapBtn) snapBtn.disabled = !(hasAssets || hasLiabs);
  if (snapHint) snapHint.classList.toggle("hidden", hasAssets || hasLiabs);

  // Export gating
  const expBtn = $("exportBtn");
  const expHint = $("exportEmptyHint");
  if (expBtn) expBtn.disabled = !hasAnyData;
  if (expHint) expHint.classList.toggle("hidden", hasAnyData);

  // Events hint
  const evHint = $("eventsHint");
  if (evHint) evHint.classList.toggle("hidden", hasAssets || hasLiabs);

  // Hide full cards for brand-new users
  const ForecastCard = $("ForecastCard");
  const forecastGoalsCard = $("forecastGoalsCard");
  const forecastRecommendationsCard = $("forecastRecommendationsCard");
  if (ForecastCard) ForecastCard.hidden = !canForecast;
  if (forecastGoalsCard) forecastGoalsCard.hidden = !goalInsightsAvailable;
  if (forecastRecommendationsCard)
    forecastRecommendationsCard.hidden = !canForecast;
  const saveSnapCard = $("saveSnapshotCard");
  if (saveSnapCard) saveSnapCard.hidden = isFresh;
  if ($("newSnapshot")) $("newSnapshot").hidden = !hasAssets;
  const snapHistCard = $("snapshotHistoryCard");
  if (snapHistCard) snapHistCard.hidden = snapshots.length === 0;
  const progressCard = $("progressCheckCard");
  if (progressCard)
    progressCard.hidden = snapshots.length === 0 || !canForecast;
  const exportCard = $("exportCard");
  if (exportCard) exportCard.hidden = isFresh;
  const futurePortfolioCard = $("futurePortfolioCard");
  if (futurePortfolioCard) futurePortfolioCard.hidden = !hasAssets;
  const stressTestCard = $("StressTestCard");
  if (stressTestCard) stressTestCard.hidden = !canStressTest;
  if (!canStressTest) {
    const stressResult = $("stressTestResult");
    if (stressResult) {
      stressResult.className = "mt-4 text-sm";
      stressResult.innerHTML = "";
    }
  }
  const snapshotSection = $("snapshots");
  if (snapshotSection) snapshotSection.classList.toggle("hidden", isFresh);

  // Forecast navigation visibility
  const forecastBtn = document.querySelector(
    'nav button[data-target="forecasts"]',
  );
  if (forecastBtn) {
    const wasHidden = forecastBtn.classList.contains("hidden");
    forecastBtn.classList.toggle("hidden", !canForecast);
    if (canForecast && wasHidden) {
      forecastBtn.classList.add("fade-in");
      setTimeout(() => forecastBtn.classList.remove("fade-in"), 500);
    }
  }
  if (!canForecast && $("forecasts").classList.contains("active")) {
    navigateTo("data-entry");
  }

  // Portfolio navigation visibility
  const portfolioBtn = document.querySelector(
    'nav button[data-target="portfolio-analysis"]',
  );
  if (portfolioBtn) {
    const wasHidden = portfolioBtn.classList.contains("hidden");
    portfolioBtn.classList.toggle("hidden", !hasPortfolioInsights);
    if (hasPortfolioInsights && wasHidden) {
      portfolioBtn.classList.add("fade-in");
      setTimeout(() => portfolioBtn.classList.remove("fade-in"), 500);
    }
  }
  if (
    !hasPortfolioInsights &&
    $("portfolio-analysis").classList.contains("active")
  ) {
    navigateTo("data-entry");
  }

  const snapshotsBtn = document.querySelector(
    'nav button[data-target="snapshots"]',
  );
  const hasSnapshotAccess = !isFresh;
  if (snapshotsBtn) {
    const wasHidden = snapshotsBtn.classList.contains("hidden");
    snapshotsBtn.classList.toggle("hidden", !hasSnapshotAccess);
    if (hasSnapshotAccess && wasHidden) {
      snapshotsBtn.classList.add("fade-in");
      setTimeout(() => snapshotsBtn.classList.remove("fade-in"), 500);
    }
  }
  if (!hasSnapshotAccess && $("snapshots").classList.contains("active")) {
    navigateTo("data-entry");
  }
}

function updateNetCashFlowCard() {
  const card = $("netCashFlowCard");
  if (!card) return;
  const valueEl = $("netCashFlowValue");
  const emptyEl = $("netCashFlowEmpty");
  const tableContainer = $("netCashFlowTableContainer");
  const tableBody = $("netCashFlowTableBody");
  const incomeTotalEl = $("netCashFlowIncomeTotal");
  const expenseTotalEl = $("netCashFlowExpenseTotal");
  const netTotalEl = $("netCashFlowNetTotal");
  const today = Date.now();
  const isActive = (item) => getStartDate(item) <= today;
  const applyNetCashFlowColor = (value) => {
    if (!valueEl) return;
    valueEl.classList.remove(
      "text-green-600",
      "dark:text-green-400",
      "text-red-600",
      "dark:text-red-400",
      "text-gray-900",
      "dark:text-gray-100",
    );
    if (value > 0) {
      valueEl.classList.add("text-green-600", "dark:text-green-400");
    } else if (value < 0) {
      valueEl.classList.add("text-red-600", "dark:text-red-400");
    } else {
      valueEl.classList.add("text-gray-900", "dark:text-gray-100");
    }
  };

  const incomeRows = incomes
    .filter(isActive)
    .map((inc) => ({
      name: inc.name || "Income",
      amount: monthlyFrom(inc.frequency, inc.amount || 0),
      type: "Income",
      isOutflow: false,
    }))
    .filter((row) => row.amount > 0);

  const expenseRows = expenses
    .filter(isActive)
    .map((exp) => ({
      name: exp.name || "Expense",
      amount: monthlyFrom(exp.frequency, exp.amount || 0),
      type: "Expense",
      isOutflow: true,
    }))
    .filter((row) => row.amount > 0);

  const repaymentRows = liabilities
    .filter(isActive)
    .map(loan => ({
      name: loan.name || "Liability",
      amount: Forecast.averageRepayment(loan, calculateCurrentLiability(loan, today),
        Forecast.elapsedMonths(getStartDate(loan), today)),
      type: "Loan repayment (monthly average)",
      isOutflow: true,
    }))
    .filter(row => row.amount > 0);

  const contributionRows = assets
    .filter((asset) => asset && asset.excludeNetCashflow !== true)
    .filter(asset => remainingDeposits(asset, today) > 0)
    .filter(isActive)
    .map((asset) => ({
      name: asset.name || "Contribution",
      amount: monthlyFrom(asset.frequency, asset.originalDeposit || 0),
      type: "Asset contribution",
      isOutflow: true,
    }))
    .filter((row) => row.amount > 0);

  const rows = [...incomeRows, ...expenseRows, ...repaymentRows, ...contributionRows].sort(
    (a, b) =>
      (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
      }),
  );

  const incomeTotal = incomeRows.reduce((sum, row) => sum + row.amount, 0);
  const expenseTotal = [...expenseRows, ...repaymentRows, ...contributionRows].reduce(
    (sum, row) => sum + row.amount,
    0,
  );
  const net = incomeTotal - expenseTotal;

  const setText = (el, value) => {
    if (el) el.textContent = fmtCurrency(value);
  };
  setText(valueEl, net);
  applyNetCashFlowColor(net);
  setText(incomeTotalEl, incomeTotal);
  setText(expenseTotalEl, -expenseTotal);
  setText(netTotalEl, net);

  if (!tableContainer || !tableBody || !emptyEl) return;
  const hasRows = rows.length > 0;
  emptyEl.classList.toggle("hidden", hasRows);
  tableContainer.classList.toggle("hidden", !hasRows);
  if (!hasRows) {
    tableBody.innerHTML = "";
    return;
  }
  tableBody.innerHTML = rows
    .map((row) => {
      const amountClass = row.isOutflow
        ? "text-red-600 dark:text-red-400"
        : "text-green-600 dark:text-green-400";
      const amountLabel = fmtCurrency(row.isOutflow ? -row.amount : row.amount);
      return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
  <td class="px-6 py-3 whitespace-nowrap">${row.name}</td>
  <td class="px-6 py-3 whitespace-nowrap">${row.type}</td>
  <td class="px-6 py-3 whitespace-nowrap text-right font-semibold ${amountClass}">${amountLabel}</td>
</tr>`;
    })
    .join("");
}
