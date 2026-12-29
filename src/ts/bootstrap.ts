window.addEventListener("load", () => {
  document.querySelectorAll("[data-app-version]").forEach(el => {
    el.textContent = RUNNING_VERSION;
  });

  // Generate light/dark favicons from the inline #app-logo symbol
  (function generateFavicons() {
    const sym = document.getElementById("app-logo");
    if (!sym) return;
    const vb = sym.getAttribute("viewBox") || "0 0 1024 1024";
    const content = sym.innerHTML;
    const makeSvg = (fill) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" fill="${fill}">${content}</svg>`;
    const makeLink = (media, svgStr) => {
      const blob = new Blob([svgStr], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/svg+xml";
      if (media) link.media = media;
      link.href = url;
      document.head.appendChild(link);
    };
    // Dark mode: white icon; Light mode: near-black icon
    makeLink("(prefers-color-scheme: dark)", makeSvg("#ffffff"));
    makeLink("(prefers-color-scheme: light)", makeSvg("#111827"));
  })();

  setupMobileHeaderOffsetWatcher();

  $("goalValue").value = goalValue || "";
  $("goalYear").value = goalTargetDate
    ? new Date(goalTargetDate).getFullYear()
    : "";
  updateGoalButton();

  setupIconPicker("income", $("incomeIcon"), $("incomeName"));
  setupIconPicker("expense", $("expenseIcon"), $("expenseName"));
  setupIconPicker("liability", $("liabilityIcon"), $("liabilityName"));
  setupIconPicker("asset", $("assetIcon"), $("assetName"));
  Chart.register(ChartZoom);
  Chart.register(ChartPixelScale);
  document.querySelectorAll(".chart-container canvas").forEach((canvas) => {
    on(canvas, "contextrestored", () => Chart.getChart(canvas)?.draw());
  });
  Chart.register(LegendPad);
  Chart.register(HtmlLegend);
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  if (fontSelect) {
    on(fontSelect, "change", () => {
      document.documentElement.dataset.font = fontSelect.value;
      try {
        localStorage.setItem(fontKey, fontSelect.value);
      } catch (_) {}
      Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
      const refresh = () => {
        sizeBrandLogo();
        updateMobileHeaderOffset();
        updateChartTheme();
      };
      if (document.fonts) document.fonts.ready.then(refresh);
      else refresh();
    });
  }
  if ($("themeToggle")) $("themeToggle").checked = isDarkMode;
  if (typeof Chart !== "undefined")
    Chart.defaults.color = isDarkMode ? "#ffffff" : "#374151";
  updateChartContainers();

  updateCurrencySymbols();
  updateTaxSettingsUI();

  setupPassiveDate();
  setupProfilePickers();
  setupPassiveIncomeAssetPicker();
  setupScenarioToggle();
  setupTaxControls();

  buildAssetHeader();
  renderAssets();
  renderIncomes();
  renderExpenses();
  renderLiabilities();
  renderEvents();
  renderSnapshots();
  updateEmptyStates();
  renderProfileOptions();
  updateFireFormInputs();
  refreshFireProjection();

  setupProfileActions();
  setupInflationForm();

  // Hide Start Now if returning user (has at least one asset)
  const startBtn = $("startNowBtn");
  if (startBtn)
    startBtn.classList.toggle(
      "hidden",
      assets.length > 0 || liabilities.length > 0,
    );
  updatePassiveIncome();

  const toggleMenu = setupMenu();
  setupMobileComparison();
  setupMobileTables();
  setupForecastSheet();
  setupChartReset();
  setupRowGestures();
  setupPreferences();
  setupGoalAction();
  setupBackupPicker();

  // Enable collapsible cards
  setupCardCollapsing();
  const openFirstAsset = setupInputTools();
  setupDesktopNavigation();
  setupHistoricSnapshots();
  setupSnapshotName();
  setupActionDispatch(toggleMenu, openFirstAsset);

  // Remove stray leading whitespace from card headings for consistent layout
  normalizeCardHeadings();

  renderChangelogCard();

  // Brand logo sizing
  sizeBrandLogo();
  on(window, "resize", sizeBrandLogo);

  // Form submissions
  document
    .querySelectorAll("form")
    .forEach((f) => on(f, "submit", handleFormSubmit));
  setupStressPicker();
  setupPortfolioControls();
  restoreInitialView();
  updateFuturePortfolioCard();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch((error) => {
      console.error("Service worker registration failed:", error);
    });
  });
}

/* c8 ignore stop */
