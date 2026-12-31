function scenarioReturn(input, fallback) {
  const value = Number.parseFloat(input);
  return Number.isFinite(value) ? value : fallback;
}

function getAnnualAssetFeeRate(asset) {
  if (!asset || typeof asset !== "object") return 0;
  return toNonNegativeNumber(asset.annualFeeRate, 0);
}

function getAnnualAssetFeeCap(asset) {
  if (!asset || typeof asset !== "object") return 0;
  return toNonNegativeNumber(asset.annualFeeCap, 0);
}

let taxSettings = normalizeTaxSettings();
let taxComputationCache = null;

function invalidateTaxCache() {
  taxComputationCache = null;
}

function computeAssetTaxDetails(rateDate = Date.now()) {
  const now = Date.now();
  // Reprice opening balances at rate changes, keeping the existing allowance order.
  if (!taxComputationCache || now >= taxComputationCache.nextStart) {
    const boundaries = assets.map(guaranteeEnd).filter(end => Number.isFinite(end) && end > now).sort((a, b) => a - b);
    taxComputationCache = { boundaries, nextStart: boundaries[0] ?? Infinity, periods: new Map() };
  }
  const cache = taxComputationCache;
  const period = cache.boundaries.findIndex(end => end > rateDate);
  if (cache.periods.has(period)) return cache.periods.get(period);
  taxSettings = normalizeTaxSettings(taxSettings);
  const band = getTaxBandConfig(taxSettings.band);
  const allowances = {
    income: toNonNegativeNumber(taxSettings.incomeAllowance, 0),
    rental: 0,
    dividend: toNonNegativeNumber(taxSettings.dividendAllowance, 0),
    capital: toNonNegativeNumber(taxSettings.capitalAllowance, 0),
  };

  // Each holding keeps its opening tax rate. Reserve allowances for today's
  // holdings first, then share the remainder among holdings starting together.
  const remaining = Object.fromEntries(SCENARIO_KEYS.map(key => [key, { ...allowances }]));
  const current = openingTax(assets, now, band, remaining, rateDate);
  const projected = new Map(current.detailMap);
  const future = new Map();
  for (const asset of assets) {
    if (!asset) continue;
    const start = getStartDate(asset);
    if (start <= now) continue;
    if (!future.has(start)) future.set(start, []);
    future.get(start).push(asset);
  }
  const starts = [...future.keys()].sort((a, b) => a - b);
  for (const start of starts) {
    const group = openingTax(future.get(start), start, band, remaining, Math.max(start, rateDate));
    for (const [id, detail] of group.detailMap) projected.set(id, detail);
  }
  cache.nextStart = Math.min(cache.nextStart, starts[0] ?? Infinity);
  const result = { ...current, projected, band, allowances, nextStart: cache.nextStart };
  cache.periods.set(period, result);
  return result;
}

function openingTax(holdings, asOf, band, remaining, rateDate = asOf) {
  const scenarioTotals = SCENARIO_KEYS.reduce((acc, key) => {
    acc[key] = { income: 0, rental: 0, dividend: 0, capital: 0 };
    return acc;
  }, {});

  const currentValues = new Map();
  holdings.forEach((asset) => {
    if (!asset) return;
    const id = asset.dateAdded;
    const baseValue = calculateCurrentValue(asset, asOf);
    currentValues.set(id, baseValue);
    const meta = getTaxTreatmentMeta(asset.taxTreatment);
    if (!meta?.totalsKey || !(baseValue > 0)) return;
    SCENARIO_KEYS.forEach((scenario) => {
      const grossRate = getGrossRate(asset, scenario, rateDate);
      if (!(grossRate > 0)) return;
      const amount = baseValue * (grossRate / 100);
      scenarioTotals[scenario][meta.totalsKey] += amount;
    });
  });

  const taxableRatios = SCENARIO_KEYS.reduce((acc, key) => {
    const totals = scenarioTotals[key];
    acc[key] = {};
    Object.keys(remaining[key]).forEach((type) => {
      const total = totals[type] || 0;
      const allowance = remaining[key][type] || 0;
      if (!(total > 0)) {
        acc[key][type] = 0;
        return;
      }
      const taxable = Math.max(0, total - allowance);
      acc[key][type] = Math.min(1, taxable / total);
    });
    return acc;
  }, {});

  const detailMap = new Map();
  holdings.forEach((asset) => {
    if (!asset) return;
    const id = asset.dateAdded;
    const baseValue = currentValues.get(id) || 0;
    const meta = getTaxTreatmentMeta(asset.taxTreatment);
    const detail = {};
    SCENARIO_KEYS.forEach((scenario) => {
      const grossRate = getGrossRate(asset, scenario, rateDate);
      const grossAmount = baseValue * (grossRate / 100);
      const annualFeeRate = asset.guarantee && rateDate > cashCutoff(asset) ? 0 : getAnnualAssetFeeRate(asset);
      const annualFeeCap = getAnnualAssetFeeCap(asset);
      const annualFeeAmountUncapped = baseValue * (annualFeeRate / 100);
      const annualFeeAmount =
        annualFeeCap > 0
          ? Math.min(annualFeeAmountUncapped, annualFeeCap)
          : annualFeeAmountUncapped;
      const annualFeeEffectiveRate =
        baseValue > 0 ? (annualFeeAmount / baseValue) * 100 : annualFeeRate;
      let taxableAmount = 0;
      let allowanceShare = 0;
      let taxDue = 0;
      let netRate = grossRate;
      let effectiveTaxRate = 0;
      if (meta?.totalsKey && meta.rateKey && baseValue > 0 && grossRate > 0) {
        const ratio = taxableRatios[scenario][meta.totalsKey] || 0;
        taxableAmount = grossAmount * ratio;
        allowanceShare = grossAmount - taxableAmount;
        const taxRate = band[meta.rateKey] || 0;
        taxDue = taxableAmount * (taxRate / 100);
        const netAmount = grossAmount - taxDue;
        netRate = baseValue > 0 ? (netAmount / baseValue) * 100 : grossRate;
        if (grossAmount > 0) effectiveTaxRate = taxDue / grossAmount;
      }
      // A zero opening balance may receive contributions later.
      if (!baseValue && grossRate > 0 && meta?.rateKey &&
          scenarioTotals[scenario][meta.totalsKey] >= remaining[scenario][meta.totalsKey]) {
        netRate *= 1 - band[meta.rateKey] / 100;
      }
      netRate -= annualFeeEffectiveRate;
      detail[scenario] = {
        grossRate,
        netRate,
        annualGross: grossAmount,
        annualFeeRate,
        annualFeeCap,
        annualFeeAmount,
        annualFeeAmountUncapped,
        annualFeeEffectiveRate,
        annualTax: taxDue,
        annualNet: grossAmount - taxDue - annualFeeAmount,
        taxableAmount,
        allowanceShare,
        taxRateApplied: meta?.rateKey ? band[meta.rateKey] || 0 : 0,
        effectiveTaxRate,
      };
    });
    detailMap.set(id, detail);
  });

  const totals = SCENARIO_KEYS.reduce((acc, scenario) => {
    acc[scenario] = {};
    Object.keys(remaining[scenario]).forEach((type) => {
      const total = scenarioTotals[scenario][type] || 0;
      const allowance = remaining[scenario][type] || 0;
      remaining[scenario][type] = Math.max(0, allowance - total);
      const taxableRatio = taxableRatios[scenario][type] || 0;
      const taxable = total * taxableRatio;
      const taxRateKey =
        type === "income" || type === "rental"
          ? "incomeRate"
          : type === "dividend"
            ? "dividendRate"
            : "capitalGainsRate";
      const taxRate = band[taxRateKey] || 0;
      acc[scenario][type] = {
        total,
        allowance,
        taxable,
        allowanceCovered: Math.min(total, allowance),
        taxRate,
        taxDue: taxable * (taxRate / 100),
      };
    });
    return acc;
  }, {});

  return { detailMap, totals };
}

function describeAssetTax(asset) {
  const meta = getTaxTreatmentMeta(asset?.taxTreatment);
  if (!meta) return "";
  return `<span class="inline-flex items-center gap-2 whitespace-nowrap">${meta.label}</span>`;
}

function clearTaxCalculatorResult() {
  const el = $("taxCalculatorResult");
  if (el) el.innerHTML = "";
}

function updateTaxSettingsUI() {
  const bandSelect = $("taxBandSelect");
  if (bandSelect && bandSelect.value !== taxSettings.band)
    bandSelect.value = taxSettings.band;
  const formatInput = (val) => {
    const num = Number.parseFloat(val);
    if (!Number.isFinite(num)) return "";
    return Number(num.toFixed(2)).toString();
  };
  const incomeInput = $("taxIncomeAllowance");
  if (incomeInput) incomeInput.value = formatInput(taxSettings.incomeAllowance);
  const dividendInput = $("taxDividendAllowance");
  if (dividendInput)
    dividendInput.value = formatInput(taxSettings.dividendAllowance);
  const capitalInput = $("taxCapitalAllowance");
  if (capitalInput)
    capitalInput.value = formatInput(taxSettings.capitalAllowance);
  const summary = $("taxBandSummary");
  if (summary) summary.textContent = getBandSummary(taxSettings.band);
  const allowanceSummary = $("taxAllowanceSummary");
  if (allowanceSummary)
    allowanceSummary.textContent = `Savings: ${fmtCurrency(
      taxSettings.incomeAllowance,
    )}, Dividends: ${fmtCurrency(taxSettings.dividendAllowance)}, Capital gains: ${fmtCurrency(
      taxSettings.capitalAllowance,
    )}`;
  updateTaxCalculatorInputs();
}

function applyTaxSettingsChanges({
  refreshUI = false,
  clearCalculator = false,
} = {}) {
  taxSettings = normalizeTaxSettings(taxSettings);
  if (refreshUI) updateTaxSettingsUI();
  refreshFinancialViews("tax");
  if (clearCalculator) clearTaxCalculatorResult();
}
