function submitSimpleInterestForm() {
  const P = +$("si-principal").value,
    R = +$("si-rate").value,
    T = +$("si-years").value;
  const { annual, total, daily, weekly, monthly } = simpleInterestBreakdown(P, R, T);
  $("simpleInterestResult").innerHTML = `
  <div class="mt-4">
    <p class="text-lg font-semibold mb-2">Future Value: ${fmtCurrency(total)}</p>
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
    <thead class="bg-gray-200 dark:bg-gray-700">
      <tr>
        <th class="table-header">Period</th>
        <th class="table-header">Interest Accrued</th>
      </tr>
    </thead>
    <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700 text-sm text-left">
      <tr><td class="px-6 py-3">Daily</td><td class="px-6 py-3">${fmtCurrency(daily)}</td></tr>
      <tr><td class="px-6 py-3">Weekly</td><td class="px-6 py-3">${fmtCurrency(weekly)}</td></tr>
      <tr><td class="px-6 py-3">Monthly</td><td class="px-6 py-3">${fmtCurrency(monthly)}</td></tr>
      <tr><td class="px-6 py-3">Yearly</td><td class="px-6 py-3">${fmtCurrency(annual)}</td></tr>
    </tbody>
  </table>
</div>
  </div>`;
}

function submitInterestRateDifferenceForm() {
  const amount = +$("interest-difference-amount").value;
  const rateA = +$("interest-rate-a").value;
  const rateB = +$("interest-rate-b").value;
  const interestA = amount * (rateA / 100);
  const interestB = amount * (rateB / 100);
  const difference = interestB - interestA;
  const diffAbs = Math.abs(difference);
  const summary = (() => {
    if (!Number.isFinite(interestA) || !Number.isFinite(interestB)) {
      return "Enter valid numbers to compare the two rates.";
    }
    if (difference > 0) {
      return `The comparative rate pays ${fmtCurrency(diffAbs)} more interest each year than the base rate.`;
    }
    if (difference < 0) {
      return `The base rate pays ${fmtCurrency(diffAbs)} more interest each year than the comparative rate.`;
    }
    return "Both rates pay the same yearly interest.";
  })();
  $("interestDifferenceResult").innerHTML = `
  <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-4 text-gray-700 dark:text-gray-200">
    <h4 class="text-lg font-semibold mb-2">Yearly interest comparison</h4>
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
        <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700 text-sm">
          <tr><th class="px-4 py-2 font-medium">Base rate interest</th><td class="px-4 py-2">${fmtCurrency(interestA)}</td></tr>
          <tr><th class="px-4 py-2 font-medium">Comparative rate interest</th><td class="px-4 py-2">${fmtCurrency(interestB)}</td></tr>
          <tr><th class="px-4 py-2 font-medium">Difference</th><td class="px-4 py-2 font-semibold">${fmtCurrency(diffAbs)}</td></tr>
        </tbody>
      </table>
    </div>
    <p class="text-sm mt-3">${summary}</p>
  </div>`;
}

function submitCompoundForm() {
  const p = +$("ci-principal").value,
    r = +$("ci-rate").value,
    t = +$("ci-years").value,
    c = +$("ci-contribution").value;
  const freq = ($("ci-frequency") && $("ci-frequency").value) || "monthly";
  const perYearMap = {
    daily: 365,
    weekly: 52,
    monthly: 12,
    yearly: 1,
  };
  const m = perYearMap[freq] || 12;
  if (r <= -100 * m || t < 0 || Math.abs(t * 12 - Math.round(t * 12)) > 1e-8) {
    $("compoundResult").textContent = "Use whole months and an interest rate above −100% per compounding interval.";
    return;
  }
  const fv = Forecast.calculateFutureValueFreq(p, c, r, t, m);
  const totalContrib = p + c * Math.round(t * 12);
  const totalInterest = fv - totalContrib;
  const yearly = totalInterest / (t || 1);
  const monthly = totalInterest / ((t || 1) * 12);
  const weekly = totalInterest / ((t || 1) * 52);
  const daily = totalInterest / ((t || 1) * 365.25);
  $("compoundResult").innerHTML = `
  <div class="mt-4">
    <p class="text-lg font-semibold mb-2">Future Value: ${fmtCurrency(fv)}</p>
<div class="overflow-x-auto">
  <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
    <thead class="bg-gray-200 dark:bg-gray-700">
      <tr>
        <th class="table-header">Period</th>
        <th class="table-header">Interest Accrued (avg)</th>
      </tr>
    </thead>
    <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700 text-sm text-left">
      <tr><td class="px-6 py-3">Daily</td><td class="px-6 py-3">${fmtCurrency(daily)}</td></tr>
      <tr><td class="px-6 py-3">Weekly</td><td class="px-6 py-3">${fmtCurrency(weekly)}</td></tr>
      <tr><td class="px-6 py-3">Monthly</td><td class="px-6 py-3">${fmtCurrency(monthly)}</td></tr>
      <tr><td class="px-6 py-3">Yearly</td><td class="px-6 py-3">${fmtCurrency(yearly)}</td></tr>
    </tbody>
  </table>
</div>
<p class="text-xs text-gray-500 dark:text-gray-400 mt-2">Compound calculator shows average interest per period over the full term.</p>
  </div>`;
}
