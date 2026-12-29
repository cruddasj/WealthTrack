function submitPassiveIncomeTargetForm() {
  const income = +$("passive-income-amount").value;
  const frequency = (
    $("passive-income-frequency")?.value || "monthly"
  ).toLowerCase();
  const returnRate = +$("passive-income-return").value;
  const resultEl = $("passiveIncomeTargetResult");
  const periodsPerYear = {
    daily: 365.25,
    weekly: 52,
    monthly: 12,
    yearly: 1,
  };
  const periodLabels = {
    daily: "per day",
    weekly: "per week",
    monthly: "per month",
    yearly: "per year",
  };
  if (
    !Number.isFinite(income) ||
    income <= 0 ||
    !Number.isFinite(returnRate) ||
    returnRate <= 0
  ) {
    resultEl.innerHTML =
      '<p class="text-sm text-gray-700 dark:text-gray-300">Enter a target income above zero and an annual return rate greater than 0%.</p>';
    return;
  }
  const annualIncome = income * (periodsPerYear[frequency] || 12);
  const requiredInvestment = annualIncome / (returnRate / 100);
  const periodLabel = periodLabels[frequency] || "per period";
  resultEl.innerHTML = `
  <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-4 text-gray-700 dark:text-gray-200">
    <h4 class="text-lg font-semibold mb-2">Investment needed</h4>
    <p class="text-sm mb-3">
      You'd need about <strong>${fmtCurrency(requiredInvestment)}</strong> invested to earn ${fmtCurrency(income)} ${periodLabel} at ${returnRate.toFixed(2)}% a year.
    </p>
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
        <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700 text-sm">
          <tr><th class="px-4 py-2 font-medium">Target passive income</th><td class="px-4 py-2">${fmtCurrency(income)} ${periodLabel}</td></tr>
          <tr><th class="px-4 py-2 font-medium">Annual income equivalent</th><td class="px-4 py-2">${fmtCurrency(annualIncome)}</td></tr>
          <tr><th class="px-4 py-2 font-medium">Annual return rate</th><td class="px-4 py-2">${returnRate.toFixed(2)}%</td></tr>
          <tr><th class="px-4 py-2 font-medium">Investment required</th><td class="px-4 py-2 font-semibold">${fmtCurrency(requiredInvestment)}</td></tr>
        </tbody>
      </table>
    </div>
    <p class="text-xs text-gray-500 dark:text-gray-400 mt-3">Assumes steady payouts at the chosen annual return; real-world performance may vary.</p>
  </div>`;
}

function submitStockProfitForm() {
  const price = +$("stock-price").value,
    tax = +$("sdrt-tax").value,
    target = +$("target-return").value;
  if (!(price > 0 && tax >= 0 && target >= -100)) {
    $("stockProfitResult").textContent = "Check the price, purchase tax and target return.";
    return;
  }
  const salePrice = salePriceForReturn(price, tax, target);
  $("stockProfitResult").innerHTML =
    `<p class="text-xl font-bold mt-2">Required Sale Price: ${minimumSalePrice(salePrice)}p</p>`;
}

function submitStockProfitAmountForm() {
  const price = +$("stock-price-profit").value,
    tax = +$("sdrt-tax-profit").value,
    shares = +$("stock-shares-profit").value,
    profit = +$("target-profit").value;
  if (!(shares > 0 && price > 0 && tax >= 0)) {
    $("stockProfitAmountResult").textContent = "Enter a positive price and share count, and a non-negative tax rate.";
    return;
  }
  const { salePrice, returnPct } = salePriceForProfit(price, tax, shares, profit);
  if (salePrice < 0) {
    $("stockProfitAmountResult").textContent = "A sale price cannot be negative.";
    return;
  }
  $("stockProfitAmountResult").innerHTML = `
  <p class="text-xl font-bold mt-2">Required Sale Price: ${minimumSalePrice(salePrice)}p</p>
  <p class="text-lg mt-1">Return: ${returnPct.toFixed(2)}%</p>`;
}
