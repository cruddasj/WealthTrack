// --- Events and init ---
function handleFormSubmit(e) {
  e.preventDefault();
  let form = e.currentTarget;
  if (!(form instanceof HTMLFormElement)) {
    if (e.target instanceof HTMLFormElement) form = e.target;
    else if (e.target?.closest) form = e.target.closest("form");
    else form = null;
  }
  if (!form) return;
  switch (form.id) {
    case "assetForm": {
      const newAsset: Asset = {
        assetKey: createAssetKey(),
        valuationDate: formatDateForInput(new Date()),
        dataSource: "manual",
        name: form.assetName.value,
        portfolioIcon: form.querySelector("[name=portfolioIcon]:checked")?.value || "Auto",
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
      break;
    }
    case "incomeForm": {
      const newIncome: CashFlow = {
        name: form.incomeName.value,
        portfolioIcon: form.querySelector("[name=portfolioIcon]:checked")?.value || "Auto",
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
      break;
    }
    case "expenseForm": {
      const newExpense: CashFlow = {
        name: form.expenseName.value,
        portfolioIcon: form.querySelector("[name=portfolioIcon]:checked")?.value || "Auto",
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
      break;
    }
    case "liabilityForm": {
      const newLiab: Liability = {
        name: form.liabilityName.value,
        portfolioIcon: form.querySelector("[name=portfolioIcon]:checked")?.value || "Auto",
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
      break;
    }
    case "eventForm": {
      const direction = form.eventDirection?.value === "loss" ? "loss" : "gain";
      const rawAmount = parseFloat(form.eventAmount.value);
      const normalizedAmount = Number.isFinite(rawAmount)
        ? Math.abs(rawAmount)
        : NaN;
      const ev: ScenarioEvent = {
        name: form.eventName.value,
        amount: direction === "loss" ? -normalizedAmount : normalizedAmount,
        isPercent: form.eventType.value === "percent",
        date: toTimestamp(form.eventDate.value),
      };
      const assetId = form.eventAsset.value;
      if (assetId) ev.assetId = Number(assetId);
      if (!ev.name || !Number.isFinite(ev.amount) || !ev.date) return;
      simEvents.push(ev);
      simEvents.sort((a, b) => a.date - b.date);
      renderEvents();
      updateEmptyStates();
      form.reset();
      if (form.eventDirection) form.eventDirection.value = "gain";
      break;
    }
    case "fireForm": {
      const amount = parseFloat(form.fireLivingExpenses.value);
      const frequency =
        form.fireExpensesFrequency.value === "monthly" ? "monthly" : "annual";
      const rate = parseFloat(form.fireWithdrawalRate.value);
      if (!(amount > 0)) {
        showAlert("Enter your living costs to calculate your FIRE target.");
        break;
      }
      if (!(rate > 0)) {
        showAlert("Safe withdrawal rate must be greater than zero.");
        break;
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
      break;
    }
    case "fireForecastForm": {
      const amount = parseFloat(form.fireForecastLivingCosts.value);
      const frequency =
        form.fireForecastFrequency.value === "monthly" ? "monthly" : "annual";
      if (!(amount > 0)) {
        showAlert("Enter your living costs to project your FIRE readiness.");
        break;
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
      break;
    }
    case "stressTestForm": {
      const runsInput = document.getElementById("stressRuns") as HTMLInputElement;
      const scenarioSelect = document.getElementById("stressScenario") as HTMLSelectElement;
      const runs = runsInput.valueAsNumber;
      const scenario = scenarioSelect?.value || "base";
      if (!canRunStressTest()) {
        updateEmptyStates();
        break;
      }
      if (!stressAssetIds.size) {
        assets.forEach((a) => stressAssetIds.add(a.dateAdded));
        renderStressAssetOptions();
      }
      const selected = [...stressAssetIds];
      if (selected.length === 0) {
        const target = $("stressTestResult");
        if (target)
          target.innerHTML =
            '<p class="text-red-600">Select at least one asset for the stress test.</p>';
        break;
      }
      const res = runStressTest(runs, scenario, selected);
      runsInput.value = String(res.runs);
      const fmt = (date: Date) => date.toLocaleString("default", { month: "short", year: "numeric" });
      const year = getGoalTargetYear();
      const horizon = year ? `by ${year}` : "within 30 years";
      let html = `<p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${res.latest
        ? `Suggested goal date: ${fmt(res.latest)}`
        : "No suggested date"}</p>
        <p>${res.successes} of ${res.runs} simulations reached the goal ${horizon} (${Number(res.pct.toFixed(1))}%).</p>`;
      if (res.latest) {
        html += `<p class="mt-2 text-gray-600 dark:text-gray-300">Earliest: ${fmt(res.earliest)} · Median: ${fmt(res.median)}</p>`;
      }
      stressSampleEvents = res.sample.events;
      stressSort = { key: "date", dir: "asc" };
      html += `<div id="stressEventsCard" class="card is-collapsible collapsed mt-4">
      <h4 class="text-md font-medium text-gray-900 dark:text-gray-100">${res.latest ? "Events from the suggested run" : "Sample events"}</h4>
      <div class="card-body">
        <div class="overflow-x-auto">
          <table data-summary-column="2" class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
            <thead id="stressEventsTableHeader" class="bg-gray-200 dark:bg-gray-700"></thead>
            <tbody id="stressEventsTableBody" class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700"></tbody>
          </table>
        </div>
      </div>
    </div>`;
      const resEl = $("stressTestResult");
      if (resEl) {
        resEl.className = "mt-4 text-sm";
        resEl.innerHTML = html;
      }
      buildStressHeader();
      renderStressEvents();
      setupCardCollapsing();
      break;
    }
    case "taxImpactForm": {
      const resultEl = $("taxCalculatorResult");
      if (!resultEl) break;
      const scenario = form.taxScenario.value || "base";
      const scenarioText =
        scenario === "low"
          ? "Low growth scenario"
          : scenario === "high"
            ? "High growth scenario"
            : "Expected growth scenario";
      const assetId = form.taxAssetSelect.value;
      const band = getTaxBandConfig(taxSettings.band);
      const metaFromTreatment = (treatment) => getTaxTreatmentMeta(treatment);

      if (assetId) {
        const asset = assets.find((a) => String(a.dateAdded) === assetId);
        if (!asset) {
          resultEl.innerHTML =
            '<p class="text-sm text-red-600">Selected asset could not be found. Please choose another asset.</p>';
          break;
        }
        const taxDetails = computeAssetTaxDetails();
        const detail = taxDetails.detailMap.get(asset.dateAdded);
        const scenarioDetail =
          (detail && detail[scenario]) || detail?.base || detail?.expected;
        const grossRate =
          scenarioDetail?.grossRate ?? getGrossRate(asset, "base");
        const netRate = scenarioDetail?.netRate ?? grossRate;
        const annualGross = scenarioDetail?.annualGross ?? 0;
        const annualTax = scenarioDetail?.annualTax ?? 0;
        const taxableAmount = scenarioDetail?.taxableAmount ?? 0;
        const allowanceCovered = scenarioDetail?.allowanceShare ?? 0;
        const value = calculateCurrentValue(asset);
        const fee = scenarioDetail?.annualFeeAmount ?? 0;
        const netAmount = scenarioDetail?.annualNet ?? 0;
        const meta = metaFromTreatment(asset.taxTreatment);
        const totals = meta?.totalsKey
          ? taxDetails.totals[scenario]?.[meta.totalsKey] || null
          : null;
        const allowanceNote = (() => {
          if (!meta?.allowanceKey || !totals) return meta?.info || "";
          const covered = totals.allowanceCovered || 0;
          const taxable = totals.taxable || 0;
          return `Across all assets taxed as ${meta.allowanceLabel}, projected returns total ${fmtCurrency(
            totals.total,
          )}. Your allowance covers ${fmtCurrency(covered)}, leaving ${fmtCurrency(
            taxable,
          )} taxable at ${formatPercent(totals.taxRate)}.`;
        })();
        resultEl.innerHTML = `
        <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-4 text-gray-700 dark:text-gray-200">
          <h4 class="text-lg font-semibold mb-1">Estimated tax due: ${fmtCurrency(Math.max(0, annualTax))}</h4>
          <p class="text-sm">${scenarioText} using ${formatPercent(grossRate)} growth on ${fmtCurrency(value)}.</p>
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm text-left">
              <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                <tr><th class="px-4 py-2 font-medium">Gross return</th><td class="px-4 py-2">${fmtCurrency(annualGross)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Allowance used</th><td class="px-4 py-2">${fmtCurrency(
                  Math.max(0, allowanceCovered),
                )}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Taxable amount</th><td class="px-4 py-2">${fmtCurrency(
                  Math.max(0, taxableAmount),
                )}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Tax rate</th><td class="px-4 py-2">${formatPercent(
                  scenarioDetail?.taxRateApplied ?? band.incomeRate,
                )}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Tax due</th><td class="px-4 py-2 font-semibold">${fmtCurrency(
                  Math.max(0, annualTax),
                )}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Platform fee</th><td class="px-4 py-2">${fmtCurrency(fee)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Net return</th><td class="px-4 py-2">${fmtCurrency(
                  netAmount,
                )} (${formatPercent(netRate)} net)</td></tr>
              </tbody>
            </table>
          </div>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-3">${allowanceNote}</p>
        </div>`;
        break;
      }

      const rawValue = parseFloat(form.taxAssetValue.value);
      if (!(rawValue > 0)) {
        resultEl.innerHTML =
          '<p class="text-sm text-red-600">Enter the asset value you want to analyse.</p>';
        break;
      }
      const grossRate = parseFloat(form.taxAssetReturn.value) || 0;
      const treatment = normalizeTaxTreatment(form.taxAssetTreatment.value);
      const meta = metaFromTreatment(treatment);
      const grossAmount = rawValue * (grossRate / 100);
      const allowance = meta?.allowanceSetting
        ? toNonNegativeNumber(taxSettings[meta.allowanceSetting], 0)
        : 0;
      const taxableAmount =
        meta?.rateKey && grossAmount > 0
          ? Math.max(0, grossAmount - allowance)
          : 0;
      const allowanceCovered = meta.allowanceKey ? Math.max(0, grossAmount - taxableAmount) : 0;
      const taxRate = meta?.rateKey ? band[meta.rateKey] || 0 : 0;
      const annualTax = taxableAmount * (taxRate / 100);
      const netAmount = grossAmount - annualTax;
      const netRate = rawValue > 0 ? (netAmount / rawValue) * 100 : grossRate;
      const manualNote = meta?.allowanceKey
        ? `Assumes your full ${meta.allowanceLabel} of ${fmtCurrency(
            allowance,
          )} is available for this asset and taxed at ${formatPercent(taxRate)} after the allowance.`
        : meta?.info || "No UK tax applies to this treatment.";
      resultEl.innerHTML = `
        <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-4 text-gray-700 dark:text-gray-200">
          <h4 class="text-lg font-semibold mb-1">Estimated tax due: ${fmtCurrency(Math.max(0, annualTax))}</h4>
          <p class="text-sm">${scenarioText} using ${formatPercent(grossRate)} growth on ${fmtCurrency(rawValue)}.</p>
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm text-left">
              <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                <tr><th class="px-4 py-2 font-medium">Gross return</th><td class="px-4 py-2">${fmtCurrency(grossAmount)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Allowance used</th><td class="px-4 py-2">${fmtCurrency(
                  Math.max(0, allowanceCovered),
                )}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Taxable amount</th><td class="px-4 py-2">${fmtCurrency(
                  Math.max(0, taxableAmount),
                )}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Tax rate</th><td class="px-4 py-2">${formatPercent(taxRate)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Tax due</th><td class="px-4 py-2 font-semibold">${fmtCurrency(
                  Math.max(0, annualTax),
                )}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Net return</th><td class="px-4 py-2">${fmtCurrency(
                  netAmount,
                )} (${formatPercent(netRate)} net)</td></tr>
              </tbody>
            </table>
          </div>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-3">${manualNote}</p>
        </div>`;
      break;
    }
    case "takeHomePayForm": {
      const resultEl = $("takeHomeResult");
      if (!resultEl) break;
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
        break;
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
        break;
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
        break;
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
      break;
    }
    case "simpleInterestForm": {
      const P = +$("si-principal").value,
        R = +$("si-rate").value,
        T = +$("si-years").value;
      const annual = P * (R / 100);
      const totalInterest = annual * T;
      const total = P + totalInterest;
      const daily = annual / 365.25;
      const weekly = annual / 52;
      const monthly = annual / 12;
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
      break;
    }

    case "passiveIncomeTargetForm": {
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
        break;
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
      break;
    }

    case "interestRateDifferenceForm": {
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
      break;
    }

    case "stockProfitForm": {
      const price = +$("stock-price").value,
        tax = +$("sdrt-tax").value,
        target = +$("target-return").value;
      if (!(price > 0 && tax >= 0 && target >= -100)) {
        $("stockProfitResult").textContent = "Check the price, purchase tax and target return.";
        break;
      }
      const salePrice = price * (1 + tax / 100) * (1 + target / 100);
      $("stockProfitResult").innerHTML =
        `<p class="text-xl font-bold mt-2">Required Sale Price: ${minimumSalePrice(salePrice)}p</p>`;
      break;
    }

    case "stockProfitAmountForm": {
      const price = +$("stock-price-profit").value,
        tax = +$("sdrt-tax-profit").value,
        shares = +$("stock-shares-profit").value,
        profit = +$("target-profit").value;
      if (!(shares > 0 && price > 0 && tax >= 0)) {
        $("stockProfitAmountResult").textContent = "Enter a positive price and share count, and a non-negative tax rate.";
        break;
      }
      const costPerShare = (price / 100) * (1 + tax / 100);
      const totalCost = costPerShare * shares;
      const salePrice = ((totalCost + profit) / shares) * 100;
      if (salePrice < 0) {
        $("stockProfitAmountResult").textContent = "A sale price cannot be negative.";
        break;
      }
      const returnPct = (profit / totalCost) * 100;
      $("stockProfitAmountResult").innerHTML = `
      <p class="text-xl font-bold mt-2">Required Sale Price: ${minimumSalePrice(salePrice)}p</p>
      <p class="text-lg mt-1">Return: ${returnPct.toFixed(2)}%</p>`;
      break;
    }

    case "compoundForm": {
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
        break;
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
      break;
    }
  }
}

function setupGrowthRates(form: HTMLFormElement) {
  const single = form.querySelector<HTMLInputElement>("[data-single-rate]");
  const low = form.querySelector<HTMLInputElement>("#lowGrowth, #editLowGrowth");
  const expected = form.querySelector<HTMLInputElement>("#assetReturn, #editAssetReturn");
  const high = form.querySelector<HTMLInputElement>("#highGrowth, #editHighGrowth");

  function feedback(field: HTMLInputElement) {
    const hint = document.createElement("p");
    hint.id = field.id + "Error";
    hint.className = "text-sm loss mt-1";
    hint.setAttribute("aria-live", "polite");
    field.after(hint);
    field.setAttribute("aria-describedby", hint.id);
    return (message: string) => {
      field.setCustomValidity(message);
      field.setAttribute("aria-invalid", String(!!message));
      hint.hidden = !message;
      hint.textContent = message;
    };
  }
  const lowError = feedback(low);
  const highError = feedback(high);
  const update = () => {
    for (const field of [low, high]) {
      field.parentElement.hidden = single.checked;
      field.disabled = single.checked;
      if (single.checked) field.value = expected.value;
    }
    // Blank fields are handled by required. Equal and negative rates are valid.
    lowError(low.valueAsNumber > expected.valueAsNumber
      ? "Low growth must be equal to or below the expected return." : "");
    highError(high.valueAsNumber < expected.valueAsNumber
      ? "High growth must be equal to or above the expected return." : "");
  };
  for (const input of [single, low, expected, high]) input.addEventListener("input", update);
  form.addEventListener("reset", () => queueMicrotask(update));
  update();
}
