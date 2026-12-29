const formHandlers: Record<string, (form: HTMLFormElement) => void> = {
  assetForm: submitAssetForm,
  incomeForm: submitIncomeForm,
  expenseForm: submitExpenseForm,
  liabilityForm: submitLiabilityForm,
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
