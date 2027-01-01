function setupPassiveDate() {
  const today = startOfToday();
  if (!Number.isFinite(passiveIncomeAsOf) || passiveIncomeAsOf < today)
    passiveIncomeAsOf = today;
  for (const [id, gross] of [["incomeGross", true], ["incomeNet", false]] as const) {
    on($(id), "click", () => {
      passiveGross = gross;
      updatePassiveIncome(false);
    });
  }
  on($("incomeAverage"), "click", () => {
    passiveMonth = null;
    updatePassiveIncome(false);
  });
  on($("incomeCalendar"), "click", () => {
    const asOf = new Date(getPassiveIncomeTargetDate());
    passiveMonth ??= +new Date(asOf.getFullYear(), asOf.getMonth(), 1);
    updatePassiveIncome(false);
  });
  for (const [id, step] of [["incomePrevious", -1], ["incomeNext", 1]] as const) {
    on($(id), "click", () => {
      if (passiveMonth === null) return;
      const month = new Date(passiveMonth);
      passiveMonth = +new Date(month.getFullYear(), month.getMonth() + step, 1);
      updatePassiveIncome(false);
    });
  }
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
}

function setupScenarioToggle() {
  const scenarioToggle = $("scenarioEventsToggle");
  if (scenarioToggle) {
    scenarioToggle.checked = !!scenarioEventsEnabled;
    on(scenarioToggle, "change", (e) =>
      applyScenarioEventsEnabled(e.target.checked),
    );
  }
  updateScenarioEventsUI();
}

function setupInflationForm() {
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
}

function setupChartReset() {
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
}

function setupGoalAction() {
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
}

function setupStressPicker() {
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
}

function setupPortfolioControls() {
  const fpDate = $("futurePortfolioDate");
  if (fpDate) {
    fpDate.min = toDateInputValue(Date.now());
    on(fpDate, "change", () => updateFuturePortfolioCard());
  }
  const fpScenario = $("futurePortfolioScenario");
  if (fpScenario) on(fpScenario, "change", () => updateFuturePortfolioCard());
}
