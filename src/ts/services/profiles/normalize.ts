const ensureArray = (value) => (Array.isArray(value) ? value : []);

const sanitizePassiveSelection = (raw) => {
  if (raw == null) return null;
  const source = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.ids)
      ? raw.ids
      : null;
  if (!Array.isArray(source)) return null;
  const seen = new Set();
  const normalized = [];
  source.forEach((entry) => {
    const id = Number(entry);
    if (Number.isFinite(id) && !seen.has(id)) {
      seen.add(id);
      normalized.push(id);
    }
  });
  return normalized;
};

function loadPassiveAssetSelection(profile) {
  if (!profile) {
    passiveAssetSelection = null;
    return;
  }
  const rawSelection =
    profile.passiveIncomeAssetSelection ?? profile.passiveIncomeSelection;
  const normalized = sanitizePassiveSelection(rawSelection);
  if (normalized === null) {
    passiveAssetSelection = null;
    profile.passiveIncomeAssetSelection = null;
    return;
  }
  profile.passiveIncomeAssetSelection = normalized;
  passiveAssetSelection = new Set(normalized);
}

function normalizeProfile(profile: Partial<Profile>, index = 0): Profile {
  const baseId =
    profile?.id != null && profile.id !== "" ? profile.id : Date.now() + index;
  return {
    id: baseId,
    ...(profile?.isDemo === true ? { isDemo: true } : {}),
    name: profile?.name || `Profile ${index + 1}`,
    ...(profile?.incomeMonths ? { incomeMonths: profile.incomeMonths } : {}),
    assets: ensureArray(profile?.assets),
    incomes: ensureArray(profile?.incomes),
    expenses: ensureArray(profile?.expenses),
    liabilities: ensureArray(profile?.liabilities),
    snapshots: ensureArray(profile?.snapshots),
    simEvents: ensureArray(profile?.simEvents),
    goalValue: profile?.goalValue || profileDefaults.goalValue,
    goalTargetDate: profile?.goalTargetDate || profileDefaults.goalTargetDate,
    inflationRate: profile?.inflationRate ?? profileDefaults.inflationRate,
    fireExpenses: profile?.fireExpenses ?? profileDefaults.fireExpenses,
    fireExpensesFrequency: profile?.fireExpensesFrequency === "monthly"
      ? "monthly" : profileDefaults.fireExpensesFrequency,
    fireWithdrawalRate: profile?.fireWithdrawalRate > 0
      ? profile.fireWithdrawalRate : profileDefaults.fireWithdrawalRate,
    fireProjectionYears: profile?.fireProjectionYears > 0
      ? profile.fireProjectionYears : profileDefaults.fireProjectionYears,
    fireForecastCosts: profile?.fireForecastCosts ?? profileDefaults.fireForecastCosts,
    fireForecastFrequency: profile?.fireForecastFrequency === "monthly"
      ? "monthly" : profileDefaults.fireForecastFrequency,
    fireForecastInflation: profile?.fireForecastInflation != null && profile.fireForecastInflation >= 0
      ? profile.fireForecastInflation : profileDefaults.fireForecastInflation,
    fireForecastRetireDate: profile?.fireForecastRetireDate && isFinite(profile.fireForecastRetireDate)
      ? profile.fireForecastRetireDate : profileDefaults.fireForecastRetireDate,
    taxSettings: normalizeTaxSettings(profile?.taxSettings),
    ...(profile?.cardIconColour ? { cardIconColour: normalizeCardIconColour(profile.cardIconColour) } : {}),
    themeChoice: sanitizeThemeChoice(profile?.themeChoice),
    darkMode: !!profile?.darkMode,
    passiveIncomeAssetSelection: sanitizePassiveSelection(
      profile?.passiveIncomeAssetSelection ?? profile?.passiveIncomeSelection,
    ),
    firstTimeContentHidden:
      profile &&
      Object.prototype.hasOwnProperty.call(profile, "firstTimeContentHidden")
        ? !!profile.firstTimeContentHidden
        : getStoredFirstTimeHidden(),
    mobileNavSticky: sanitizeMobileNavSticky(
      profile?.mobileNavSticky,
      readStoredMobileNavSticky(),
    ),
    scenarioEventsEnabled:
      profile?.scenarioEventsEnabled != null
        ? !!profile.scenarioEventsEnabled
        : profileDefaults.scenarioEventsEnabled,
  };
}
