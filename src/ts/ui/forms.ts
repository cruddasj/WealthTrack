const formHandlers: Record<string, (form: HTMLFormElement) => void> = {
  receiptForm: recordIncomePayment,
  assetForm: form => saveFinancialEntry(form, "asset"),
  incomeForm: form => saveFinancialEntry(form, "income"),
  expenseForm: form => saveFinancialEntry(form, "expense"),
  liabilityForm: form => saveFinancialEntry(form, "liability"),
  eventForm: submitEventForm,
  fireForm: submitFireForm,
  fireForecastForm: submitFireForecastForm,
  stressTestForm: submitStressTestForm,
  taxImpactForm: submitTaxImpactForm,
  takeHomePayForm: submitTakeHomePayForm,
  simpleInterestForm: submitSimpleInterestForm,
  passiveIncomeTargetForm: submitPassiveIncomeTargetForm,
  interestRateDifferenceForm: submitInterestRateDifferenceForm,
  stockProfitForm: submitStockProfitForm,
  stockProfitAmountForm: submitStockProfitAmountForm,
  compoundForm: submitCompoundForm,
};

function handleFormSubmit(event: SubmitEvent) {
  event.preventDefault();
  const form = event.currentTarget instanceof HTMLFormElement
    ? event.currentTarget
    : event.target instanceof Element ? event.target.closest("form") : null;
  if (form && Object.hasOwn(formHandlers, form.id)) formHandlers[form.id](form);
}
