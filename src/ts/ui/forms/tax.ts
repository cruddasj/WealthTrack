function submitTaxImpactForm(form: HTMLFormElement) {
  const resultEl = $("taxCalculatorResult");
  if (!resultEl) return;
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
      return;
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
    return;
  }

  const rawValue = parseFloat(form.taxAssetValue.value);
  if (!(rawValue > 0)) {
    resultEl.innerHTML =
      '<p class="text-sm text-red-600">Enter the asset value you want to analyse.</p>';
    return;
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
}
