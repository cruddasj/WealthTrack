function setupTaxControls() {
  const bandSelect = $("taxBandSelect");
  if (bandSelect)
    on(bandSelect, "change", (e) => {
      const band = e.target.value;
      const cfg = getTaxBandConfig(band);
      taxSettings = {
        ...taxSettings,
        band,
        incomeAllowance: cfg.defaultAllowances.income,
        dividendAllowance: cfg.defaultAllowances.dividend,
        capitalAllowance: cfg.defaultAllowances.capital,
      };
      applyTaxSettingsChanges({ refreshUI: true, clearCalculator: true });
    });
  [
    { id: "taxIncomeAllowance", key: "incomeAllowance" },
    { id: "taxDividendAllowance", key: "dividendAllowance" },
    { id: "taxCapitalAllowance", key: "capitalAllowance" },
  ].forEach(({ id, key }) => {
    const input = $(id);
    if (!input) return;
    on(input, "change", () => {
      const val = toNonNegativeNumber(input.value, taxSettings[key]);
      taxSettings = { ...taxSettings, [key]: val };
      input.value = Number(val.toFixed(2)).toString();
      applyTaxSettingsChanges({ clearCalculator: true });
    });
  });
  const taxAssetSelect = $("taxAssetSelect");
  if (taxAssetSelect)
    on(taxAssetSelect, "change", () => {
      updateTaxCalculatorInputs();
      clearTaxCalculatorResult();
    });
  const taxScenarioSelect = $("taxScenario");
  if (taxScenarioSelect)
    on(taxScenarioSelect, "change", () => clearTaxCalculatorResult());
}

function setupPreferences() {
  on($("themeToggle"), "change", (e) =>
    applyDarkMode(e.target.checked, { withTransition: true }),
  );
  // Theme choice handlers
  const themeSel = document.getElementById("themeSelect") as HTMLSelectElement;
  if (themeSel) on(themeSel, "change", (e) => applyThemeChoice(e.target.value));

  const iconColour = $("cardIconColour");
  if (iconColour) {
    on(iconColour, "change", () => {
      applyCardIconColour(iconColour.value);
      activeProfile.cardIconColour = iconColour.value;
      persist();
    });
  }

  const navStickyToggle = document.getElementById("mobileNavStickyToggle") as HTMLInputElement;
  if (navStickyToggle) {
    navStickyToggle.checked = isMobileNavSticky;
    on(navStickyToggle, "change", (e) =>
      applyMobileNavSticky(e.target.checked),
    );
  }

  // First-time content toggle
  const welcomeToggle = $("welcomeToggle");
  updateFirstTimeContentVisibility(isFirstTimeContentHidden());
  if (welcomeToggle) {
    on(welcomeToggle, "change", (e) => {
      const show = e.target.checked;
      const hide = !show;
      applyFirstTimeContentHidden(hide);
      if (hide && $("welcome").classList.contains("active"))
        navigateTo("data-entry");
    });
  }
}
