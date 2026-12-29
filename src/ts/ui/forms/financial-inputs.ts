function submitAssetForm(form: HTMLFormElement) {
  const newAsset: Asset = {
    assetKey: createAssetKey(),
    valuationDate: formatDateForInput(new Date()),
    dataSource: "manual",
    name: form.assetName.value,
    portfolioIcon: form.querySelector<HTMLInputElement>("[name=portfolioIcon]:checked")?.value || "Auto",
    value: parseFloat(form.assetValue.value),
    originalDeposit: parseFloat(form.depositAmount.value) || 0,
    frequency: form.depositFrequency.value,
    depositLimit: normalizeDepositLimit(form.depositLimit?.value),
    cashAtMaturity: form.cashAtMaturity?.checked !== false,
    dateAdded: Date.now(),
  };
  newAsset.depositDay = DEFAULT_DEPOSIT_DAY;
  const ret = parseFloat(form.assetReturn.value) || 0;
  newAsset.return = ret;
  newAsset.lowGrowth = scenarioReturn(form.lowGrowth.value, ret);
  newAsset.highGrowth = scenarioReturn(form.highGrowth.value, ret);
  newAsset.annualFeeRate = toNonNegativeNumber(
    form.assetAnnualFeeRate?.value,
    0,
  );
  newAsset.annualFeeCap = toNonNegativeNumber(
    form.assetAnnualFeeCap?.value,
    0,
  );
  newAsset.monthlyDeposit = monthlyFrom(
    newAsset.frequency,
    newAsset.originalDeposit,
  );
  const explicitAssetStart = toTimestamp(form.assetStartDate?.value);
  newAsset.explicitStartDate = explicitAssetStart;
  newAsset.startDate = explicitAssetStart ?? startOfToday();
  newAsset.includeInPassive = form.includePassive
    ? !!form.includePassive.checked
    : true;
  newAsset.excludeNetCashflow = form.excludeNetCashflow
    ? !!form.excludeNetCashflow.checked
    : false;
  newAsset.taxTreatment = normalizeTaxTreatment(
    form.assetTaxTreatment?.value,
  );
  assets.push(newAsset);
  invalidateTaxCache();
  renderAssets();
  updateWealthChart();
  updateEmptyStates();
  form.reset();
}

function submitIncomeForm(form: HTMLFormElement) {
  const newIncome: CashFlow = {
    name: form.incomeName.value,
    portfolioIcon: form.querySelector<HTMLInputElement>("[name=portfolioIcon]:checked")?.value || "Auto",
    amount: parseFloat(form.incomeAmount.value) || 0,
    frequency: form.incomeFrequency.value,
    dateAdded: Date.now(),
  };
  const explicitIncomeStart = toTimestamp(form.incomeStartDate?.value);
  newIncome.explicitStartDate = explicitIncomeStart;
  newIncome.startDate = explicitIncomeStart ?? startOfToday();
  newIncome.monthlyAmount = monthlyFrom(
    newIncome.frequency,
    newIncome.amount,
  );
  incomes.push(newIncome);
  renderIncomes();
  updateWealthChart();
  updateEmptyStates();
  form.reset();
  if (form.incomeFrequency) form.incomeFrequency.value = "monthly";
}

function submitExpenseForm(form: HTMLFormElement) {
  const newExpense: CashFlow = {
    name: form.expenseName.value,
    portfolioIcon: form.querySelector<HTMLInputElement>("[name=portfolioIcon]:checked")?.value || "Auto",
    amount: parseFloat(form.expenseAmount.value) || 0,
    frequency: form.expenseFrequency.value,
    dateAdded: Date.now(),
  };
  const explicitExpenseStart = toTimestamp(form.expenseStartDate?.value);
  newExpense.explicitStartDate = explicitExpenseStart;
  newExpense.startDate = explicitExpenseStart ?? startOfToday();
  newExpense.monthlyAmount = monthlyFrom(
    newExpense.frequency,
    newExpense.amount,
  );
  expenses.push(newExpense);
  renderExpenses();
  updateWealthChart();
  updateEmptyStates();
  form.reset();
  if (form.expenseFrequency) form.expenseFrequency.value = "monthly";
}

function submitLiabilityForm(form: HTMLFormElement) {
  const newLiab: Liability = {
    name: form.liabilityName.value,
    portfolioIcon: form.querySelector<HTMLInputElement>("[name=portfolioIcon]:checked")?.value || "Auto",
    value: parseFloat(form.liabilityValue.value) || 0,
    interest: parseFloat(form.liabilityInterest.value) || 0,
    originalPayment: parseFloat(form.liabilityPaymentAmount.value) || 0,
    frequency: form.liabilityPaymentFrequency.value,
    dateAdded: Date.now(),
  };
  newLiab.monthlyPayment = monthlyFrom(
    newLiab.frequency,
    newLiab.originalPayment,
  );
  const explicitLiabStart = toTimestamp(form.liabilityStartDate?.value);
  newLiab.explicitStartDate = explicitLiabStart;
  newLiab.startDate = explicitLiabStart ?? startOfToday();
  liabilities.push(newLiab);
  renderLiabilities();
  updateWealthChart();
  updateEmptyStates();
  form.reset();
}
