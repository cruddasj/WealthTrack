// Startup and profile switching share one transition. Rendering stays with the caller.
function applyProfileState(profile: Profile) {
  ({
    assets, incomes, expenses, liabilities, snapshots, simEvents, scenarioEventsEnabled,
    goalValue, goalTargetDate, inflationRate, fireExpenses, fireExpensesFrequency,
    fireWithdrawalRate, fireProjectionYears, fireForecastCosts, fireForecastFrequency,
    fireForecastInflation, fireForecastRetireDate,
  } = profile);
  fireLastInputs = fireExpenses > 0
    ? { annualExpenses: fireExpenses, withdrawalRate: fireWithdrawalRate }
    : null;
  normalizeData();
  loadPassiveAssetSelection(profile);
  taxSettings = normalizeTaxSettings(profile.taxSettings);
  profile.taxSettings = taxSettings;
  invalidateGoalForecast();
}

function activateProfile(profile: Profile) {
  activeProfile = profile;
  applyProfileState(profile);
  applyProfilePreferences(profile);
  applyFirstTimeContentHidden(isFirstTimeContentHidden(profile), { persistProfile: false });
}

function saveCurrentProfile() {
  if (!activeProfile) return;
  Object.assign(activeProfile, {
    assets, incomes, expenses, liabilities, snapshots, simEvents, scenarioEventsEnabled,
    goalValue, goalTargetDate, inflationRate, fireExpenses, fireExpensesFrequency,
    fireWithdrawalRate, fireProjectionYears, fireForecastCosts, fireForecastFrequency,
    fireForecastInflation, fireForecastRetireDate,
    taxSettings: normalizeTaxSettings(taxSettings),
    themeChoice: currentThemeChoice,
    darkMode: isDarkMode,
    mobileNavSticky: isMobileNavSticky,
    passiveIncomeAssetSelection: passiveAssetSelection === null ? null : Array.from(passiveAssetSelection),
  } satisfies Partial<Profile>);
}

function persist() {
  saveCurrentProfile();
  save(LS.profiles, profiles);
  if (activeProfile) localStorage.setItem(LS.activeProfile, String(activeProfile.id));
}

function uniqueProfileName(name: string, existing: Profile[]) {
  const names = new Set(existing.map(p => p.name.trim().toLowerCase()));
  let candidate = name.trim() || "Imported";
  for (let n = 2; names.has(candidate.toLowerCase()); n++) candidate = (name.trim() || "Imported") + " (" + n + ")";
  return candidate;
}
