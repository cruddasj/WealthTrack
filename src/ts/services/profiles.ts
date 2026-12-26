function switchProfile(id, { showFeedback = false } = {}) {
  saveCurrentProfile();
  activeProfile = profiles.find((p) => p.id == id);
  if (!activeProfile) return;
  assets = activeProfile.assets || [];
  incomes = activeProfile.incomes || [];
  expenses = activeProfile.expenses || [];
  liabilities = activeProfile.liabilities || [];
  snapshots = activeProfile.snapshots || [];
  simEvents = activeProfile.simEvents || [];
  applyScenarioEventsEnabled(activeProfile.scenarioEventsEnabled ?? true, {
    persistChoice: false,
    refresh: false,
  });
  goalValue = activeProfile.goalValue || 0;
  goalTargetDate = activeProfile.goalTargetDate || null;
  inflationRate =
    activeProfile.inflationRate != null ? activeProfile.inflationRate : 2.5;
  fireExpenses =
    activeProfile.fireExpenses != null ? activeProfile.fireExpenses : 0;
  fireExpensesFrequency =
    activeProfile.fireExpensesFrequency === "monthly" ? "monthly" : "annual";
  fireWithdrawalRate =
    activeProfile.fireWithdrawalRate > 0 ? activeProfile.fireWithdrawalRate : 4;
  fireProjectionYears =
    activeProfile.fireProjectionYears && activeProfile.fireProjectionYears > 0
      ? activeProfile.fireProjectionYears
      : 30;
  fireForecastCosts =
    activeProfile.fireForecastCosts != null
      ? activeProfile.fireForecastCosts
      : 0;
  fireForecastFrequency =
    activeProfile.fireForecastFrequency === "monthly" ? "monthly" : "annual";
  fireForecastInflation =
    activeProfile.fireForecastInflation >= 0
      ? activeProfile.fireForecastInflation
      : 2.5;
  fireForecastRetireDate =
    activeProfile.fireForecastRetireDate &&
    isFinite(activeProfile.fireForecastRetireDate)
      ? activeProfile.fireForecastRetireDate
      : null;
  // removed: fireUsePortfolioSWR
  fireLastInputs =
    fireExpenses > 0 && fireWithdrawalRate > 0
      ? { annualExpenses: fireExpenses, withdrawalRate: fireWithdrawalRate }
      : null;
  applyProfilePreferences(activeProfile);
  applyFirstTimeContentHidden(isFirstTimeContentHidden(activeProfile), {
    persistProfile: false,
  });
  $("goalValue").value = goalValue || "";
  $("goalYear").value = goalTargetDate
    ? new Date(goalTargetDate).getFullYear()
    : "";
  const inflEl = $("inflationRate");
  if (inflEl) inflEl.value = inflationRate;
  updateFireFormInputs();
  updateFireForecastInputs();
  updateGoalButton();
  normalizeData();
  loadPassiveAssetSelection(activeProfile);
  taxSettings = normalizeTaxSettings(activeProfile.taxSettings);
  activeProfile.taxSettings = taxSettings;
  invalidateTaxCache();
  updateTaxSettingsUI();
  renderAssets();
  renderIncomes();
  renderExpenses();
  renderLiabilities();
  renderEvents();
  renderSnapshots();
  updateWealthChart();
  updateInflationImpactCard();
  updateSnapshotChart();
  renderAssetBreakdownChart();
  updatePassiveIncome();
  updateFireForecastCard();
  updateEmptyStates();
  refreshFireProjection();
  persist();
  renderProfileOptions();
  if (showFeedback && activeProfile) {
    const name = (activeProfile.name || "").trim() || "Unnamed profile";
    showAlert(`Switched to profile ${name}`);
  }
}

function addProfile(name, isDemo = false) {
  let id = Date.now();
  while (profiles.some(p => p.id == id)) id++;
  profiles.push({
    isDemo,
    id,
    name: name || `Profile ${profiles.length + 1}`,
    assets: [],
    incomes: [],
    expenses: [],
    liabilities: [],
    snapshots: [],
    simEvents: [],
    goalValue: 0,
    goalTargetDate: null,
    fireExpenses: 0,
    fireExpensesFrequency: "annual",
    fireWithdrawalRate: 4,
    fireProjectionYears: 30,
    // removed: fireUsePortfolioSWR
    fireForecastCosts: 0,
    fireForecastFrequency: "annual",
    fireForecastInflation: 2.5,
    fireForecastRetireDate: null,
    taxSettings: normalizeTaxSettings(),
    themeChoice: currentThemeChoice,
    darkMode: isDarkMode,
    passiveIncomeAssetSelection: null,
    firstTimeContentHidden: isFirstTimeContentHidden(),
    mobileNavSticky: isMobileNavSticky,
    scenarioEventsEnabled: true,
  });
  if (
    !isDemo && profiles.length === 2 &&
    !profiles[0].incomes.length && !profiles[0].expenses.length &&
    profiles[0].name === "Default" &&
    !profiles[0].assets.length &&
    !profiles[0].liabilities.length &&
    !profiles[0].snapshots.length &&
    !profiles[0].simEvents.length &&
    !profiles[0].goalValue &&
    !profiles[0].goalTargetDate
  ) {
    profiles.splice(0, 1);
  }
  switchProfile(id);
}

function renameActiveProfile(name) {
  if (!activeProfile) return;
  activeProfile.name = name || activeProfile.name;
  persist();
  renderProfileOptions();
}

function deleteActiveProfile() {
  if (!activeProfile) return;
  const id = activeProfile.id;
  profiles = profiles.filter((p) => p.id !== id);
  activeProfile = null;
  if (profiles.length) {
    switchProfile(profiles[0].id);
  } else {
    assets = [];
    incomes = [];
    expenses = [];
    liabilities = [];
    snapshots = [];
    simEvents = [];
    scenarioEventsEnabled = true;
    goalValue = 0;
    goalTargetDate = null;
    fireExpenses = 0;
    fireExpensesFrequency = "annual";
    fireWithdrawalRate = 4;
    fireLastInputs = null;
    fireForecastCosts = 0;
    fireForecastFrequency = "annual";
    fireForecastInflation = 2.5;
    fireForecastRetireDate = null;
    passiveAssetSelection = null;
    $("goalYear").value = "";
    taxSettings = normalizeTaxSettings();
    updateTaxSettingsUI();
    invalidateTaxCache();
    $("goalValue").value = "";
    updateFireFormInputs();
    updateFireForecastInputs();
    updateGoalButton();
    renderAssets();
    renderIncomes();
    renderExpenses();
    renderLiabilities();
    renderEvents();
    renderSnapshots();
    updateWealthChart();
    updateSnapshotChart();
    renderAssetBreakdownChart();
    updatePassiveIncome();
    updateFireForecastCard();
    refreshFireProjection();
    updateEmptyStates();
    applyFirstTimeContentHidden(false, { persistProfile: false });
    persist();
    renderProfileOptions();
  }
}

// Empty states and gating UX for new users
