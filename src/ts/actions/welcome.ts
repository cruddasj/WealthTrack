function handleSetupForecast() {
  openSectionCard("forecasts", "ForecastCard");
}

function handleSetupSnapshot() {
  openSectionCard("snapshots", "saveSnapshotCard");
}

function handleOpenImport() {
  openSectionCard("settings", "importFile");
}

function handleFocusGoal() {
  openSectionCard("data-entry", "goalValue");
  if (window.innerWidth < 768) $("goalValue").focus({ preventScroll: true });
}

function handleGoAssets() {
  closeModal();
  navigateTo("data-entry", { expandCards: true });
}

function handleGoForecasts() {
  closeModal();
  navigateTo("forecasts", { expandCards: true });
}

function handleGoInsights() {
  closeModal();
  navigateTo("portfolio-analysis", { expandCards: true });
}

function handleGoSettings() {
  closeModal();
  navigateTo("settings", { expandCards: true });
}

function handleOpenTour() {
  const tpl = document.importNode($("tpl-quick-tour").content, true);
  openModalNode(tpl);
}
