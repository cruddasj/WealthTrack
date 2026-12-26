function loadDemoData() {
  const seedIntoActive = () => {
    const now = Date.now();
    // Assets
    assets = [
      {
        name: "Cash",
        value: 3000,
        originalDeposit: 0,
        frequency: "none",
        dateAdded: now - 1000 * 60 * 60 * 24 * 60,
        startDate: now - 1000 * 60 * 60 * 24 * 60,
        return: 0,
        lowGrowth: 0,
        highGrowth: 0,
        monthlyDeposit: monthlyFrom("none", 0),
        includeInPassive: true,
        taxTreatment: "income",
        depositDay: DEFAULT_DEPOSIT_DAY,
      },
      {
        name: "Index Fund",
        value: 20000,
        originalDeposit: 500,
        frequency: "monthly",
        dateAdded: now - 1000 * 60 * 60 * 24 * 45,
        startDate: now - 1000 * 60 * 60 * 24 * 45,
        return: 5,
        lowGrowth: 2,
        highGrowth: 8,
        monthlyDeposit: monthlyFrom("monthly", 500),
        includeInPassive: true,
        taxTreatment: "capital-gains",
        depositDay: DEFAULT_DEPOSIT_DAY,
      },
      {
        name: "Bond Fund",
        value: 10000,
        originalDeposit: 200,
        frequency: "monthly",
        dateAdded: now - 1000 * 60 * 60 * 24 * 30,
        startDate: now - 1000 * 60 * 60 * 24 * 30,
        return: 3,
        lowGrowth: 1,
        highGrowth: 5,
        monthlyDeposit: monthlyFrom("monthly", 200),
        includeInPassive: true,
        taxTreatment: "income",
        depositDay: DEFAULT_DEPOSIT_DAY,
      },
    ];
    incomes = [
      {
        name: "Monthly Salary",
        amount: 4000,
        frequency: "monthly",
        dateAdded: now - 1000 * 60 * 60 * 24 * 50,
        startDate: now - 1000 * 60 * 60 * 24 * 50,
        monthlyAmount: monthlyFrom("monthly", 4000),
      },
    ];
    expenses = [];
    passiveAssetSelection = null;
    if (activeProfile) activeProfile.passiveIncomeAssetSelection = null;

    // Optional liability example
    liabilities = [
      {
        name: "Student Loan",
        value: 5000,
        interest: 3,
        originalPayment: 120,
        frequency: "monthly",
        dateAdded: now - 1000 * 60 * 60 * 24 * 20,
        startDate: now - 1000 * 60 * 60 * 24 * 20,
        monthlyPayment: monthlyFrom("monthly", 120),
      },
    ];

    // A couple of what-if events
    const nextYear = new Date(new Date().getFullYear() + 1, 0, 15).getTime();
    const twoYears = new Date(new Date().getFullYear() + 2, 5, 1).getTime();
    simEvents = [
      { name: "Bonus", amount: 2000, isPercent: false, date: nextYear },
      {
        name: "Car Purchase",
        amount: -10000,
        isPercent: false,
        date: twoYears,
      },
    ];
    scenarioEventsEnabled = true;

    // Goal in ~10 years; calibrate so only High hits the goal
    const targetYr = new Date().getFullYear() + 10;
    goalTargetDate = new Date(targetYr, 11, 31).getTime();
    // Build scenarios and pick a goal between Base and High (above Base, below High)
    const scenarios = buildForecastScenarios();
    const lastIdx = scenarios.base.length - 1;
    const baseEnd = scenarios.base[lastIdx];
    const highEnd = scenarios.high[lastIdx];
    // Choose a goal 10% above Base but 5% below High (fallback to midpoint)
    let proposed = Math.min(
      highEnd * 0.95,
      Math.max(baseEnd * 1.1, (baseEnd + highEnd) / 2),
    );
    if (!(proposed > baseEnd && proposed < highEnd))
      proposed = (baseEnd + highEnd) * 0.6;
    // Round to nearest 1,000 for a clean number
    goalValue = Math.max(1000, Math.round(proposed / 1000) * 1000);

    fireExpenses = 30000;
    fireExpensesFrequency = "annual";
    fireWithdrawalRate = 4;
    fireLastInputs = {
      annualExpenses: fireExpenses,
      withdrawalRate: fireWithdrawalRate,
    };
    fireForecastCosts = fireExpenses;
    fireForecastFrequency = "annual";
    fireForecastInflation = inflationRate;
    fireForecastRetireDate = goalTargetDate;

    taxSettings = normalizeTaxSettings({ band: "basic" });
    activeProfile.taxSettings = taxSettings;
    invalidateTaxCache();

    updateFireFormInputs();
    updateFireForecastInputs();

    // Push to UI and storage
    $("goalValue").value = goalValue || "";
    $("goalYear").value = targetYr;
    renderAssets();
    renderIncomes();
    renderExpenses();
    renderLiabilities();
    renderEvents();
    updateTaxSettingsUI();
    updateGoalButton();
    updateWealthChart();
    updateEmptyStates();
    refreshFireProjection();
    persist();

    showAlert(
      "Demo data loaded. Only High growth meets the goal by your target year.",
      () => {
        navigateTo("forecasts");
      },
    );
  };

  if (activeProfile && !activeProfile.isDemo) {
    localStorage.setItem(storageKey("beforeDemo"), String(activeProfile.id));
  }
  const demo = profiles.find(p => p.isDemo);
  if (demo) {
    switchProfile(demo.id);
    navigateTo("forecasts");
    return;
  }
  addProfile(uniqueProfileName("Demo", profiles), true);
  seedIntoActive();
}

function leaveDemo() {
  const previous = getLocalStorageItem(storageKey("beforeDemo"));
  const personal = profiles.filter(p => !p.isDemo);
  const destination = personal.find(p => String(p.id) === previous) || personal[0];
  if (destination) switchProfile(destination.id);
  else addProfile("Personal");
  localStorage.removeItem(storageKey("beforeDemo"));
  navigateTo(homeView());
  window.scrollTo(0, 0);
}
