function submitTakeHomePayForm(form: HTMLFormElement) {
  const resultEl = $("takeHomeResult");
  if (!resultEl) return;
  const incomeInput = form["take-home-income"];
  const freqInput = form["take-home-frequency"];
  const taxYearInput = form["take-home-tax-year"];
  const taxCodeInput = form["take-home-tax-code"];
  const bonusInput = form["take-home-bonus"];
  const sacrificeInput = form["take-home-sacrifice"];
  const sacrificeTypeInput = form["take-home-sacrifice-type"];
  const pensionMethodInput = form["take-home-pension-method"];
  const studentLoanInput = form["take-home-student-loan"];
  const incomeValue = parseFloat(incomeInput?.value);
  if (!(incomeValue > 0)) {
    resultEl.innerHTML =
      '<p class="text-sm text-red-600">Enter your income to estimate take home pay.</p>';
    return;
  }
  const taxYearCfg = getTaxYearConfig(taxYearInput?.value);
  const frequency =
    freqInput?.value === "monthly" || freqInput?.value === "annual"
      ? freqInput.value
      : "annual";
  const annualIncome =
    frequency === "monthly" ? incomeValue * 12 : incomeValue;
  const bonusValue = Number.parseFloat(bonusInput?.value);
  const bonus =
    Number.isFinite(bonusValue) && bonusValue > 0 ? bonusValue : 0;
  const sacrificeType = sacrificeTypeInput?.value;
  const contribution = Number.parseFloat(sacrificeInput?.value);
  // Fixed amounts use the pension frequency independently of the salary input.
  const sacrificeRaw = sacrificeType === "monthly" ? contribution * 12 : contribution;
  const contributionMethod =
    pensionMethodInput?.value === "relief" ? "relief" : "sacrifice";
  if (sacrificeRaw > (sacrificeType === "percent" ? 100 : annualIncome)) {
    resultEl.textContent = "Pension contributions cannot exceed regular gross pay in this estimate.";
    return;
  }
  const pensionGrossContribution = (() => {
    const normalized =
      Number.isFinite(sacrificeRaw) && sacrificeRaw > 0 ? sacrificeRaw : 0;
    if (!normalized) return 0;
    const base =
      sacrificeType === "percent"
        ? (annualIncome * Math.min(normalized, 100)) / 100
        : normalized;
    return Math.min(annualIncome, base);
  })();
  const taxCode = (taxCodeInput?.value || "1257L").trim().toUpperCase();
  const plan = studentLoanInput?.value || "none";
  const estimate = calculateTakeHome({
    salary: annualIncome, bonus, code: taxCode, pension: pensionGrossContribution,
    method: contributionMethod, plan, config: taxYearCfg,
  });
  if (!estimate) {
    resultEl.textContent = "Unsupported tax code. Use a numeric L, M, N or T code, BR, D0, D1 or NT for England, Wales or Northern Ireland.";
    return;
  }

  const { yearly, monthly, withBonus } = estimate;
  const rows = [
    ["Gross income", "gross"],
    ["Gross pension contribution", "pension"],
    ...(yearly.topUp > 0 ? [["Included HMRC top-up", "topUp"]] : []),
    ["Taxable income", "taxable"],
    ["Income tax", "incomeTax"],
    ["National Insurance", "ni"],
    ["Student loan", "loan"],
    ["Take home", "net"],
  ];
  const pensionNote = contributionMethod === "relief"
    ? `Your personal contribution is ${fmtCurrency(pensionGrossContribution * 0.8)} per year. The estimate includes any extra rate relief on standard banded income, which you may need to claim separately.`
    : "Salary sacrifice reduces pay before income tax, National Insurance and student loan deductions.";
  const bonusNote = bonus > 0
    ? `The year includes one ${fmtCurrency(bonus)} bonus. Its net effect is ${fmtCurrency(withBonus.net - monthly.net)}. The bonus month includes the full change in annual income tax. Actual PAYE timing may differ.`
    : "";
  const loanNote = plan === "plan5" && taxYearCfg.key === 2025
    ? "Plan 5 repayments start in April 2026." : "";
  resultEl.innerHTML = `
    <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-4 text-gray-700 dark:text-gray-200">
      <h4 class="text-lg font-semibold">Estimated take home: ${fmtCurrency(yearly.net)} per year</h4>
      <p class="text-sm">Tax code ${taxCode}, ${taxYearCfg.label} thresholds.</p>
      <div class="overflow-x-auto">
        <table data-summary-column="1" class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm text-left">
          <thead class="bg-gray-200 dark:bg-gray-700">
            <tr>
              <th class="px-4 py-2">Line item</th>
              <th class="px-4 py-2 text-right">Yearly</th>
              <th class="px-4 py-2 text-right">Regular month</th>
              ${bonus > 0 ? '<th class="px-4 py-2 text-right">Bonus month</th>' : ""}
            </tr>
          </thead>
          <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
            ${rows.map(([label, key]) => `<tr>
              <th class="px-4 py-2 font-medium text-left">${label}</th>
              <td class="px-4 py-2 font-semibold text-right">${fmtCurrency(yearly[key])}</td>
              <td class="px-4 py-2 text-right">${fmtCurrency(monthly[key])}</td>
              ${bonus > 0 ? `<td class="px-4 py-2 text-right">${fmtCurrency(withBonus[key])}</td>` : ""}
            </tr>`).join("")}
          </tbody>
        </table>
      </div>
      <p class="text-xs text-gray-500 dark:text-gray-400 mt-3">
        ${pensionNote} ${bonusNote} ${loanNote}
      </p>
    </div>`;
}
