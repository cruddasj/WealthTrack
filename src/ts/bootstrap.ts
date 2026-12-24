window.addEventListener("load", () => {
  const versionTargets = document.querySelectorAll("[data-app-version]");
  if (versionTargets.length) {
    const fallbackVersion = "0.0.0-dev";
    const applyVersion = (value) => {
      const normalized = normalizeAppVersion(value) || fallbackVersion;
      versionTargets.forEach((el) => {
        el.textContent = normalized;
      });
      return normalized;
    };
    const getDisplayedVersion = () => {
      const first = versionTargets[0];
      if (!first || typeof first.textContent !== "string") return null;
      return normalizeAppVersion(first.textContent);
    };

    applyVersion(fallbackVersion);
    let appliedControllerVersion = false;

    getControllerVersionFromServiceWorker()
      .then((version) => {
        if (version) {
          applyVersion(version);
          appliedControllerVersion = true;
        }
      })
      .catch(() => {
        /* ignore */
      });

    fetch("assets/version.json", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data || typeof data.version !== "string") return;
        const normalized = normalizeAppVersion(data.version);
        if (!normalized) return;
        if (!appliedControllerVersion) {
          applyVersion(normalized);
          return;
        }
        const current = getDisplayedVersion();
        if (!current || compareAppVersions(normalized, current) === 1) {
          versionTargets.forEach((el) => {
            el.setAttribute("data-latest-version", normalized);
          });
        }
      })
      .catch(() => {
        /* ignore */
      });
  }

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

  setupIconPicker($("assetIcon"), $("assetName"));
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

  const today = startOfToday();
  if (!Number.isFinite(passiveIncomeAsOf) || passiveIncomeAsOf < today)
    passiveIncomeAsOf = today;
  const passiveDateInput = $("passiveIncomeDate");
  if (passiveDateInput) {
    const todayValue = toDateInputValue(today);
    passiveDateInput.min = todayValue;
    passiveDateInput.value = toDateInputValue(passiveIncomeAsOf);
    on(passiveDateInput, "change", (e) => {
      const raw = e.target.value;
      const fallback = startOfToday();
      const parsed = raw ? parseDateInput(raw, fallback) : fallback;
      const clamped = Math.max(parsed, fallback);
      passiveIncomeAsOf = clamped;
      e.target.value = toDateInputValue(clamped);
      updatePassiveIncome();
    });
  }

  setupProfilePickers();
  setupPassiveIncomeAssetPicker();

  const scenarioToggle = $("scenarioEventsToggle");
  if (scenarioToggle) {
    scenarioToggle.checked = !!scenarioEventsEnabled;
    on(scenarioToggle, "change", (e) =>
      applyScenarioEventsEnabled(e.target.checked),
    );
  }
  updateScenarioEventsUI();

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
  on($("profileSelect"), "change", (e) =>
    switchProfile(e.target.value, { showFeedback: true }),
  );
  const inflEl = $("inflationRate");
  if (inflEl) inflEl.value = inflationRate;
  const inflForm = $("inflationForm");
  if (inflForm)
    on(inflForm, "submit", (e) => {
      e.preventDefault();
      const val = parseFloat($("inflationRate").value);
      inflationRate = isFinite(val) ? val : 2.5;
      saveCurrentProfile();
      persist();
      updateInflationImpactCard();
    });
  const addProfileHandler = () => {
    showPrompt("New profile name", "", (name) =>
      addProfile(name || `Profile ${profiles.length + 1}`),
    );
  };
  const renameProfileHandler = () => {
    showPrompt("Edit profile name", activeProfile?.name || "", (name) =>
      renameActiveProfile(name),
    );
  };
  const deleteProfileHandler = () => {
    if (profiles.length <= 1) {
      showAlert("At least one profile is required.");
      return;
    }
    showConfirm(`Delete profile "${activeProfile?.name || ""}"?`, () =>
      deleteActiveProfile(),
    );
  };
  ["addProfileBtn", "addProfileBtnMobile"].forEach((id) => {
    const el = $(id);
    if (el) on(el, "click", addProfileHandler);
  });
  ["renameProfileBtn", "renameProfileBtnMobile"].forEach((id) => {
    const el = $(id);
    if (el) on(el, "click", renameProfileHandler);
  });
  ["deleteProfileBtn", "deleteProfileBtnMobile"].forEach((id) => {
    const el = $(id);
    if (el) on(el, "click", deleteProfileHandler);
  });

  // Hide Start Now if returning user (has at least one asset)
  const startBtn = $("startNowBtn");
  if (startBtn)
    startBtn.classList.toggle(
      "hidden",
      assets.length > 0 || liabilities.length > 0,
    );
  updatePassiveIncome();

  // Mobile menu
  const sidebar = $("sidebar"),
    overlay = $("overlay");
  const scheduleBrandLogoResize = () => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => requestAnimationFrame(sizeBrandLogo));
    } else {
      setTimeout(sizeBrandLogo, 50);
    }
  };
  const setMenuState = (open) => {
    if (!sidebar || !overlay) return;
    $("menu-toggle")?.setAttribute("aria-expanded", String(open));
    const hideSidebar = !open;
    sidebar.classList.toggle("-translate-x-full", hideSidebar);
    const hideOverlay = hideSidebar || window.innerWidth >= 768;
    overlay.classList.toggle("hidden", hideOverlay);
    const body = document.body;
    const lockScroll = open && window.innerWidth < 768;
    if (body) {
      body.classList.toggle("mobile-nav-open", lockScroll);
      if (lockScroll) {
        body.style.overflow = "hidden";
        body.style.touchAction = "none";
      } else {
        body.style.overflow = "";
        body.style.touchAction = "";
      }
    }
    if (!hideSidebar || window.innerWidth >= 768) {
      scheduleBrandLogoResize();
    }
  };
  const toggleMenu = () => {
    if (!sidebar) return;
    const isHidden = sidebar.classList.contains("-translate-x-full");
    setMenuState(isHidden);
  };
  on($("menu-toggle"), "click", toggleMenu);
  on(overlay, "click", () => setMenuState(false));

  on(window, "resize", () => {
    if (window.innerWidth >= 768) setMenuState(false);
    updateMobileHeaderOffset();
    updateChartContainers();
  });

  if ($("newSnapshot")) on($("newSnapshot"), "click", () => {
    const card = $("saveSnapshotCard");
    if (card.classList.contains("collapsed")) card.querySelector("h3").click();
    $("snapshotName").focus();
    card.scrollIntoView({ block: "center" });
  });

  const resetBtn = $("wealthChartReset");
  if (resetBtn)
    on(resetBtn, "click", () => {
      if (!wealthChart) return;
      try {
        if (typeof wealthChart.resetZoom === "function") {
          wealthChart.resetZoom();
        }
      } catch (_) {}
      $("forecastOverview")?.querySelector("button:last-child")?.click();
    });

  const brandHome = $("brandHome");
  if (brandHome)
    on(brandHome, "click", () => {
      const seen = localStorage.getItem(LS.welcome) === "1";
      const disabled = isFirstTimeContentHidden();
      if (!seen && !disabled) {
        navigateTo("welcome");
        try {
          localStorage.setItem(LS.welcome, "1");
        } catch (_) {}
      } else {
        navigateTo("data-entry");
      }
      if (window.innerWidth < 768) toggleMenu();
    });



  let longPressTimer = null;
  let longPressTarget = null;

  const clearLongPress = () => {
    if (longPressTimer) clearTimeout(longPressTimer);
    longPressTimer = null;
    longPressTarget = null;
  };

  const triggerRowLongPressEdit = (eventTarget) => {
    const row = eventTarget?.closest?.("tr[data-long-press-action][data-index]");
    if (!row) return;
    const interactive = eventTarget?.closest?.(
      "button, a, input, select, textarea, label, [role='button'], [data-action]",
    );
    if (interactive) return;

    const { longPressAction, index } = row.dataset;
    longPressTarget = row;
    longPressTimer = setTimeout(() => {
      if (longPressTarget !== row) return;
      showFinancialRowEditor(longPressAction, index);
      clearLongPress();
    }, TABLE_ROW_LONG_PRESS_MS);
  };

  on(document, "pointerdown", (e) => {
    if (!e.isPrimary || e.pointerType !== "touch") return;
    clearLongPress();
    triggerRowLongPressEdit(e.target);
  });

  on(document, "pointerup", clearLongPress);
  on(document, "pointercancel", clearLongPress);
  on(document, "pointerleave", clearLongPress);

  on(document, "contextmenu", (e) => {
    if (!e.target?.closest?.("tr[data-long-press-action][data-index]")) return;
    e.preventDefault();
  });

  on(document, "selectstart", (e) => {
    if (!e.target?.closest?.("tr[data-long-press-action][data-index]")) return;
    e.preventDefault();
  });

  // Global click handlers (nav, tabs, actions, modal close)
  on(document, "click", (e) => {
    // Sortable asset table headers
    const sortTh = e.target.closest("#assetTableHeader th[data-sort]");
    if (sortTh) {
      const key = sortTh.dataset.sort;
      if (assetSort.key === key)
        assetSort.dir = assetSort.dir === "asc" ? "desc" : "asc";
      else {
        assetSort.key = key;
        assetSort.dir = "asc";
      }
      buildAssetHeader();
      renderAssets();
      return;
    }
    const stressTh = e.target.closest("#stressEventsTableHeader th[data-sort]");
    if (stressTh) {
      const key = stressTh.dataset.sort;
      if (stressSort.key === key)
        stressSort.dir = stressSort.dir === "asc" ? "desc" : "asc";
      else {
        stressSort.key = key;
        stressSort.dir = "asc";
      }
      buildStressHeader();
      renderStressEvents();
      return;
    }
    const navBtn = e.target.closest("nav button[data-target]");
    if (navBtn) {
      navigateTo(navBtn.dataset.target);
      if (window.innerWidth < 768) toggleMenu();
    }

    const tabBtn = e.target.closest(".tab-btn[data-tab-target]");
    if (tabBtn) {
      document
        .querySelectorAll(".tab-btn")
        .forEach((b) => b.classList.remove("tab-btn-active"));
      document
        .querySelectorAll(".tab-content")
        .forEach((c) => c.classList.add("hidden"));
      tabBtn.classList.add("tab-btn-active");
      $(tabBtn.dataset.tabTarget).classList.remove("hidden");
    }

    if (e.target.closest('[data-action="close-modal"]')) closeModal();

    if (
      !e.target.closest("[data-snapshot-menu]") &&
      !e.target.closest('[data-action="toggle-snapshot-actions"]')
    ) {
      closeSnapshotActionMenus();
    }

    const action = e.target.closest("[data-action]");
    if (action) {
      const { action: act, index } = action.dataset;

      switch (act) {
        case "create-profile":
          {
            showPrompt("New profile name", "", (name) =>
              addProfile(name || `Profile ${profiles.length + 1}`),
            );
          }
          break;
        case "edit-asset":
        case "edit-income":
        case "edit-expense":
        case "edit-liability":
          showFinancialRowEditor(act, index);
          break;
        case "delete-asset":
          showConfirm("Are you sure you want to delete this asset?", () => {
            assets.splice(+index, 1);
            invalidateTaxCache();
            renderAssets();
            renderEvents();
            updateWealthChart();
            updateEmptyStates();
          });
          break;
        case "delete-income":
          showConfirm(
            "Are you sure you want to delete this income source?",
            () => {
              incomes.splice(+index, 1);
              renderIncomes();
              updateWealthChart();
              updateEmptyStates();
            },
          );
          break;
        case "delete-expense":
          showConfirm("Are you sure you want to delete this expense?", () => {
            expenses.splice(+index, 1);
            renderExpenses();
            updateWealthChart();
            updateEmptyStates();
          });
          break;
        case "delete-liability":
          showConfirm("Are you sure you want to delete this liability?", () => {
            liabilities.splice(+index, 1);
            renderLiabilities();
            updateWealthChart();
            updateEmptyStates();
          });
          break;
        case "view-snapshot":
          {
            closeSnapshotActionMenus();
            const s = snapshots[+index];
            if (s) showSnapshotDetails(s);
          }
          break;
        case "rename-snapshot":
          {
            closeSnapshotActionMenus();
            const snap = snapshots[+index];
            if (!snap) break;
            showPrompt("Rename snapshot", snap.name, (name) => {
              const newName = name || snap.name;
              if (!newName) return;
              snap.name = newName;
              persist();
              renderSnapshots();
            });
          }
          break;
        case "delete-snapshot":
          closeSnapshotActionMenus();
          showConfirm("Are you sure you want to delete this snapshot?", () => {
            snapshots.splice(+index, 1);
            if (snapshots.length <= SNAPSHOT_DISPLAY_LIMIT) {
              showAllSnapshots = false;
            }
            persist();
            renderSnapshots();
            updateEmptyStates();
          });
          break;
        case "toggle-snapshot-actions":
          {
            const menu = document.querySelector(
              `[data-snapshot-menu="${index}"]`,
            );
            if (!menu) break;
            const shouldOpen = menu.classList.contains("hidden");
            closeSnapshotActionMenus();
            if (shouldOpen) {
              menu.classList.remove("hidden");
              action.setAttribute("aria-expanded", "true");
            }
          }
          break;
        case "toggle-snapshot-list":
          showAllSnapshots = !showAllSnapshots;
          renderSnapshots();
          break;
        case "edit-event":
          showEditEvent(+index);
          break;
        case "delete-event":
          showConfirm("Are you sure you want to delete this event?", () => {
            simEvents.splice(+index, 1);
            renderEvents();
            updateEmptyStates();
          });
          break;
        case "take-snapshot":
          {
            const input = $("snapshotName");
            if (!input.checkValidity()) {
              input.reportValidity();
              return;
            }
            if (assets.length === 0) {
              showAlert("Add at least one asset before saving a snapshot.");
              return;
            }
            const name = input.value.trim();
            const detailed = assets.map((a) => ({
              name: a.name,
              value: calculateCurrentValue(a),
            }));
            const total = detailed.reduce((sum, a) => sum + a.value, 0);
            // A tab may have been open across one or more month boundaries.
            const scenarios = buildForecastScenarios(null, { includeBreakdown: true });
            snapshots.push({
              name,
              date: new Date().toISOString(),
              value: total,
              netWorth: calculateNetWorth(),
              assets: detailed,
              forecast: getSnapshotForecastSeries(scenarios),
              goalAchievementDates: getGoalAchievementDatesFromScenarios(scenarios),
            });
            showAllSnapshots = false;
            persist();
            renderSnapshots();
            updateEmptyStates();
            input.value = "";
            showAlert("Snapshot taken successfully");
          }
          break;

        case "export-data":
          {
            persist();
            const selectedIds = profilePickers.export
              ? getProfilePickerSelection("export")
              : profiles.map((p) => String(p.id));
            const selectedProfilesRaw = profiles.filter((p) =>
              selectedIds.includes(String(p.id)),
            );
            if (selectedProfilesRaw.length === 0) {
              showAlert("Select at least one profile to export.");
              return;
            }
            const hasAny = selectedProfilesRaw.some(
              (p) =>
                (p.assets?.length || 0) > 0 ||
                (p.incomes?.length || 0) > 0 ||
                (p.expenses?.length || 0) > 0 ||
                (p.liabilities?.length || 0) > 0 ||
                (p.snapshots?.length || 0) > 0 ||
                (p.simEvents?.length || 0) > 0,
            );
            if (!hasAny) {
              showAlert(
                "No data to export yet. Add assets, liabilities, events, or snapshots first.",
              );
              return;
            }
            const passwordInput = getLatestById("exportPassword");
            const password = passwordInput ? passwordInput.value : "";
            const activeId =
              selectedProfilesRaw.find((p) => p.id == activeProfile?.id)?.id ||
              selectedProfilesRaw[0]?.id ||
              null;
            const exportProfiles = selectedProfilesRaw.map((profile) => ({
              ...profile,
              taxSettings: normalizeTaxSettings(profile.taxSettings),
              mobileNavSticky: sanitizeMobileNavSticky(
                Object.prototype.hasOwnProperty.call(profile, "mobileNavSticky")
                  ? profile.mobileNavSticky
                  : readStoredMobileNavSticky(),
              ),
              firstTimeContentHidden: isFirstTimeContentHidden(profile),
              assets: ensureArray(profile.assets).map((asset) => {
                if (!asset || typeof asset !== "object") return asset;
                return {
                  ...asset,
                  depositDay: DEFAULT_DEPOSIT_DAY,
                };
              }),
              incomes: ensureArray(profile.incomes),
              expenses: ensureArray(profile.expenses),
            }));
            const dataToExport = {
              profiles: exportProfiles,
              activeProfileId: activeId,
            };
            let payload = JSON.stringify(dataToExport);
            if (password)
              payload = CryptoJS.AES.encrypt(payload, password).toString();
            const blob = new Blob([payload], {
              type: "application/json",
            });
            const url = URL.createObjectURL(blob);
            const now = new Date();
            const pad = (n) => String(n).padStart(2, "0");
            const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
            const a = document.createElement("a");
            a.href = url;
            a.download = `wealthtrack-data-${dateStr}.json`;
            a.click();
            URL.revokeObjectURL(url);
            closeAllProfilePickers();
            showAlert("Data exported successfully");
          }
          break;

        case "import-data":
          {
            const fi = $("importFile");
            if (!fi || fi.files.length === 0) {
              showAlert("Please select a file to import first.");
              return;
            }
            const file = fi.files[0];
            const passwordInput = getLatestById("importPassword");
            const password = passwordInput ? passwordInput.value : "";
            const pickerState = profilePickers.import;
            const selectedIds =
              pickerState && pickerState.optionIds.size > 0
                ? getProfilePickerSelection("import")
                : null;
            const importToken = getImportFileToken(file);
            const executeImport = (raw) => {
              try {
                const parsed = parseImportPayload(raw, password);
                const idSet = selectedIds
                  ? new Set(selectedIds.map((id) => String(id)))
                  : null;
                const filteredProfiles = idSet
                  ? parsed.profiles.filter((p) => idSet.has(String(p.id)))
                  : parsed.profiles;
                const hasPickerSelection =
                  pickerState && pickerState.optionIds.size > 0;
                if (hasPickerSelection && (!idSet || idSet.size === 0)) {
                  showAlert("Select at least one profile to import.");
                  return;
                }
                if (filteredProfiles.length === 0) {
                  showAlert("Select at least one profile to import.");
                  return;
                }
                const nextActiveId =
                  idSet && !idSet.has(String(parsed.activeProfileId))
                    ? filteredProfiles[0]?.id
                    : parsed.activeProfileId;
                profiles = filteredProfiles.map((profile) => ({ ...profile }));
                profiles.forEach((profile) => {
                  if (!profile || typeof profile !== "object") return;
                  if (
                    Object.prototype.hasOwnProperty.call(
                      profile,
                      "firstTimeContentHidden",
                    )
                  ) {
                    profile.firstTimeContentHidden =
                      !!profile.firstTimeContentHidden;
                  } else {
                    profile.firstTimeContentHidden = getStoredFirstTimeHidden();
                  }
                  if (
                    Object.prototype.hasOwnProperty.call(
                      profile,
                      "mobileNavSticky",
                    )
                  ) {
                    profile.mobileNavSticky = sanitizeMobileNavSticky(
                      profile.mobileNavSticky,
                      readStoredMobileNavSticky(),
                    );
                  } else {
                    profile.mobileNavSticky = readStoredMobileNavSticky();
                  }
                });
                activeProfile =
                  profiles.find((p) => p.id == nextActiveId) || profiles[0];
                assets = activeProfile.assets || [];
                incomes = activeProfile.incomes || [];
                expenses = activeProfile.expenses || [];
                liabilities = activeProfile.liabilities || [];
                snapshots = activeProfile.snapshots || [];
                simEvents = activeProfile.simEvents || [];
                goalValue = activeProfile.goalValue || 0;
                goalTargetDate = activeProfile.goalTargetDate || null;
                inflationRate =
                  activeProfile.inflationRate != null
                    ? activeProfile.inflationRate
                    : 2.5;
                fireExpenses =
                  activeProfile.fireExpenses != null
                    ? activeProfile.fireExpenses
                    : 0;
                fireExpensesFrequency =
                  activeProfile.fireExpensesFrequency === "monthly"
                    ? "monthly"
                    : "annual";
                fireWithdrawalRate =
                  activeProfile.fireWithdrawalRate > 0
                    ? activeProfile.fireWithdrawalRate
                    : 4;
                fireProjectionYears =
                  activeProfile.fireProjectionYears &&
                  activeProfile.fireProjectionYears > 0
                    ? activeProfile.fireProjectionYears
                    : 30;
                fireLastInputs =
                  fireExpenses > 0 && fireWithdrawalRate > 0
                    ? {
                        annualExpenses: fireExpenses,
                        withdrawalRate: fireWithdrawalRate,
                      }
                    : null;
                fireForecastCosts =
                  activeProfile.fireForecastCosts != null
                    ? activeProfile.fireForecastCosts
                    : 0;
                fireForecastFrequency =
                  activeProfile.fireForecastFrequency === "monthly"
                    ? "monthly"
                    : "annual";
                fireForecastInflation =
                  activeProfile.fireForecastInflation >= 0
                    ? activeProfile.fireForecastInflation
                    : 2.5;
                fireForecastRetireDate =
                  activeProfile.fireForecastRetireDate &&
                  isFinite(activeProfile.fireForecastRetireDate)
                    ? activeProfile.fireForecastRetireDate
                    : null;
                activeProfile.fireForecastCosts = fireForecastCosts;
                activeProfile.fireForecastFrequency = fireForecastFrequency;
                activeProfile.fireForecastInflation = fireForecastInflation;
                activeProfile.fireForecastRetireDate = fireForecastRetireDate;
                taxSettings = normalizeTaxSettings(activeProfile.taxSettings);
                activeProfile.taxSettings = taxSettings;
                invalidateTaxCache();
                updateTaxSettingsUI();
                applyProfilePreferences(activeProfile);
                applyFirstTimeContentHidden(
                  isFirstTimeContentHidden(activeProfile),
                  { persistProfile: false },
                );
                const inflEl = $("inflationRate");
                if (inflEl) inflEl.value = inflationRate;
                $("goalValue").value = goalValue || "";
                $("goalYear").value = goalTargetDate
                  ? new Date(goalTargetDate).getFullYear()
                  : "";
                updateFireFormInputs();
                updateFireForecastInputs();
                updateGoalButton();
                normalizeData();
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
                updateEmptyStates();
                refreshFireProjection();
                updateFireForecastCard();
                persist();
                renderProfileOptions();
                fi.value = "";
                document
                  .querySelectorAll("[data-import-filename]")
                  .forEach((el) => (el.textContent = "No file chosen"));
                resetProfilePicker("import");
                importFileContent = null;
                importFileToken = null;
                closeAllProfilePickers();
                showAlert("Data imported successfully", () => {
                  navigateTo("data-entry");
                  updateEmptyStates();
                });
              } catch (err) {
                console.error(err);
                showAlert(
                  "Error importing file. Check password or file format.",
                );
              }
            };
            if (
              importFileToken === importToken &&
              typeof importFileContent === "string"
            ) {
              executeImport(importFileContent);
            } else {
              const reader = new FileReader();
              reader.onload = (ev) => {
                importFileContent = ev.target.result;
                importFileToken = importToken;
                executeImport(importFileContent);
              };
              reader.onerror = () => {
                showAlert(
                  "Error importing file. Check password or file format.",
                );
              };
              reader.readAsText(file);
            }
          }
          break;
        case "clear-data":
          showConfirm(
            "This will erase all locally stored data. Continue?",
            () => {
              localStorage.clear();
              location.reload();
            },
          );
          break;
      }
    }
  });

  on($("themeToggle"), "change", (e) =>
    applyDarkMode(e.target.checked, { withTransition: true }),
  );
  on($("goalBtn"), "click", () => {
    const prevGoalValue = goalValue;
    const prevGoalTargetDate = goalTargetDate;
    const nextGoalValue = parseFloat($("goalValue").value) || 0;
    const yr = parseInt($("goalYear").value);
    const nextGoalTargetDate = yr ? new Date(yr, 11, 31).getTime() : null;

    goalValue = nextGoalValue;
    goalTargetDate = nextGoalTargetDate;
    persist();
    updateWealthChart();
    updateEmptyStates();
    updateGoalButton();

    const goalChanged =
      prevGoalValue !== goalValue || prevGoalTargetDate !== goalTargetDate;
    if (!goalChanged) return;

    if (goalValue > 0) {
      const messageParts = ["Your wealth goal has been updated."].filter(
        Boolean,
      );
      showAlert(messageParts.join(" "));
    } else {
      showAlert("Your wealth goal has been cleared.");
    }
  });
  const importInput = $("importFile");
  if (importInput)
    on(importInput, "change", (e) => {
      const file = e.target.files[0] || null;
      const name = file?.name || "No file chosen";
      document
        .querySelectorAll("[data-import-filename]")
        .forEach((el) => (el.textContent = name));
      if (!file) {
        importFileContent = null;
        importFileToken = null;
        resetProfilePicker("import");
        return;
      }
      importFileToken = getImportFileToken(file);
      const reader = new FileReader();
      reader.onload = (ev) => {
        importFileContent = ev.target.result;
        attemptImportPreview();
      };
      reader.onerror = () => {
        importFileContent = null;
        importFileToken = null;
        resetProfilePicker("import", "Unable to read the selected file", {
          hint: "Please choose a different file to continue.",
        });
      };
      reader.readAsText(file);
    });
  document.querySelectorAll('[id="importPassword"]').forEach((el) =>
    on(el, "input", () => {
      if (importFileContent != null) attemptImportPreview();
    }),
  );
  // Theme choice handlers
  const themeSel = document.getElementById("themeSelect") as HTMLSelectElement;
  if (themeSel) on(themeSel, "change", (e) => applyThemeChoice(e.target.value));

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

  // Enable collapsible cards
  setupCardCollapsing();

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
  const stressToggle = $("stressAssetsToggle");
  const stressMenu = $("stressAssetsMenu");
  if (stressToggle && stressMenu) {
    on(stressToggle, "click", () => stressMenu.classList.toggle("hidden"));
    on(stressMenu, "change", (e) => {
      const cb = e.target;
      if (cb && cb.type === "checkbox") {
        const id = Number(cb.dataset.id);
        if (cb.checked) stressAssetIds.add(id);
        else stressAssetIds.delete(id);
        updateStressAssetsButtonLabel();
      }
    });
    on(document, "click", (e) => {
      if (
        !stressMenu.contains(e.target) &&
        e.target !== stressToggle &&
        !stressToggle.contains(e.target)
      ) {
        stressMenu.classList.add("hidden");
      }
    });
  }
  const fpDate = $("futurePortfolioDate");
  if (fpDate) {
    fpDate.min = toDateInputValue(Date.now());
    on(fpDate, "change", () => updateFuturePortfolioCard());
  }
  const fpScenario = $("futurePortfolioScenario");
  if (fpScenario) on(fpScenario, "change", () => updateFuturePortfolioCard());
  // First-run welcome routing
  const seen = localStorage.getItem(LS.welcome) === "1";
  const storedViewId = (() => {
    try {
      return localStorage.getItem(LS.view);
    } catch (_) {
      return null;
    }
  })();
  const storedSection = storedViewId
    ? document.getElementById(storedViewId)
    : null;
  const hasStoredSection =
    storedSection && storedSection.classList.contains("content-section");
  if (!seen && !isFirstTimeContentHidden()) {
    navigateTo("welcome");
    localStorage.setItem(LS.welcome, "1");
  } else if (hasStoredSection) {
    navigateTo(storedViewId);
  } else {
    navigateTo("data-entry");
  }

  updateFuturePortfolioCard();

  async function renderChangelogCard() {
    const card = document.getElementById("changelogCard");
    if (!card) return;
    const list = card.querySelector("[data-changelog-list]");
    if (!list) return;
    const emptyState = card.querySelector("[data-changelog-empty]");
    const errorState = card.querySelector("[data-changelog-error]");
    list.innerHTML = "";
    if (emptyState) emptyState.classList.add("hidden");
    if (errorState) errorState.classList.add("hidden");
    try {
      const entries = await fetchChangelogEntries();
      if (!entries.length) {
        if (emptyState) emptyState.classList.remove("hidden");
        return;
      }
      const recentEntries = entries
        .slice()
        .sort((a, b) => compareAppVersions(b.version, a.version))
        .slice(0, 5);
      recentEntries.forEach((entry) => {
        const section = document.createElement("div");
        section.className = "space-y-2";
        const heading = document.createElement("p");
        heading.className = "font-semibold text-gray-900 dark:text-gray-100";
        const formattedDate = formatChangelogDate(entry.date);
        heading.textContent = formattedDate
          ? `Version ${entry.version}: ${formattedDate}`
          : `Version ${entry.version}`;
        section.appendChild(heading);
        const listEl = document.createElement("ul");
        listEl.className =
          "list-disc pl-5 space-y-1 text-sm text-gray-700 dark:text-gray-300";
        entry.changes.forEach((change) => {
          const item = document.createElement("li");
          item.textContent = change;
          listEl.appendChild(item);
        });
        section.appendChild(listEl);
        list.appendChild(section);
      });
    } catch (_) {
      if (errorState) errorState.classList.remove("hidden");
    }
  }

  async function handleAppUpdateRequest(button) {
    if (!button) return;
    const originalLabel =
      button.getAttribute("data-default-label") || button.textContent.trim();
    button.setAttribute("data-default-label", originalLabel);
    const renderBusyContent = (label) =>
      `<span class="flex items-center justify-center gap-2">
        <span
          class="inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
          aria-hidden="true"
        ></span>
        <span>${label}</span>
      </span>`;
    const setBusyState = (label) => {
      button.innerHTML = renderBusyContent(label);
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
    };
    const resetButtonState = () => {
      button.textContent = originalLabel;
      button.disabled = false;
      button.removeAttribute("aria-busy");
    };
    let updateResolved = false;
    let timeoutId = null;
    const cancelTimeout = () => {
      if (timeoutId === null) return;
      clearTimeout(timeoutId);
      timeoutId = null;
    };
    const markResolved = () => {
      if (updateResolved) return false;
      updateResolved = true;
      cancelTimeout();
      return true;
    };
    const finishWithAlert = (message) => {
      if (!markResolved()) return;
      resetButtonState();
      showAlert(message);
    };
    const controllerVersionPromise = getControllerVersionFromServiceWorker({
      refresh: true,
    });
    const fetchLatestAppVersion = async () => {
      try {
        const response = await fetch("assets/version.json", {
          cache: "no-store",
        });
        if (!response || !response.ok) return null;
        const data = await response.json();
        if (!data || typeof data.version !== "string") return null;
        return normalizeAppVersion(data.version);
      } catch (_) {
        return null;
      }
    };
    const getDisplayedAppVersion = () => {
      const el = document.querySelector("[data-app-version]");
      if (!el || typeof el.textContent !== "string") return null;
      return normalizeAppVersion(el.textContent);
    };
    const initialDisplayedVersion = getDisplayedAppVersion();
    const buildUpdateSummaryContent = (summary, changesByVersion) => {
      const wrapper = document.createElement("div");
      wrapper.className = "space-y-4 text-left";
      const summaryParagraph = document.createElement("p");
      summaryParagraph.className = "text-base text-gray-700 dark:text-gray-200";
      summaryParagraph.textContent = summary;
      wrapper.appendChild(summaryParagraph);
      changesByVersion.forEach((entry) => {
        const section = document.createElement("div");
        section.className = "space-y-2";
        const heading = document.createElement("p");
        heading.className = "font-semibold text-gray-900 dark:text-gray-100";
        const formattedDate = formatChangelogDate(entry.date);
        heading.textContent = formattedDate
          ? `Version ${entry.version}: ${formattedDate}`
          : `Version ${entry.version}`;
        section.appendChild(heading);
        const list = document.createElement("ul");
        list.className =
          "list-disc pl-5 space-y-1 text-sm text-gray-700 dark:text-gray-300";
        entry.changes.forEach((change) => {
          const item = document.createElement("li");
          item.textContent = change;
          list.appendChild(item);
        });
        section.appendChild(list);
        wrapper.appendChild(section);
      });
      const reloadNote = document.createElement("p");
      reloadNote.className = "text-xs text-gray-500 dark:text-gray-400";
      reloadNote.textContent =
        "WealthTrack will reload to finish applying the update.";
      wrapper.appendChild(reloadNote);
      return wrapper;
    };
    const notifyUpdateComplete = async () => {
      const controllerVersion = await controllerVersionPromise;
      if (!markResolved()) return;
      const latestVersion = await fetchLatestAppVersion();
      let previousVersion =
        controllerVersion ||
        initialDisplayedVersion ||
        getDisplayedAppVersion();
      if (
        latestVersion &&
        previousVersion &&
        compareAppVersions(previousVersion, latestVersion) >= 0 &&
        initialDisplayedVersion &&
        compareAppVersions(initialDisplayedVersion, latestVersion) === -1
      ) {
        previousVersion = initialDisplayedVersion;
      }
      if (latestVersion) {
        document.querySelectorAll("[data-app-version]").forEach((el) => {
          el.textContent = latestVersion;
        });
      }
      resetButtonState();
      try {
        button.focus({ preventScroll: true });
      } catch (_) {
        button.focus();
      }
      const hasVersion = typeof latestVersion === "string" && latestVersion;
      const versionAdvanced =
        hasVersion &&
        (!previousVersion ||
          compareAppVersions(previousVersion, latestVersion) === -1);
      if (versionAdvanced) {
        const changelogEntries = await fetchChangelogEntries();
        const relevantChanges = filterChangelogForUpdate(
          changelogEntries,
          previousVersion,
          latestVersion,
        );
        if (relevantChanges.length) {
          const summaryMessage = previousVersion
            ? `WealthTrack has been updated to version ${latestVersion}. Here's what's new since version ${previousVersion}.`
            : `WealthTrack has been updated to version ${latestVersion}. Here's what's new.`;
          const content = buildUpdateSummaryContent(
            summaryMessage,
            relevantChanges,
          );
          showAlert(content, () => window.location.reload());
          return;
        }
      }
      const message = hasVersion
        ? previousVersion &&
          hasVersion &&
          compareAppVersions(previousVersion, latestVersion) === 0
          ? `You're already using the latest version of WealthTrack (version ${latestVersion}).`
          : `WealthTrack has been updated to version ${latestVersion}.`
        : "WealthTrack has been updated to the latest version.";
      showAlert(message, () => window.location.reload());
    };
    if (!("serviceWorker" in navigator)) {
      finishWithAlert(
        "Automatic updates aren't supported in this browser. Please refresh manually to get the latest version.",
      );
      return;
    }

    const waitForInstalled = (worker) =>
      new Promise<void>((resolve, reject) => {
        if (!worker) {
          resolve();
          return;
        }
        if (worker.state === "installed" || worker.state === "activated") {
          resolve();
          return;
        }
        if (worker.state === "redundant") {
          reject(new Error("Service worker install failed"));
          return;
        }
        const onStateChange = () => {
          if (worker.state === "installed" || worker.state === "activated") {
            worker.removeEventListener("statechange", onStateChange);
            resolve();
          } else if (worker.state === "redundant") {
            worker.removeEventListener("statechange", onStateChange);
            reject(new Error("Service worker install failed"));
          }
        };
        worker.addEventListener("statechange", onStateChange);
      });

    const waitForActivation = (worker) =>
      new Promise<void>((resolve, reject) => {
        if (!worker) {
          resolve();
          return;
        }
        if (worker.state === "activated") {
          resolve();
          return;
        }
        if (worker.state === "redundant") {
          reject(new Error("Service worker became redundant"));
          return;
        }
        const onStateChange = () => {
          if (worker.state === "activated") {
            worker.removeEventListener("statechange", onStateChange);
            resolve();
          } else if (worker.state === "redundant") {
            worker.removeEventListener("statechange", onStateChange);
            reject(new Error("Service worker became redundant"));
          }
        };
        worker.addEventListener("statechange", onStateChange);
      });

    const waitForControllerChange = () =>
      new Promise<void>((resolve) => {
        let resolved = false;
        const finish = () => {
          if (resolved) return;
          resolved = true;
          navigator.serviceWorker.removeEventListener(
            "controllerchange",
            finish,
          );
          resolve();
        };
        navigator.serviceWorker.addEventListener("controllerchange", finish);
        setTimeout(finish, 5000);
      });

    const waitForRegistration = async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) return reg;
      } catch (_) {
        /* ignore */
      }
      try {
        return await navigator.serviceWorker.ready;
      } catch (_) {
        return null;
      }
    };

    const waitForNewWorker = (registration) =>
      new Promise((resolve) => {
        if (registration.installing) {
          resolve(registration.installing);
          return;
        }
        const handleUpdateFound = () => {
          const worker = registration.installing || registration.waiting;
          if (!worker) return;
          registration.removeEventListener("updatefound", handleUpdateFound);
          resolve(worker);
        };
        registration.addEventListener("updatefound", handleUpdateFound);
        setTimeout(() => {
          registration.removeEventListener("updatefound", handleUpdateFound);
          resolve(registration.installing || registration.waiting || null);
        }, 10000);
      });

    const activateWorker = async (worker) => {
      if (updateResolved) return true;
      if (!worker) return false;
      try {
        setBusyState("Downloading update…");
        await waitForInstalled(worker);
        if (updateResolved) return true;
      } catch (err) {
        console.error("Update install failed", err);
        finishWithAlert(
          "We couldn't finish installing the update. Please try again later.",
        );
        return true;
      }
      setBusyState("Installing update…");
      const controllerChange = waitForControllerChange();
      try {
        worker.postMessage({ type: "SKIP_WAITING" });
      } catch (err) {
        console.error("Failed to notify service worker", err);
      }
      try {
        await waitForActivation(worker);
        if (updateResolved) return true;
      } catch (err) {
        console.error("Update activation failed", err);
        finishWithAlert(
          "We couldn't activate the update. Please try again later.",
        );
        return true;
      }
      setBusyState("Finalizing update…");
      await controllerChange;
      if (updateResolved) return true;
      await notifyUpdateComplete();
      return true;
    };

    setBusyState("Checking…");
    cancelTimeout();
    timeoutId = setTimeout(() => {
      console.warn("Update request timed out after 30 seconds");
      finishWithAlert("Checking for updates failed. Please try again later.");
    }, 30000);

    try {
      const registration = await waitForRegistration();
      if (updateResolved) return;
      if (!registration) {
        finishWithAlert(
          "We couldn't reach the update service. Please refresh manually to check for updates.",
        );
        return;
      }

      if (registration.waiting) {
        await activateWorker(registration.waiting);
        return;
      }

      if (registration.installing) {
        const applied = await activateWorker(registration.installing);
        if (applied) return;
      }

      const newWorkerPromise = waitForNewWorker(registration);
      try {
        await registration.update();
      } catch (err) {
        console.error("Service worker update failed", err);
      }
      if (updateResolved) return;
      const newWorker = await newWorkerPromise;
      if (updateResolved) return;
      if (newWorker) {
        await activateWorker(newWorker);
        return;
      }

      finishWithAlert(
        "You're already using the latest version of WealthTrack.",
      );
    } catch (error) {
      console.error("Update check failed", error);
      finishWithAlert(
        "We couldn't complete the update check. Please try again later.",
      );
    }
  }

  // Welcome buttons
  document.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest<HTMLElement>("[data-action]");
    if (!btn) return;
    switch (btn.dataset.action) {
      case "start-now":
        localStorage.setItem(LS.onboardPending, "1");
        navigateTo("data-entry", { expandCards: true });
        break;
      case "focus-asset-form":
        {
          closeModal();
          navigateTo("data-entry", { expandCards: true });
          const el = $("assetName");
          if (el) {
            try {
              el.scrollIntoView({ behavior: "smooth", block: "center" });
              el.focus({ preventScroll: true });
            } catch (_) {
              el.focus();
            }
          }
        }
        break;
      case "focus-goal":
        {
          closeModal();
          navigateTo("data-entry", { expandCards: true });
          const el = $("goalValue");
          if (el) {
            try {
              el.scrollIntoView({ behavior: "smooth", block: "center" });
              el.focus({ preventScroll: true });
            } catch (_) {
              el.focus();
            }
          }
        }
        break;
      case "go-assets":
        closeModal();
        navigateTo("data-entry", { expandCards: true });
        break;
      case "go-forecasts":
        closeModal();
        navigateTo("forecasts", { expandCards: true });
        break;
      case "go-insights":
        closeModal();
        navigateTo("portfolio-analysis", { expandCards: true });
        break;
      case "go-settings":
        closeModal();
        navigateTo("settings", { expandCards: true });
        break;
      case "open-tour":
        {
          const tpl = document.importNode($("tpl-quick-tour").content, true);
          openModalNode(tpl);
        }
        break;
      case "load-demo":
        loadDemoData();
        break;
      case "close-modal":
        closeModal();
        break;
      case "update-app":
        handleAppUpdateRequest(btn);
        break;
    }
  });
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch((error) => {
      console.error("Service worker registration failed:", error);
    });
  });
}

/* c8 ignore stop */
