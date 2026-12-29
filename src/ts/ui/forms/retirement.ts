function submitFireForm(form: HTMLFormElement) {
  const amount = parseFloat(form.fireLivingExpenses.value);
  const frequency =
    form.fireExpensesFrequency.value === "monthly" ? "monthly" : "annual";
  const rate = parseFloat(form.fireWithdrawalRate.value);
  if (!(amount > 0)) {
    showAlert("Enter your living costs to calculate your FIRE target.");
    return;
  }
  if (!(rate > 0)) {
    showAlert("Safe withdrawal rate must be greater than zero.");
    return;
  }
  const annualExpenses = frequency === "monthly" ? amount * 12 : amount;
  fireExpenses = annualExpenses;
  fireExpensesFrequency = frequency;
  fireWithdrawalRate = rate;
  fireLastInputs = {
    annualExpenses,
    withdrawalRate: fireWithdrawalRate,
  };
  updateFireFormInputs();
  persist();
  refreshFireProjection();
}

function submitFireForecastForm(form: HTMLFormElement) {
  const amount = parseFloat(form.fireForecastLivingCosts.value);
  const frequency =
    form.fireForecastFrequency.value === "monthly" ? "monthly" : "annual";
  if (!(amount > 0)) {
    showAlert("Enter your living costs to project your FIRE readiness.");
    return;
  }
  const annual = frequency === "monthly" ? amount * 12 : amount;
  const inflationVal = parseFloat(form.fireForecastInflation.value);
  const inflation = isFinite(inflationVal)
    ? Math.max(0, inflationVal)
    : fireForecastInflation;
  const retireInput = form.fireForecastRetireDate.value;
  let retireTs = null;
  if (retireInput) {
    const parts = retireInput.split("-");
    if (parts.length === 3) {
      const [year, month, day] = parts.map(Number);
      if (
        Number.isFinite(year) &&
        Number.isFinite(month) &&
        Number.isFinite(day)
      ) {
        const retireDate = new Date(year, month - 1, day);
        retireDate.setHours(0, 0, 0, 0);
        if (!Number.isNaN(retireDate.getTime())) {
          retireTs = retireDate.getTime();
        }
      }
    }
  }
  fireForecastCosts = annual;
  fireForecastFrequency = frequency;
  fireForecastInflation = inflation;
  fireForecastRetireDate = retireTs;
  updateFireForecastInputs();
  persist();
  updateFireForecastCard();
}
