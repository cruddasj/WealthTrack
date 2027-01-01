if (typeof module !== "undefined") {
  module.exports = {
    addPassiveTransfers, upcomingEvents, maturityDeposits, projectPortfolio, incomeTotals, validateIncomeMonths,
    compareBalances, balanceChanges,
    importChanges, applyImportChanges,
    planImport, runImportTransaction, renderCashFlowTable, profileWorth, currentSnapshotBalances,
    goalWindow, resolvePortfolioIcon, snapshotTimeline, snapshotYear,
    // Functions
    simpleInterestBreakdown, salePriceForReturn, salePriceForProfit,
    normalizeData,
    generateRandomEvents,
    calculateNetWorth,
    calculatePassiveWorth,
    buildForecastScenarios,
    updateTotals,
    updateTaxSettingsUI,
    computeAssetTaxDetails,
    applyPassiveGrowth,
    annualIncomeAtBalance, passivePeriod, passiveIncomeBreakdown,
    applyEventToValue,
    calculateCurrentValue,
    calculateCurrentLiability,
    calculatePassiveAssetValueAt,
    getImportFileToken,
    storageKey,
    save,
    load,
    getLocalStorageItem,
    migrateStorageKeys,
    getStoredFirstTimeHidden,
    setStoredFirstTimeHidden,
    isFirstTimeContentHidden,
    applyFirstTimeContentHidden,
    normalizeCardHeadings,
    setImportProfileHint,
    closeProfilePicker,
    closeAllProfilePickers,
    updateProfilePickerSummary,
    populateProfilePickerOptions,
    resetProfilePicker,
    getProfilePickerSelection,
    getPassiveEligibleAssets,
    sanitizeThemeChoice,
    sanitizeMobileNavSticky,
    readStoredMobileNavSticky,
    applyMobileNavSticky,
    applyThemeChoice,
    applyDarkMode,
    applyProfilePreferences,
    ensureArray,
    sanitizePassiveSelection,
    loadPassiveAssetSelection,
    normalizeImportedProfile: normalizeBackupProfile,
    normalizeProfile, migrateStoredProfile, serializeBackup,
    refreshGoalForecast, calculateMilestone, inflationValues,
    prepareImportedProfiles,
    parseImportPayload,
    saveCurrentProfile,
    persist,
    clampDepositDay,
    daysInMonth,
    buildDepositDate,
    addMonthsForDeposit, scheduledGuaranteeEnd,
    firstDepositOnOrAfter,
    createDepositIterator,
    startOfToday,
    toTimestamp,
    parseDateInput,
    toDateInputValue,
    getStartDate,
    liabilityBalanceAfterMonths,
    getGoalTargetYear,
    getGoalHorizonYears,
    updateForecastRecommendationsCard,
    minimumSalePrice,
    getSnapshotForecastSeries,
    getGoalAchievementDatesFromScenarios,
    getCurrentGoalAchievementDates,
    describeGoalDateImpact,
    getPassiveIncomeTargetDate,
    updatePassiveIncome,
    updateFireForecastCard,
    refreshFireProjection,
    runStressTest,
    forecastGoalDate,
    updateGoalButton,
    applyTaxSettingsChanges,
    clearTaxCalculatorResult,
    // State (for testing)
    getAssets: () => assets,
    setAssets: (val) => {
      assets = val;
    },
    getIncomes: () => incomes,
    setIncomes: (val) => {
      incomes = val;
    },
    getExpenses: () => expenses,
    setExpenses: (val) => {
      expenses = val;
    },
    getLiabilities: () => liabilities,
    setLiabilities: (val) => {
      liabilities = val;
    },
    getSimEvents: () => simEvents,
    setSimEvents: (val) => {
      simEvents = val;
    },
    getScenarioEventsEnabled: () => scenarioEventsEnabled,
    setScenarioEventsEnabled: (val) => {
      scenarioEventsEnabled = !!val;
    },
    setGoalTargetDate: (value) => { goalTargetDate = value; },
    getGoalValue: () => goalValue,
    setGoalValue: (val) => {
      goalValue = val;
    },
    getInflationRate: () => inflationRate,
    setInflationRate: (val) => {
      inflationRate = val;
    },
    getTaxSettings: () => taxSettings,
    setTaxSettings: (val) => {
      taxSettings = val;
    },
    invalidateTaxCache: () => {
      taxComputationCache = null;
    },
  };
}
