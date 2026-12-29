function setupActionDispatch(toggleMenu: () => void, openFirstAsset: () => void) {
  const actions: Record<string, (button: HTMLElement) => void> = {
    "start-now": () => {
      navigateTo("data-entry");
      openFirstAsset();
    },
    "create-profile": promptForProfile,
    "close-modal": closeModal,
    "load-demo": loadDemoData,
    "update-app": handleAppUpdateRequest,
    "edit-asset": editFinancialRow,
    "edit-income": editFinancialRow,
    "edit-expense": editFinancialRow,
    "edit-liability": editFinancialRow,
    "delete-asset": handleDeleteAsset,
    "delete-income": handleDeleteIncome,
    "delete-expense": handleDeleteExpense,
    "delete-liability": handleDeleteLiability,
    "view-snapshot": handleViewSnapshot,
    "rename-snapshot": handleRenameSnapshot,
    "delete-snapshot": handleDeleteSnapshot,
    "toggle-snapshot-actions": handleToggleSnapshotActions,
    "toggle-snapshot-list": handleToggleSnapshotList,
    "edit-event": handleEditEvent,
    "delete-event": handleDeleteEvent,
    "take-snapshot": handleTakeSnapshot,
    "export-data": handleExportData,
    "import-data": handleImportData,
    "clear-data": handleClearData,
    "setup-forecast": handleSetupForecast,
    "setup-snapshot": handleSetupSnapshot,
    "open-import": handleOpenImport,
    "focus-goal": handleFocusGoal,
    "go-assets": handleGoAssets,
    "go-forecasts": handleGoForecasts,
    "go-insights": handleGoInsights,
    "go-settings": handleGoSettings,
    "open-tour": handleOpenTour,
  };

  document.addEventListener("click", event => {
    const target = event.target;
    if (!(target instanceof Element) || handleSortClick(target)) return;
    handleNavigationClick(target, toggleMenu);
    const button = target.closest<HTMLElement>("[data-action]");
    const key = button?.dataset.action;
    if (!target.closest("[data-snapshot-menu]") && key !== "toggle-snapshot-actions") {
      closeSnapshotActionMenus();
    }
    if (key && Object.hasOwn(actions, key)) actions[key](button);
  });
}
