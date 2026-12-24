/* c8 ignore start */
function normalizeData() {
  assets.forEach((a) => {
    if (!a || typeof a !== "object") return;
    const added = toTimestamp(a.dateAdded) ?? Date.now();
    a.dateAdded = added;
    const existingExplicit = calendarTime(a.explicitStartDate);
    const start = calendarTime(a.startDate);
    const inferredExplicit =
      existingExplicit != null
        ? existingExplicit
        : start != null && start !== added
          ? start
          : null;
    a.explicitStartDate = inferredExplicit;
    a.startDate = start ?? added;
    if (a.originalDeposit == null) a.originalDeposit = 0;
    if (!a.frequency) a.frequency = "none";
    if (a.monthlyDeposit == null)
      a.monthlyDeposit = monthlyFrom(a.frequency, a.originalDeposit);
    a.depositDay = DEFAULT_DEPOSIT_DAY;
    a.depositLimit = normalizeDepositLimit(a.depositLimit);
    const ret = parseFloat(String(a.return)) || 0;
    if (a.lowGrowth == null) a.lowGrowth = ret;
    if (a.highGrowth == null) a.highGrowth = ret;
    a.annualFeeRate = toNonNegativeNumber(a.annualFeeRate, 0);
    a.annualFeeCap = toNonNegativeNumber(a.annualFeeCap, 0);
    if (a.includeInPassive === undefined) a.includeInPassive = true;
    if (a.excludeNetCashflow === undefined) a.excludeNetCashflow = false;
    a.taxTreatment = normalizeTaxTreatment(a.taxTreatment);
  });
  incomes.forEach((inc) => {
    if (!inc || typeof inc !== "object") return;
    const added = toTimestamp(inc.dateAdded) ?? Date.now();
    inc.dateAdded = added;
    const existingExplicit = calendarTime(inc.explicitStartDate);
    const start = calendarTime(inc.startDate);
    const inferredExplicit =
      existingExplicit != null
        ? existingExplicit
        : start != null && start !== added
          ? start
          : null;
    inc.explicitStartDate = inferredExplicit;
    inc.startDate = start ?? added;
    if (!inc.frequency) inc.frequency = "monthly";
    if (inc.amount == null) inc.amount = 0;
    if (inc.monthlyAmount == null)
      inc.monthlyAmount = monthlyFrom(inc.frequency, inc.amount);
  });
  expenses.forEach((exp) => {
    if (!exp || typeof exp !== "object") return;
    const added = toTimestamp(exp.dateAdded) ?? Date.now();
    exp.dateAdded = added;
    const existingExplicit = calendarTime(exp.explicitStartDate);
    const start = calendarTime(exp.startDate);
    const inferredExplicit =
      existingExplicit != null
        ? existingExplicit
        : start != null && start !== added
          ? start
          : null;
    exp.explicitStartDate = inferredExplicit;
    exp.startDate = start ?? added;
    if (!exp.frequency) exp.frequency = "monthly";
    if (exp.amount == null) exp.amount = 0;
    if (exp.monthlyAmount == null)
      exp.monthlyAmount = monthlyFrom(exp.frequency, exp.amount);
  });
  liabilities.forEach((l) => {
    if (!l || typeof l !== "object") return;
    const added = toTimestamp(l.dateAdded) ?? Date.now();
    l.dateAdded = added;
    const existingExplicit = calendarTime(l.explicitStartDate);
    const start = calendarTime(l.startDate);
    const inferredExplicit =
      existingExplicit != null
        ? existingExplicit
        : start != null && start !== added
          ? start
          : null;
    l.explicitStartDate = inferredExplicit;
    l.startDate = start ?? added;
    if (l.originalPayment == null) l.originalPayment = 0;
    if (!l.frequency) l.frequency = "none";
    if (l.monthlyPayment == null)
      l.monthlyPayment = monthlyFrom(l.frequency, l.originalPayment);
    if (l.value == null) l.value = 0;
    if (l.interest == null) l.interest = 0;
  });
  simEvents.forEach((ev) => {
    if (!ev) return;
    if (ev.assetId != null) ev.assetId = Number(ev.assetId);
    ev.isPercent = !!ev.isPercent;
    ev.date = calendarTime(ev.date) ?? ev.date;
  });
  simEvents.sort((a, b) => a.date - b.date);
  invalidateTaxCache();
}

function initProfiles() {
  profiles = load(LS.profiles, null);
  let id: string | number = localStorage.getItem(LS.activeProfile);
  const storedNavSticky = readStoredMobileNavSticky();
  try {
    localStorage.removeItem(storageKey("currency"));
    localStorage.removeItem("currency");
  } catch (_) {}
  if (!profiles) {
    const def = {
      id: Date.now(),
      name: "Default",
      assets: load(LS.assets, []),
      liabilities: load(LS.liabs, []),
      incomes: [],
      expenses: [],
      snapshots: load(LS.snaps, []),
      simEvents: load(LS.events, []),
      goalValue: +localStorage.getItem(LS.goal) || 0,
      goalTargetDate: +localStorage.getItem(LS.goalDate) || null,
      fireExpenses: 0,
      fireExpensesFrequency: "annual",
      fireWithdrawalRate: 4,
      fireProjectionYears: 30,
      fireForecastCosts: 0,
      fireForecastFrequency: "annual",
      fireForecastInflation: 2.5,
      fireForecastRetireDate: null,
      taxSettings: normalizeTaxSettings(),
      themeChoice: sanitizeThemeChoice(
        localStorage.getItem(LS.themeChoice) || "default",
      ),
      darkMode: localStorage.getItem(LS.theme) === "1",
      passiveIncomeAssetSelection: null,
      firstTimeContentHidden: getStoredFirstTimeHidden(),
      mobileNavSticky: storedNavSticky,
      scenarioEventsEnabled: true,
    };
    profiles = [def];
    id = def.id;
    save(LS.profiles, profiles);
  }
  if (profiles) {
    const fallbackThemeChoice = currentThemeChoice;
    const fallbackDarkMode = isDarkMode;
    let profilesUpdated = false;
    profiles.forEach((p) => {
      p.taxSettings = normalizeTaxSettings(p.taxSettings);
      if (p.fireExpenses == null) p.fireExpenses = 0;
      p.fireExpensesFrequency =
        p.fireExpensesFrequency === "monthly" ? "monthly" : "annual";
      if (!(p.fireWithdrawalRate > 0)) p.fireWithdrawalRate = 4;
      if (!(p.fireProjectionYears > 0)) p.fireProjectionYears = 30;
      if (p.fireForecastCosts == null) p.fireForecastCosts = 0;
      p.fireForecastFrequency =
        p.fireForecastFrequency === "monthly" ? "monthly" : "annual";
      if (!(p.fireForecastInflation >= 0)) p.fireForecastInflation = 2.5;
      if (
        p.fireForecastRetireDate != null &&
        !isFinite(p.fireForecastRetireDate)
      )
        p.fireForecastRetireDate = null;
      if (Object.prototype.hasOwnProperty.call(p, "currencyCode")) {
        delete p.currencyCode;
        profilesUpdated = true;
      }
      if (Object.prototype.hasOwnProperty.call(p, "currency")) {
        delete p.currency;
        profilesUpdated = true;
      }
      if (p.themeChoice != null && p.themeChoice !== "") {
        const sanitizedTheme = sanitizeThemeChoice(p.themeChoice);
        if (sanitizedTheme !== p.themeChoice) {
          p.themeChoice = sanitizedTheme;
          profilesUpdated = true;
        }
      } else if (
        fallbackThemeChoice != null &&
        p.themeChoice !== fallbackThemeChoice
      ) {
        p.themeChoice = fallbackThemeChoice;
        profilesUpdated = true;
      }
      if (p.darkMode != null) {
        const normalizedDark = !!p.darkMode;
        if (normalizedDark !== p.darkMode) {
          p.darkMode = normalizedDark;
          profilesUpdated = true;
        }
      } else if (p.darkMode !== fallbackDarkMode) {
        p.darkMode = fallbackDarkMode;
        profilesUpdated = true;
      }
      if (Object.prototype.hasOwnProperty.call(p, "firstTimeContentHidden")) {
        const normalizedHidden = !!p.firstTimeContentHidden;
        if (normalizedHidden !== p.firstTimeContentHidden) {
          p.firstTimeContentHidden = normalizedHidden;
          profilesUpdated = true;
        }
      } else {
        p.firstTimeContentHidden = getStoredFirstTimeHidden();
        profilesUpdated = true;
      }
      if (Object.prototype.hasOwnProperty.call(p, "mobileNavSticky")) {
        const normalizedSticky = sanitizeMobileNavSticky(
          p.mobileNavSticky,
          storedNavSticky,
        );
        if (normalizedSticky !== p.mobileNavSticky) {
          p.mobileNavSticky = normalizedSticky;
          profilesUpdated = true;
        }
      } else {
        p.mobileNavSticky = storedNavSticky;
        profilesUpdated = true;
      }
      if (!Object.prototype.hasOwnProperty.call(p, "scenarioEventsEnabled")) {
        p.scenarioEventsEnabled = true;
        profilesUpdated = true;
      } else {
        const normalizedScenario = !!p.scenarioEventsEnabled;
        if (normalizedScenario !== p.scenarioEventsEnabled) {
          p.scenarioEventsEnabled = normalizedScenario;
          profilesUpdated = true;
        }
      }
      const normalizedSelection = sanitizePassiveSelection(
        p.passiveIncomeAssetSelection ?? p.passiveIncomeSelection,
      );
      const previousSelection = sanitizePassiveSelection(
        p.passiveIncomeAssetSelection,
      );
      const selectionsMatch =
        (previousSelection === null && normalizedSelection === null) ||
        (Array.isArray(previousSelection) &&
          Array.isArray(normalizedSelection) &&
          previousSelection.length === normalizedSelection.length &&
          previousSelection.every(
            (val, idx) => val === normalizedSelection[idx],
          ));
      if (!selectionsMatch || p.passiveIncomeSelection != null) {
        profilesUpdated = true;
      }
      p.passiveIncomeAssetSelection = normalizedSelection;
      if (p.passiveIncomeSelection != null) delete p.passiveIncomeSelection;
      if (!Array.isArray(p.incomes)) {
        p.incomes = [];
        profilesUpdated = true;
      }
      if (!Array.isArray(p.expenses)) {
        p.expenses = [];
        profilesUpdated = true;
      }
    });
    if (profilesUpdated) save(LS.profiles, profiles);
  }
  activeProfile = profiles.find((p) => p.id == id) || profiles[0];
  assets = activeProfile.assets || [];
  incomes = activeProfile.incomes || [];
  liabilities = activeProfile.liabilities || [];
  expenses = activeProfile.expenses || [];
  snapshots = activeProfile.snapshots || [];
  simEvents = activeProfile.simEvents || [];
  scenarioEventsEnabled =
    activeProfile.scenarioEventsEnabled != null
      ? !!activeProfile.scenarioEventsEnabled
      : true;
  activeProfile.scenarioEventsEnabled = scenarioEventsEnabled;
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
  fireLastInputs =
    fireExpenses > 0 && fireWithdrawalRate > 0
      ? { annualExpenses: fireExpenses, withdrawalRate: fireWithdrawalRate }
      : null;
  activeProfile.fireExpenses = fireExpenses;
  activeProfile.fireExpensesFrequency = fireExpensesFrequency;
  activeProfile.fireWithdrawalRate = fireWithdrawalRate;
  activeProfile.fireProjectionYears = fireProjectionYears;
  activeProfile.fireForecastCosts = fireForecastCosts;
  activeProfile.fireForecastFrequency = fireForecastFrequency;
  activeProfile.fireForecastInflation = fireForecastInflation;
  activeProfile.fireForecastRetireDate = fireForecastRetireDate;
  normalizeData();
  loadPassiveAssetSelection(activeProfile);
  taxSettings = normalizeTaxSettings(activeProfile.taxSettings);
  activeProfile.taxSettings = taxSettings;
  invalidateTaxCache();
  applyProfilePreferences(activeProfile);
  applyFirstTimeContentHidden(isFirstTimeContentHidden(activeProfile), {
    persistProfile: false,
  });
  localStorage.setItem(LS.activeProfile, String(activeProfile.id));
}
initProfiles();
