'use strict';

const GBP_CURRENCY = { locale: "en-GB", currency: "GBP", symbol: "£" };

const TAX_BANDS = {
  basic: {
    label: "Basic rate (20%)",
    incomeRate: 20,
    dividendRate: 10.75,
    capitalGainsRate: 18,
    defaultAllowances: { income: 1000, dividend: 500, capital: 3000 },
  },
  higher: {
    label: "Higher rate (40%)",
    incomeRate: 40,
    dividendRate: 35.75,
    capitalGainsRate: 24,
    defaultAllowances: { income: 500, dividend: 500, capital: 3000 },
  },
  additional: {
    label: "Additional rate (45%)",
    incomeRate: 45,
    dividendRate: 39.35,
    capitalGainsRate: 24,
    defaultAllowances: { income: 0, dividend: 500, capital: 3000 },
  },
};

const DEFAULT_TAX_SETTINGS = {
  band: "basic",
  incomeAllowance: 1000,
  dividendAllowance: 500,
  capitalAllowance: 3000,
};

// Employment income in England, Wales and Northern Ireland. Band limits
// apply to taxable income, after the personal allowance has been removed.
const DEFAULT_TAX_YEAR_KEY = 2026;
const EMPLOYMENT_THRESHOLDS = {
  basicLimit: 37700,
  higherLimit: 125140,
  primaryNiThreshold: 12570,
  upperNiThreshold: 50270,
  monthlyNi: { primaryNiThreshold: 1048, upperNiThreshold: 4189 },
};
const LOAN_THRESHOLDS: Record<number, Record<string, number>> = {
  2025: { plan1: 26065, plan2: 28470, plan4: 32745, postgrad: 21000 },
  2026: { plan1: 26900, plan2: 29385, plan4: 33795, plan5: 25000, postgrad: 21000 },
};

const TAX_TREATMENTS = {
  "tax-free": {
    label: "Tax-free or sheltered (ISA, pension)",
    allowanceKey: null,
    allowanceSetting: null,
    allowanceLabel: "No allowance needed",
    rateKey: null,
    totalsKey: null,
    info: "No UK tax is applied to growth or income while the asset stays in the wrapper.",
  },
  income: {
    label: "Savings interest and bond coupons",
    allowanceKey: "income",
    allowanceSetting: "incomeAllowance",
    allowanceLabel: "savings allowance",
    rateKey: "incomeRate",
    totalsKey: "income",
    info: "Use for savings interest and bond coupons eligible for the savings allowance.",
  },
  "rental-profit": {
    label: "Rental profit",
    allowanceKey: null,
    allowanceSetting: null,
    allowanceLabel: "No savings allowance",
    rateKey: "incomeRate",
    totalsKey: "rental",
    info: "Use taxable rental profit after allowable deductions. No savings allowance applies.",
  },
  dividend: {
    label: "Dividend tax",
    allowanceKey: "dividend",
    allowanceSetting: "dividendAllowance",
    allowanceLabel: "dividend allowance",
    rateKey: "dividendRate",
    totalsKey: "dividend",
    info: "Use for UK share dividends held outside tax shelters.",
  },
  "capital-gains": {
    label: "Capital gains tax",
    allowanceKey: "capital",
    allowanceSetting: "capitalAllowance",
    allowanceLabel: "capital gains allowance",
    rateKey: "capitalGainsRate",
    totalsKey: "capital",
    info: "Use for growth that is taxed when you sell the asset (e.g. funds held outside an ISA).",
  },
};

const fmtCurrency = (value: number | string) => {
  const amount =
    typeof value === "number" ? value : Number.parseFloat(value ?? "0");
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return safeAmount.toLocaleString(GBP_CURRENCY.locale, {
    style: "currency",
    currency: GBP_CURRENCY.currency,
  });
};

const fmtPercent = (value: number, { digits = 2, signed = false } = {}) => {
  const amount = Number.isFinite(value) ? value : 0;
  const formatter = new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
  const abs = formatter.format(Math.abs(amount));
  if (abs === "0") return "0%";
  if (amount > 0) return signed ? `+${abs}%` : `${abs}%`;
  return `-${abs}%`;
};

function calculateUkIncomeTax(gross: number, allowance: number, thresholds = EMPLOYMENT_THRESHOLDS, relief = 0) {
  const taxable = Math.max(0, gross - allowance);
  const basicLimit = (thresholds?.basicLimit ?? EMPLOYMENT_THRESHOLDS.basicLimit) + relief;
  const higherLimit = (thresholds?.higherLimit ?? EMPLOYMENT_THRESHOLDS.higherLimit) + relief;
  const basic = Math.min(taxable, basicLimit);
  const higher = Math.max(0, Math.min(taxable, higherLimit) - basicLimit);
  const additional = Math.max(0, taxable - higherLimit);
  return basic * 0.2 + higher * 0.4 + additional * 0.45;
}

function calculateUkNi(grossAfterPension: number, thresholds: typeof EMPLOYMENT_THRESHOLDS.monthlyNi | null = null) {
  const cfg = thresholds || EMPLOYMENT_THRESHOLDS;
  const primaryThreshold = cfg?.primaryNiThreshold ?? 12570;
  const upperThreshold = cfg?.upperNiThreshold ?? 50270;
  if (!(grossAfterPension > primaryThreshold)) return 0;
  const mainBand = Math.min(grossAfterPension, upperThreshold) - primaryThreshold;
  const upperBand = Math.max(0, grossAfterPension - upperThreshold);
  return mainBand * 0.08 + upperBand * 0.02;
}

function calculateStudentLoanRepayment(monthlyPay: number, planKey: string, config = getTaxYearConfig()) {
  const annualThreshold = config.loans[planKey];
  if (!annualThreshold) return 0;
  // HMRC publishes thresholds truncated to pence. Round the deduction down
  // to whole pounds per payslip, including a bonus only when it is paid.
  const thresholdPence = Math.floor(annualThreshold * 100 / 12);
  const excessPence = Math.max(0, Math.round(monthlyPay * 100) - thresholdPence);
  return Math.floor(excessPence * (planKey === "postgrad" ? 6 : 9) / 10000);
}

function calculateTakeHome({
  salary, bonus = 0, code = "1257L", pension = 0, method = "sacrifice",
  plan = "none", config = getTaxYearConfig(),
}: { salary: number; bonus?: number; code?: string; pension?: number; method?: string; plan?: string; config?: ReturnType<typeof getTaxYearConfig> }) {
  const taxCode = code.trim().toUpperCase().replace(/^C/, "");
  const flatRates: Record<string, number> = { BR: 0.2, D0: 0.4, D1: 0.45, NT: 0 };
  if (!/^(?:[0-9]{1,5}[LMNT]|BR|D0|D1|NT)$/.test(taxCode)) return null;
  const relief = method === "relief" ? pension : 0;
  const pay = method === "sacrifice" ? salary - pension : salary;
  const netContribution = relief * 0.8;

  function annualTax(gross: number) {
    // A bespoke code can already contain a reduced allowance. Only model
    // the statutory taper automatically for the standard code.
    const allowance = taxCode === "1257L"
      ? calculatePersonalAllowance(taxCode, gross - relief)
      : getAllowanceFromTaxCode(taxCode);
    const incomeTax = Object.hasOwn(flatRates, taxCode)
      ? gross * flatRates[taxCode]
      : calculateUkIncomeTax(gross, allowance, config, relief);
    return { incomeTax, taxable: Math.max(0, gross - allowance) };
  }

  function deductions(monthlyPay: number) {
    return {
      ni: Math.round(calculateUkNi(monthlyPay, config.monthlyNi) * 100) / 100,
      loan: calculateStudentLoanRepayment(monthlyPay, plan, config),
    };
  }

  const regular = annualTax(pay);
  const annual = annualTax(pay + bonus);
  const normalMonth = deductions(pay / 12);
  const bonusMonth = deductions(pay / 12 + bonus);
  const ni = 11 * normalMonth.ni + bonusMonth.ni;
  const loan = 11 * normalMonth.loan + bonusMonth.loan;
  const yearly = {
    gross: salary + bonus, pension, topUp: relief * 0.2, ...annual, ni, loan,
    net: pay + bonus - netContribution - annual.incomeTax - ni - loan,
  };
  const monthly = {
    gross: salary / 12, pension: pension / 12, topUp: yearly.topUp / 12,
    taxable: regular.taxable / 12, incomeTax: regular.incomeTax / 12, ...normalMonth,
    net: (pay - netContribution - regular.incomeTax) / 12 - normalMonth.ni - normalMonth.loan,
  };
  // Allocate the annual tax difference to the bonus month for comparison.
  // This is an annual liability estimate, not a cumulative PAYE simulation.
  const withBonus: Record<string, number> = {};
  for (const key of Object.keys(yearly) as (keyof typeof yearly)[]) withBonus[key] = yearly[key] - 11 * monthly[key];
  return { yearly, monthly, withBonus };
}

function toNonNegativeNumber(value: unknown, fallback = 0) {
  const num = Number.parseFloat(String(value));
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

function formatPercent(value: unknown) {
  const num = Number.parseFloat(String(value));
  if (!Number.isFinite(num)) return "0%";
  const display = Number(num.toFixed(2));
  return `${display}%`;
}

function getTaxBandConfig(band: string) {
  return TAX_BANDS[band as keyof typeof TAX_BANDS] || TAX_BANDS.basic;
}

function getBandSummary(bandKey: string) {
  const band = getTaxBandConfig(bandKey);
  return `${band.label}: ${formatPercent(band.incomeRate)} income, ${formatPercent(
    band.dividendRate,
  )} dividends, ${formatPercent(band.capitalGainsRate)} capital gains`;
}

function normalizeTaxTreatment(value: unknown) {
  const key = (value || "").toString() as keyof typeof TAX_TREATMENTS;
  return TAX_TREATMENTS[key] ? key : "tax-free";
}

function getTaxTreatmentMeta(value: unknown) {
  const key = normalizeTaxTreatment(value);
  return TAX_TREATMENTS[key];
}

function normalizeTaxSettings(settings: Partial<typeof DEFAULT_TAX_SETTINGS> | null = null) {
  const src = settings && typeof settings === "object" ? settings : {};
  const bandKey = TAX_BANDS[src.band as keyof typeof TAX_BANDS] ? src.band! : DEFAULT_TAX_SETTINGS.band;
  const band = getTaxBandConfig(bandKey);
  return {
    band: bandKey,
    incomeAllowance: toNonNegativeNumber(
      src.incomeAllowance,
      band.defaultAllowances.income,
    ),
    dividendAllowance: toNonNegativeNumber(
      src.dividendAllowance,
      band.defaultAllowances.dividend,
    ),
    capitalAllowance: toNonNegativeNumber(
      src.capitalAllowance,
      band.defaultAllowances.capital,
    ),
  };
}

function calculatePersonalAllowance(code: string, grossAfterPension: number) {
  const allowance = getAllowanceFromTaxCode(code);
  const taperStart = 100000;
  const excess = Math.max(0, grossAfterPension - taperStart);
  const taperReduction = excess / 2;
  return Math.max(0, allowance - taperReduction);
}

function getAllowanceFromTaxCode(code: string) {
  const normalized = (code || "").trim().toUpperCase().replace(/^C/, "");
  if (/^(BR|D0|D1|NT)$/.test(normalized)) return 0;
  const match = normalized.match(/^(\d{1,5})[LMNT]$/);
  return match ? Number(match[1]) * 10 : 12570;
}

function formatGrossNetRate(gross: number, net: number, separator = ", ") {
  const grossNum = Number.parseFloat(String(gross));
  const netNum = Number.parseFloat(String(net));
  if (!Number.isFinite(grossNum)) return "0%";
  if (!Number.isFinite(netNum)) return formatPercent(grossNum);
  if (formatPercent(grossNum) === formatPercent(netNum)) return formatPercent(grossNum);
  return `${formatPercent(grossNum)} gross${separator}${formatPercent(netNum)} after tax`;
}

const DEPOSIT_MONTH_STEPS: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };
const normalizeDepositLimit = (value: unknown) => {
  const count = Number(value);
  return Number.isSafeInteger(count) && count > 0 ? count : null;
};
// Older fixed-term savers used the limited deposit schedule to select cash.
function movesToCash(asset: Asset) {
  return asset.guarantee?.cash ?? !!(normalizeDepositLimit(asset.depositLimit) &&
    DEPOSIT_MONTH_STEPS[asset.frequency] && asset.originalDeposit > 0 && asset.cashAtMaturity !== false);
}

// The provider's last guaranteed date is inclusive in the user's calendar.
function guaranteeEnd(asset: Asset): number {
  const term = asset?.guarantee;
  if (!term || !Number.isFinite(term.rate)) return -Infinity;
  if (term.until === null) return Infinity;
  const date = new Date(term.until + "T00:00:00");
  return date.setDate(date.getDate() + 1);
}

function getGrossRate(asset: Asset, scenario: string, at = Date.now()) {
  if (asset?.guarantee) {
    if (at < guaranteeEnd(asset)) return asset.guarantee.rate;
    if (movesToCash(asset)) return 0;
  }
  if (!asset) return 0;
  const fallback = Number.parseFloat(String(asset.return)) || 0;
  if (scenario === "base") return fallback;
  if (scenario === "low") {
    const low = asset.lowGrowth;
    if (low != null) {
      const val = Number.parseFloat(String(low));
      if (Number.isFinite(val)) return val;
    }
    return fallback;
  }
  if (scenario === "high") {
    const high = asset.highGrowth;
    if (high != null) {
      const val = Number.parseFloat(String(high));
      if (Number.isFinite(val)) return val;
    }
    return fallback;
  }
  return fallback;
}

function parseCssNumber(value: unknown, fallback = 0) {
  if (typeof value !== "string") return fallback;
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatDateForInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatChangelogDate(value: string) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  try {
    return parsed.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch (_) {
    return parsed.toLocaleDateString();
  }
}

function compareAppVersions(a: string, b: string) {
  if (a === b) return 0;
  if (!a) return b ? -1 : 0;
  if (!b) return a ? 1 : 0;
  const partsA = toAppVersionParts(a);
  const partsB = toAppVersionParts(b);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i += 1) {
    const partA = partsA[i] ?? 0;
    const partB = partsB[i] ?? 0;
    if (partA === partB) continue;
    if (typeof partA === "number" && typeof partB === "number") {
      return partA < partB ? -1 : 1;
    }
    const strA = String(partA);
    const strB = String(partB);
    if (strA === strB) continue;
    return strA < strB ? -1 : 1;
  }
  return 0;
}

function toAppVersionParts(value: unknown) {
  if (typeof value !== "string") return [];
  return value
    .split(/[.-]/)
    .filter((part) => part.length > 0)
    .map((part) => {
      const num = Number(part);
      return Number.isFinite(num) ? num : part.toLowerCase();
    });
}

function normalizeAppVersion(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.replace(/^v/i, "");
}

function getTaxYearConfig(yearValue?: number | string) {
  const year = Number(yearValue);
  const key = Number.isInteger(year) && year >= 2025 && year <= 2029
    ? year : DEFAULT_TAX_YEAR_KEY;
  const projection = key > DEFAULT_TAX_YEAR_KEY;
  const yearLabel = `${key}/${String(key + 1).slice(-2)}`;
  return {
    ...EMPLOYMENT_THRESHOLDS,
    key,
    label: projection ? `${yearLabel} projection using 2026/27` : yearLabel,
    loans: LOAN_THRESHOLDS[projection ? DEFAULT_TAX_YEAR_KEY : key],
  };
}

function randomNormal(mean = 0, std = 1) {
  const u1 = Math.max(Number.EPSILON, Math.random());
  const u2 = Math.random();
  const randStdNormal =
    Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + std * randStdNormal;
}

if (typeof module !== 'undefined') {
  module.exports = {
    fmtCurrency,
    fmtPercent,
    calculateTakeHome,
    calculateUkIncomeTax,
    calculateUkNi,
    calculateStudentLoanRepayment,
    toNonNegativeNumber,
    formatPercent,
    getTaxBandConfig,
    getBandSummary,
    normalizeTaxTreatment,
    getTaxTreatmentMeta,
    normalizeTaxSettings,
    calculatePersonalAllowance,
    getAllowanceFromTaxCode,
    formatGrossNetRate,
    getGrossRate, guaranteeEnd, movesToCash, normalizeDepositLimit, DEPOSIT_MONTH_STEPS,
    parseCssNumber,
    formatDateForInput,
    formatChangelogDate,
    compareAppVersions,
    toAppVersionParts,
    normalizeAppVersion,
    getTaxYearConfig,
    randomNormal
  };
}
