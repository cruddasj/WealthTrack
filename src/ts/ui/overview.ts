function hasEntries() {
  return !!(assets.length || liabilities.length || incomes.length || expenses.length);
}

function homeView() {
  return hasEntries() || snapshots.length || goalValue > 0 ? "overview" : "data-entry";
}

function openSectionCard(view: string, elementId: string) {
  navigateTo(view);
  if (view === "data-entry" && elementId.endsWith("Name")) {
    const category = elementId.slice(0, -4);
    $("inputTabs").querySelector(`[data-category="${category}"]`).click();
    if (!$(elementId).closest(".card").querySelector("tbody tr") &&
        matchMedia("(max-width: 767px)").matches && $("inputAdd").getAttribute("aria-expanded") === "false") {
      $("inputAdd").click();
    }
  }
  const card = $(elementId).closest(".card");
  card._wtExpandWithoutPersist?.();
  card.querySelector("h3, h4")?.focus({ preventScroll: true });
  card.scrollIntoView({ block: "start" });
}

function renderSetupSteps() {
  const panel = $("setupSteps");
  if (!panel) return;
  const key = storageKey("setupDismissed:" + activeProfile?.id);
  const canSave = assets.length > 0;
  const steps = [
    { label: "Add your first asset", done: canSave, action: "start-now" },
    { label: "Set a goal (optional)", done: goalValue > 0, action: "focus-goal" },
    { label: "Save a snapshot", done: !!snapshots.length, action: "setup-snapshot" },
  ];
  const complete = steps.filter(step => step.done).length;
  panel.hidden = isFirstTimeContentHidden() || !!getLocalStorageItem(key) || complete === steps.length;
  if (panel.hidden) return;
  panel.innerHTML = `<div class="sheet-row"><strong>Getting started · ${complete}/3</strong>
    <button type="button">Dismiss</button></div>
    ${steps.map(step => `<button data-action="${step.action}" ${step.done || (!canSave && step.action === "setup-snapshot") ? "disabled" : ""}>
      <i aria-hidden="true" class="fa-${step.done ? "solid fa-circle-check" : "regular fa-circle"}"></i>
      ${step.label}${step.done ? '<span class="sr-only"> completed</span>' : ""}</button>`).join("")}
    ${canSave || liabilities.length || incomes.length ? '<button class="btn btn-green" data-action="setup-forecast">View forecast</button>' : ""}`;
  panel.querySelector("button").onclick = () => {
    panel.hidden = true;
    localStorage.setItem(key, "1");
  };
}

function renderOverview() {
  const profile = $("overviewProfile");
  profile.querySelector("span").textContent = "Profile · " + (activeProfile?.name || "Manage profiles");
  profile.onclick = () => openSectionCard("settings", "profileSelect");
  const grid = $("overviewCards");
  grid.replaceChildren();
  const card = (icon: string, title: string, value: string, caption: string, view: string, target: string) => {
    const button = document.createElement("button");
    button.className = "card";
    button.innerHTML = `<span><i class="fa-solid fa-${icon}" aria-hidden="true"></i>${title}
      <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span>
      <strong></strong><small></small>`;
    button.querySelector("strong").textContent = value;
    button.querySelector("small").textContent = caption;
    button.onclick = () => openSectionCard(view, target);
    grid.append(button);
    return button;
  };
  const worth = calculateNetWorth();
  const timeline = snapshotTimeline(snapshots);
  const latest = timeline.at(-1);
  const canSave = assets.length > 0;
  const change = latest?.netWorth != null ? moneyDifference(worth, latest.netWorth) : null;
  const signed = (amount: number) => (amount > 0 ? "+" : "") + fmtCurrency(amount);
  card("wallet", "Net worth", fmtCurrency(worth),
    change == null ? "Assets less outstanding debts" : signed(change) + " since " + fmtDate(latest.date),
    latest ? "snapshots" : "data-entry", latest ? "snapshotHistoryCard" : liabilities.length && !assets.length ? "liabilityName" : "assetName");

  const target = goalValue > 0;
  const date = getGoalAchievementDatesFromScenarios(lastForecastScenarios).base;
  const percent = target ? Math.min(100, Math.max(0, worth / goalValue * 100)) : 0;
  const outlook = reachesGoal(worth) ? "Goal reached" : date
    ? "Expected " + new Date(date).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
    : "Not reached within the forecast";
  const forecast = target && !!lastForecastScenarios;
  const goal = card("bullseye", "Wealth goal", target ? fmtCurrency(goalValue) : "Set a goal",
    forecast ? +percent.toFixed(1) + "% · " + outlook : target ? "Add a balance to project your goal date." : "Choose a target to track your progress.",
    forecast ? "forecasts" : "data-entry", forecast ? "ForecastCard" : "goalValue");
  if (target) {
    const bar = document.createElement("progress");
    bar.setAttribute("aria-label", "Wealth goal progress");
    bar.max = 100;
    bar.value = percent;
    goal.append(bar);
  }

  const flow = monthlyCashFlow();
  card("right-left", "Monthly cash flow", signed(flow.net),
    fmtCurrency(flow.incomeTotal) + " in · " + fmtCurrency(flow.expenseTotal) + " out",
    hasEntries() ? "portfolio-analysis" : "data-entry", hasEntries() ? "netCashFlowCard" : "incomeName");

  // A manually entered historic balance has no projection. Use the most
  // recent snapshot with a forecast covering today for this card only.
  const today = new Date();
  const comparable = timeline.findLast(({ record }) => {
    const point = Forecast.snapshotAt(record, today);
    return point && !point.expired;
  });
  const saved = comparable && Forecast.snapshotAt(comparable.record, today);
  const gap = saved && lastForecastScenarios ? moneyDifference(worth, saved.value) : null;
  const performanceCard = card("chart-line", "Portfolio performance",
    gap == null ? "No comparison yet" : gap === 0 ? "On track" : signed(gap) + (gap > 0 ? " ahead" : " behind"),
    gap == null ? (canSave ? "Save a snapshot with a forecast to compare." : "Add an asset to start tracking progress.") : "Against the expected forecast saved on " + fmtDate(comparable.date),
    gap != null || canSave ? "snapshots" : "data-entry",
    gap != null ? "progressCheckCard" : canSave ? "saveSnapshotCard" : "assetName");
  if (gap != null) {
    performanceCard.addEventListener("click", () => {
      $("progressCheckSelect").value = comparable.record.date;
      $("progressCheckSelect").dispatchEvent(new Event("change"));
    });
  }
  card("camera", "Recent activity", latest ? latest.record.name : "No snapshots yet",
    (latest ? fmtDate(latest.date) + " · " : "") + (canSave ? "Take a snapshot" : "Add an asset to save a snapshot"),
    canSave ? "snapshots" : "data-entry", canSave ? "saveSnapshotCard" : "assetName");
}
