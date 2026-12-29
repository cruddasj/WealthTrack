function setupSnapshotName() {
  const snapshotName = $("snapshotName");
  const dateButton = $("nameByDate");
  dateButton.onclick = () => {
    if (!snapshotName.value.trim()) snapshotName.value = fmtDate(new Date());
    dateButton.hidden = true;
    snapshotName.focus();
  };
  on(snapshotName, "input", () => {
    dateButton.hidden = !!snapshotName.value.trim();
  });
}

function handleViewSnapshot(action: HTMLElement) {
  const { index } = action.dataset;
  closeSnapshotActionMenus();
  const s = snapshots[+index];
  if (s) showSnapshotDetails(s);
}

function handleRenameSnapshot(action: HTMLElement) {
  const { index } = action.dataset;
  closeSnapshotActionMenus();
  const snap = snapshots[+index];
  if (!snap) return;
  showPrompt("Rename snapshot", snap.name, (name) => {
    const newName = name || snap.name;
    if (!newName) return;
    snap.name = newName;
    persist();
    renderSnapshots();
  });
}

function handleDeleteSnapshot(action: HTMLElement) {
  const { index } = action.dataset;
  closeSnapshotActionMenus();
  showConfirm("Are you sure you want to delete this snapshot?", () => {
    snapshots.splice(+index, 1);
    persist();
    renderSnapshots();
    updateEmptyStates();
  });
}

function handleToggleSnapshotActions(action: HTMLElement) {
  const { index } = action.dataset;
  const menu = document.querySelector(
    `[data-snapshot-menu="${index}"]`,
  );
  if (!menu) return;
  const shouldOpen = menu.classList.contains("hidden");
  closeSnapshotActionMenus();
  if (shouldOpen) {
    menu.classList.remove("hidden");
    action.setAttribute("aria-expanded", "true");
  }
}

function handleToggleSnapshotList() {
  showAllSnapshots = !showAllSnapshots;
  renderSnapshots();
}

function handleTakeSnapshot() {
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
  prepareAssetMetadata(assets, "unknown");
  const detailed = assets.map((a) => ({
    assetKey: a.assetKey,
    name: a.name,
    portfolioIcon: a.portfolioIcon,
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
    liabilities: liabilities.map(loan => ({
      name: loan.name, value: calculateCurrentLiability(loan), portfolioIcon: loan.portfolioIcon,
    })),
    forecast: getSnapshotForecastSeries(scenarios),
    lowForecast: getSnapshotForecastSeries(scenarios, "low"),
    highForecast: getSnapshotForecastSeries(scenarios, "high"),
    goalAchievementDates: getGoalAchievementDatesFromScenarios(scenarios),
  });
  showAllSnapshots = false;
  $("changeYear").value = "";
  persist();
  renderSnapshots();
  updateEmptyStates();
  input.value = "";
  $("nameByDate").hidden = false;
  showAlert("Snapshot taken successfully");
}
