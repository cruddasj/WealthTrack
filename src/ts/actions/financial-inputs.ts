function editFinancialRow(button: HTMLElement) {
  showFinancialRowEditor(button.dataset.action, button.dataset.index);
}

function handleDeleteAsset(action: HTMLElement) {
  const { index } = action.dataset;
  showConfirm("Are you sure you want to delete this asset?", () => {
    assets.splice(+index, 1);
    invalidateTaxCache();
    renderAssets();
    renderEvents();
    updateWealthChart();
    updateEmptyStates();
  });
}

function handleDeleteIncome(action: HTMLElement) {
  const { index } = action.dataset;
  showConfirm(
    "Are you sure you want to delete this income source?",
    () => {
      incomes.splice(+index, 1);
      renderIncomes();
      updateWealthChart();
      updateEmptyStates();
    },
  );
}

function handleDeleteExpense(action: HTMLElement) {
  const { index } = action.dataset;
  showConfirm("Are you sure you want to delete this expense?", () => {
    expenses.splice(+index, 1);
    renderExpenses();
    updateWealthChart();
    updateEmptyStates();
  });
}

function handleDeleteLiability(action: HTMLElement) {
  const { index } = action.dataset;
  showConfirm("Are you sure you want to delete this liability?", () => {
    liabilities.splice(+index, 1);
    renderLiabilities();
    updateWealthChart();
    updateEmptyStates();
  });
}

function handleEditEvent(action: HTMLElement) {
  const { index } = action.dataset;
  showEditEvent(+index);
}

function handleDeleteEvent(action: HTMLElement) {
  const { index } = action.dataset;
  showConfirm("Are you sure you want to delete this event?", () => {
    simEvents.splice(+index, 1);
    renderEvents();
    updateEmptyStates();
  });
}
