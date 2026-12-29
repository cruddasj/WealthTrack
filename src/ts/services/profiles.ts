function updateGoalButton() {
  const btn = $("goalBtn");
  if (btn) btn.textContent = goalValue > 0 && goalTargetDate ? "Update" : "Set";
}

function switchProfile(id, { showFeedback = false } = {}) {
  saveCurrentProfile();
  const selected = profiles.find(p => p.id == id);
  if (!selected) return;
  activateProfile(selected);
  updateScenarioEventsUI();
  $("goalValue").value = goalValue || "";
  $("goalYear").value = goalTargetDate
    ? new Date(goalTargetDate).getFullYear()
    : "";
  const inflEl = $("inflationRate");
  if (inflEl) inflEl.value = inflationRate;
  updateFireFormInputs();
  updateFireForecastInputs();
  updateGoalButton();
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
  profiles.push(normalizeProfile({
    isDemo, id,
    name: name || `Profile ${profiles.length + 1}`,
    themeChoice: currentThemeChoice,
    darkMode: isDarkMode,
    firstTimeContentHidden: isFirstTimeContentHidden(),
    mobileNavSticky: isMobileNavSticky,
  }));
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
    applyProfileState(normalizeProfile({}));
    $("goalYear").value = "";
    updateTaxSettingsUI();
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
