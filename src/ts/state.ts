if (typeof module !== "undefined" && typeof require !== "undefined") {
  Object.assign(global, { Forecast: require("./forecast.js") });
  const utils = require("./utilities.js");
  Object.assign(global, utils); // Make them available globally like in browser
}

// --- State ---
let profiles: Profile[] = [];
let activeProfile: Profile | null = null;
let assets: Asset[] = [];
let incomes: CashFlow[] = [];
let expenses: CashFlow[] = [];
let liabilities: Liability[] = [];
let snapshots: Snapshot[] = [];
let simEvents: ScenarioEvent[] = [];
let scenarioEventsEnabled = profileDefaults.scenarioEventsEnabled;
let stressAssetIds = new Set<number>();
let goalValue = profileDefaults.goalValue;
let goalTargetDate = profileDefaults.goalTargetDate;
let inflationRate = profileDefaults.inflationRate;
let wealthChart, snapshotChart, assetBreakdownChart, futurePortfolioChart;
let lastForecastScenarios: ForecastResult | null = null;
let progressCheckSelection = null;
let snapshotComparisonState = {
  baseDate: null,
  mode: "current",
  targetDate: null,
};
let fireExpenses = profileDefaults.fireExpenses;
let fireExpensesFrequency = profileDefaults.fireExpensesFrequency;
let fireWithdrawalRate = profileDefaults.fireWithdrawalRate;
let fireProjectionYears = profileDefaults.fireProjectionYears;
let fireLastInputs = null;
let fireForecastCosts = profileDefaults.fireForecastCosts;
let fireForecastFrequency = profileDefaults.fireForecastFrequency;
let fireForecastInflation = profileDefaults.fireForecastInflation;
let fireForecastRetireDate = profileDefaults.fireForecastRetireDate;
let passiveIncomeAsOf = null;
let passiveGross = false;
let passiveMonth: number | null = null;
let passiveAssetSelection = null;
let passiveAssetPicker = null;
let mobileHeaderResizeObserver = null;
const SNAPSHOT_DISPLAY_LIMIT = 5;
let showAllSnapshots = false;

const profilePickers: Record<string, any> = {};
const TABLE_ROW_LONG_PRESS_MS = 1000;
let importFileContent = null;
let importFileToken = null;
const getImportFileToken = (file) =>
  file && file.name != null
    ? `${file.name}|${file.size}|${file.lastModified}`
    : null;

// --- DOM helpers ---
const $ = (id: string): any => document.getElementById(id);
const on = (el, ev, fn) => el.addEventListener(ev, fn);
const getLatestById = (id: string): any => {
  const nodes = document.querySelectorAll(`[id="${id}"]`);
  return nodes.length ? nodes[nodes.length - 1] : null;
};
const LS_PREFIX = "wealthtrack:";
const storageKey = (key) => `${LS_PREFIX}${key}`;
const LEGACY_LS_KEYS = {
  assets: "assets",
  liabs: "liabilities",
  snaps: "snapshots",
  events: "simEvents",
  goal: "goalValue",
  goalDate: "goalDate",
  welcome: "welcomeSeen",
  welcomeDisabled: "welcomeDisabled",
  theme: "themeDark",
  themeChoice: "themeChoice",
  mobileNavSticky: "mobileNavSticky",
  profiles: "profiles",
  activeProfile: "activeProfile",
  forecastTip: "forecastTipSeen",
  view: "activeView",
};
const LS = Object.fromEntries(
  Object.entries(LEGACY_LS_KEYS).map(([name, key]) => [name, storageKey(key)]),
);
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const load = (k, d) => JSON.parse(localStorage.getItem(k)) || d;
const getLocalStorageItem = (key) => {
  try {
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
};

const migrateStorageKeys = () => {
  if (typeof localStorage === "undefined") return;
  try {
    Object.values(LEGACY_LS_KEYS).forEach((legacyKey) => {
      const prefixedKey = storageKey(legacyKey);
      const existingPrefixed = localStorage.getItem(prefixedKey);
      if (existingPrefixed !== null) {
        localStorage.removeItem(legacyKey);
        return;
      }
      const legacyValue = localStorage.getItem(legacyKey);
      if (legacyValue !== null) {
        localStorage.setItem(prefixedKey, legacyValue);
        localStorage.removeItem(legacyKey);
      }
    });

    const legacyCollapseKeys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || key.startsWith(LS_PREFIX)) continue;
      if (key.startsWith("cardCollapsed:")) legacyCollapseKeys.push(key);
    }

    legacyCollapseKeys.forEach((legacyKey) => {
      const prefixedKey = storageKey(legacyKey);
      if (localStorage.getItem(prefixedKey) === null) {
        const legacyValue = localStorage.getItem(legacyKey);
        if (legacyValue !== null) {
          localStorage.setItem(prefixedKey, legacyValue);
        }
      }
      localStorage.removeItem(legacyKey);
    });
  } catch (_) {}
};

migrateStorageKeys();

const COLLAPSE_CARDS_BY_DEFAULT = (() => {
  try {
    return localStorage.getItem(LS.welcome) !== "1";
  } catch (_) {
    return true;
  }
})();

const getStoredFirstTimeHidden = () => {
  try {
    return localStorage.getItem(LS.welcomeDisabled) === "1";
  } catch (_) {
    return false;
  }
};

const setStoredFirstTimeHidden = (hidden) => {
  try {
    localStorage.setItem(LS.welcomeDisabled, hidden ? "1" : "0");
  } catch (_) {}
};
