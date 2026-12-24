// Generated from src/ts/state.ts. Do not edit here.
"use strict";
if (typeof module !== "undefined" && typeof require !== "undefined") {
    Object.assign(global, { Forecast: require("./forecast.js") });
    const utils = require("./utilities.js");
    Object.assign(global, utils); // Make them available globally like in browser
}
// --- State ---
let profiles = [];
let activeProfile = null;
let assets = [];
let incomes = [];
let expenses = [];
let liabilities = [];
let snapshots = [];
let simEvents = [];
let scenarioEventsEnabled = true;
let stressAssetIds = new Set();
let goalValue = 0;
let goalTargetDate = null;
let inflationRate = 2.5;
let wealthChart, snapshotChart, assetBreakdownChart, futurePortfolioChart;
let lastForecastScenarios = null;
let progressCheckSelection = null;
let snapshotComparisonState = {
    baseDate: null,
    mode: "current",
    targetDate: null,
};
let fireExpenses = 0;
let fireExpensesFrequency = "annual";
let fireWithdrawalRate = 4;
let fireProjectionYears = 30;
let fireLastInputs = null;
let fireForecastCosts = 0;
let fireForecastFrequency = "annual";
let fireForecastInflation = 2.5;
let fireForecastRetireDate = null;
let passiveIncomeAsOf = null;
let passiveAssetSelection = null;
let passiveAssetPicker = null;
let mobileHeaderResizeObserver = null;
const SNAPSHOT_DISPLAY_LIMIT = 5;
let showAllSnapshots = false;
const profilePickers = {};
const TABLE_ROW_LONG_PRESS_MS = 1000;
let importFileContent = null;
let importFileToken = null;
const getImportFileToken = (file) => file && file.name != null
    ? `${file.name}|${file.size}|${file.lastModified}`
    : null;
// --- DOM helpers ---
const $ = (id) => document.getElementById(id);
const on = (el, ev, fn) => el.addEventListener(ev, fn);
const getLatestById = (id) => {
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
    onboardPending: "onboardDataPending",
    onboardSeen: "onboardDataSeen",
    theme: "themeDark",
    themeChoice: "themeChoice",
    mobileNavSticky: "mobileNavSticky",
    profiles: "profiles",
    activeProfile: "activeProfile",
    forecastTip: "forecastTipSeen",
    view: "activeView",
};
const LS = Object.fromEntries(Object.entries(LEGACY_LS_KEYS).map(([name, key]) => [name, storageKey(key)]));
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const load = (k, d) => JSON.parse(localStorage.getItem(k)) || d;
const getLocalStorageItem = (key) => {
    try {
        return localStorage.getItem(key);
    }
    catch (_) {
        return null;
    }
};
const migrateStorageKeys = () => {
    if (typeof localStorage === "undefined")
        return;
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
            if (!key || key.startsWith(LS_PREFIX))
                continue;
            if (key.startsWith("cardCollapsed:"))
                legacyCollapseKeys.push(key);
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
    }
    catch (_) { }
};
migrateStorageKeys();
const COLLAPSE_CARDS_BY_DEFAULT = (() => {
    try {
        return localStorage.getItem(LS.welcome) !== "1";
    }
    catch (_) {
        return true;
    }
})();
const getStoredFirstTimeHidden = () => {
    try {
        return localStorage.getItem(LS.welcomeDisabled) === "1";
    }
    catch (_) {
        return false;
    }
};
const setStoredFirstTimeHidden = (hidden) => {
    try {
        localStorage.setItem(LS.welcomeDisabled, hidden ? "1" : "0");
    }
    catch (_) { }
};

// Generated from src/ts/ui/pickers.ts. Do not edit here.
"use strict";
function isFirstTimeContentHidden(profile = activeProfile) {
    if (profile &&
        Object.prototype.hasOwnProperty.call(profile, "firstTimeContentHidden")) {
        return !!profile.firstTimeContentHidden;
    }
    return getStoredFirstTimeHidden();
}
function updateFirstTimeContentVisibility(hidden) {
    const welcomeBtn = document.querySelector('nav button[data-target="welcome"]');
    if (welcomeBtn)
        welcomeBtn.classList.toggle("hidden", hidden);
    document
        .querySelectorAll("[data-first-time]")
        .forEach((el) => el.classList.toggle("hidden", hidden));
    const welcomeToggle = $("welcomeToggle");
    if (welcomeToggle && welcomeToggle.checked === hidden) {
        welcomeToggle.checked = !hidden;
    }
}
function applyFirstTimeContentHidden(hidden, { persistProfile = true } = {}) {
    const normalized = !!hidden;
    setStoredFirstTimeHidden(normalized);
    if (activeProfile) {
        activeProfile.firstTimeContentHidden = normalized;
        if (persistProfile)
            persist();
    }
    updateFirstTimeContentVisibility(normalized);
    return normalized;
}
function normalizeCardHeadings(root = document) {
    root.querySelectorAll(".card > h3, .card > h4").forEach((heading) => {
        if (heading && heading.childElementCount === 0) {
            heading.textContent = heading.textContent.trim();
        }
    });
}
const IMPORT_PROFILE_DEFAULT_HINT = "Profiles from the selected file will appear here once the password (if any) is provided.";
function setImportProfileHint(message) {
    document
        .querySelectorAll('[id="importProfileHint"]')
        .forEach((el) => (el.textContent = message));
}
function closeProfilePicker(key) {
    const picker = profilePickers[key];
    if (!picker)
        return;
    picker.menu.classList.add("hidden");
    picker.toggle.setAttribute("aria-expanded", "false");
}
function closeAllProfilePickers() {
    Object.keys(profilePickers).forEach((key) => closeProfilePicker(key));
}
function updateProfilePickerSummary(key) {
    const picker = profilePickers[key];
    if (!picker)
        return;
    const total = picker.optionIds.size;
    if (total === 0) {
        picker.summary.textContent = picker.emptySummary;
        return;
    }
    const selected = Array.from(picker.selected);
    if (selected.length === 0) {
        picker.summary.textContent = "No profiles selected";
    }
    else if (selected.length === total) {
        picker.summary.textContent = "All profiles selected";
    }
    else if (selected.length === 1) {
        picker.summary.textContent =
            picker.names.get(selected[0]) || "1 profile selected";
    }
    else {
        picker.summary.textContent = `${selected.length} of ${total} profiles`;
    }
}
function populateProfilePickerOptions(key, profilesList) {
    const picker = profilePickers[key];
    if (!picker)
        return;
    const prevSelected = new Set(picker.selected);
    const prevOptionIds = new Set(picker.optionIds);
    picker.options.innerHTML = "";
    picker.selected = new Set();
    picker.optionIds = new Set();
    picker.names = new Map();
    profilesList.forEach((profile, index) => {
        const id = String(profile?.id ?? Date.now() + index);
        picker.optionIds.add(id);
        const label = profile?.name || `Profile ${index + 1}`;
        picker.names.set(id, label);
        const isNew = !prevOptionIds.has(id);
        const shouldSelect = (prevOptionIds.size === 0 && prevSelected.size === 0) ||
            prevSelected.has(id) ||
            isNew;
        if (shouldSelect)
            picker.selected.add(id);
        const optionLabel = document.createElement("label");
        optionLabel.className =
            "flex items-center px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = id;
        checkbox.checked = shouldSelect;
        checkbox.className =
            "mr-2 h-4 w-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500";
        optionLabel.appendChild(checkbox);
        const span = document.createElement("span");
        span.textContent = label;
        optionLabel.appendChild(span);
        picker.options.appendChild(optionLabel);
    });
    picker.disabled = profilesList.length === 0;
    picker.toggle.disabled = picker.disabled;
    picker.toggle.setAttribute("aria-expanded", "false");
    picker.menu.classList.add("hidden");
    if (picker.disabled) {
        picker.summary.textContent = picker.emptySummary;
    }
    else {
        updateProfilePickerSummary(key);
    }
    if (key === "import") {
        if (profilesList.length === 0) {
            setImportProfileHint("No profiles were found in the selected file.");
        }
        else {
            setImportProfileHint("All profiles are selected by default. Deselect any you don't want to import.");
        }
    }
}
function resetProfilePicker(key, summaryMessage, { hint } = {}) {
    const picker = profilePickers[key];
    if (!picker)
        return;
    picker.options.innerHTML = "";
    picker.selected = new Set();
    picker.optionIds = new Set();
    picker.names = new Map();
    picker.disabled = true;
    picker.toggle.disabled = true;
    picker.summary.textContent = summaryMessage || picker.emptySummary;
    picker.menu.classList.add("hidden");
    picker.toggle.setAttribute("aria-expanded", "false");
    if (key === "import") {
        setImportProfileHint(hint || IMPORT_PROFILE_DEFAULT_HINT);
    }
}
function getProfilePickerSelection(key) {
    const picker = profilePickers[key];
    if (!picker)
        return [];
    return Array.from(picker.selected);
}
const getPassiveEligibleAssets = () => [...assets]
    .filter((asset) => asset && asset.includeInPassive !== false)
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, {
    sensitivity: "base",
}));
function closePassiveAssetPicker() {
    if (!passiveAssetPicker)
        return;
    passiveAssetPicker.menu.classList.add("hidden");
    passiveAssetPicker.toggle.setAttribute("aria-expanded", "false");
}
function updatePassiveAssetSummary() {
    if (!passiveAssetPicker)
        return;
    const total = Array.isArray(passiveAssetPicker.ids)
        ? passiveAssetPicker.ids.length
        : 0;
    const summary = passiveAssetPicker.summary;
    if (!summary)
        return;
    if (total === 0) {
        summary.textContent = "No passive income assets";
        return;
    }
    if (passiveAssetSelection === null) {
        summary.textContent = "All passive assets selected";
        return;
    }
    let selectedCount = 0;
    let singleName = null;
    passiveAssetSelection.forEach((id) => {
        if (passiveAssetPicker.names?.has(id)) {
            selectedCount += 1;
            if (!singleName)
                singleName = passiveAssetPicker.names.get(id);
        }
    });
    if (selectedCount === 0) {
        summary.textContent = "No assets selected";
    }
    else if (selectedCount === 1 && singleName) {
        summary.textContent = singleName;
    }
    else if (selectedCount === total) {
        summary.textContent = "All passive assets selected";
    }
    else {
        summary.textContent = `${selectedCount} of ${total} assets`;
    }
}
function syncPassiveAssetCheckboxes() {
    if (!passiveAssetPicker)
        return;
    const checkboxes = passiveAssetPicker.options?.querySelectorAll('input[type="checkbox"]');
    if (!checkboxes)
        return;
    const selectedIds = passiveAssetSelection === null
        ? new Set(passiveAssetPicker.ids || [])
        : passiveAssetSelection;
    checkboxes.forEach((input) => {
        const id = Number(input.value);
        if (!Number.isFinite(id))
            return;
        input.checked = selectedIds.has(id);
    });
}
function renderPassiveAssetPickerOptions() {
    if (!passiveAssetPicker)
        return;
    const eligible = getPassiveEligibleAssets();
    passiveAssetPicker.ids = eligible.map((asset) => asset.dateAdded);
    const validIds = new Set(passiveAssetPicker.ids);
    if (passiveAssetSelection instanceof Set) {
        const filtered = new Set();
        passiveAssetSelection.forEach((id) => {
            if (validIds.has(id))
                filtered.add(id);
        });
        if (filtered.size === validIds.size && validIds.size > 0) {
            passiveAssetSelection = null;
        }
        else {
            passiveAssetSelection = filtered;
        }
    }
    passiveAssetPicker.names = new Map();
    if (eligible.length === 0) {
        passiveAssetPicker.options.innerHTML =
            '<p class="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">Mark assets as passive income in Assets &amp; Goals.</p>';
        passiveAssetPicker.toggle.disabled = true;
        if (passiveAssetPicker.selectAll)
            passiveAssetPicker.selectAll.disabled = true;
        if (passiveAssetPicker.clear)
            passiveAssetPicker.clear.disabled = true;
        updatePassiveAssetSummary();
        closePassiveAssetPicker();
        return;
    }
    const selectedIds = passiveAssetSelection === null ? validIds : passiveAssetSelection;
    const markup = eligible
        .map((asset) => {
        const id = asset.dateAdded;
        const name = asset.name || "Unnamed asset";
        passiveAssetPicker.names.set(id, name);
        const checked = selectedIds.has(id) ? "checked" : "";
        return `<label class="flex items-center px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"><input type="checkbox" value="${id}" class="mr-2 h-4 w-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500" ${checked}/><span>${name}</span></label>`;
    })
        .join("");
    passiveAssetPicker.options.innerHTML = markup;
    passiveAssetPicker.toggle.disabled = false;
    if (passiveAssetPicker.selectAll)
        passiveAssetPicker.selectAll.disabled = false;
    if (passiveAssetPicker.clear)
        passiveAssetPicker.clear.disabled = false;
    updatePassiveAssetSummary();
}
function updatePassiveAssetSelectionMessage(totalEligible, selectedCount) {
    const message = $("passiveAssetSelectionMessage");
    if (!message)
        return;
    if (totalEligible === 0) {
        message.textContent =
            "Mark assets as providing passive income in Financial Inputs to include them here.";
        message.classList.remove("hidden");
    }
    else if (selectedCount === 0) {
        message.textContent =
            "Select at least one asset to see a passive income estimate.";
        message.classList.remove("hidden");
    }
    else {
        message.classList.add("hidden");
    }
}
function setupPassiveIncomeAssetPicker() {
    const toggle = $("passiveAssetToggle");
    const menu = $("passiveAssetMenu");
    const summary = $("passiveAssetSummary");
    const options = $("passiveAssetOptions");
    if (!toggle || !menu || !summary || !options) {
        passiveAssetPicker = null;
        return;
    }
    passiveAssetPicker = {
        toggle,
        menu,
        summary,
        options,
        selectAll: $("passiveAssetSelectAll"),
        clear: $("passiveAssetClear"),
        names: new Map(),
        ids: [],
    };
    toggle.disabled = true;
    summary.textContent = "All passive assets selected";
    on(toggle, "click", () => {
        if (toggle.disabled)
            return;
        const willOpen = menu.classList.contains("hidden");
        closePassiveAssetPicker();
        if (willOpen) {
            menu.classList.remove("hidden");
            toggle.setAttribute("aria-expanded", "true");
        }
    });
    on(options, "change", (event) => {
        const input = event.target;
        if (!input || input.type !== "checkbox")
            return;
        const id = Number(input.value);
        if (!Number.isFinite(id))
            return;
        const validIds = new Set(passiveAssetPicker.ids || []);
        if (passiveAssetSelection === null) {
            passiveAssetSelection = new Set(validIds);
        }
        if (input.checked)
            passiveAssetSelection.add(id);
        else
            passiveAssetSelection.delete(id);
        if (passiveAssetSelection.size === validIds.size) {
            passiveAssetSelection = null;
        }
        updatePassiveAssetSummary();
        persist();
        updatePassiveIncome();
    });
    if (passiveAssetPicker.selectAll)
        on(passiveAssetPicker.selectAll, "click", () => {
            if (toggle.disabled)
                return;
            passiveAssetSelection = null;
            syncPassiveAssetCheckboxes();
            updatePassiveAssetSummary();
            persist();
            updatePassiveIncome();
        });
    if (passiveAssetPicker.clear)
        on(passiveAssetPicker.clear, "click", () => {
            if (toggle.disabled)
                return;
            passiveAssetSelection = new Set();
            syncPassiveAssetCheckboxes();
            updatePassiveAssetSummary();
            persist();
            updatePassiveIncome();
        });
    document.addEventListener("click", (event) => {
        if (!passiveAssetPicker)
            return;
        if (passiveAssetPicker.menu.classList.contains("hidden"))
            return;
        if (passiveAssetPicker.menu.contains(event.target) ||
            passiveAssetPicker.toggle.contains(event.target))
            return;
        closePassiveAssetPicker();
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape")
            closePassiveAssetPicker();
    });
    renderPassiveAssetPickerOptions();
}
function setupProfilePickers() {
    const createPicker = (prefix, emptySummary) => {
        const toggle = getLatestById(`${prefix}ProfileToggle`);
        const menu = getLatestById(`${prefix}ProfileMenu`);
        const summary = getLatestById(`${prefix}ProfileSummary`);
        const options = getLatestById(`${prefix}ProfileOptions`);
        if (!toggle || !menu || !summary || !options) {
            profilePickers[prefix] = null;
            return null;
        }
        const picker = {
            toggle,
            menu,
            summary,
            options,
            selected: new Set(),
            optionIds: new Set(),
            names: new Map(),
            emptySummary,
            disabled: true,
        };
        profilePickers[prefix] = picker;
        on(toggle, "click", () => {
            if (picker.disabled)
                return;
            const willOpen = menu.classList.contains("hidden");
            closeAllProfilePickers();
            if (willOpen) {
                menu.classList.remove("hidden");
                toggle.setAttribute("aria-expanded", "true");
            }
            else {
                toggle.setAttribute("aria-expanded", "false");
            }
        });
        on(options, "change", (event) => {
            const input = event.target;
            if (!input || input.type !== "checkbox")
                return;
            const id = input.value;
            if (input.checked)
                picker.selected.add(id);
            else
                picker.selected.delete(id);
            updateProfilePickerSummary(prefix);
        });
        toggle.disabled = true;
        summary.textContent = emptySummary;
        return picker;
    };
    createPicker("export", "No profiles available");
    createPicker("import", "Select a file to choose profiles");
    document.addEventListener("click", (event) => {
        Object.entries(profilePickers).forEach(([key, picker]) => {
            if (!picker || picker.menu.classList.contains("hidden"))
                return;
            if (picker.toggle.contains(event.target) ||
                picker.menu.contains(event.target))
                return;
            closeProfilePicker(key);
        });
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape")
            closeAllProfilePickers();
    });
    resetProfilePicker("export");
    resetProfilePicker("import");
}
// Restore the device preference before the first charts are created.

// Generated from src/ts/ui/preferences.ts. Do not edit here.
"use strict";
const fontKey = storageKey("font");
const fontSelect = $("fontSelect");
if (fontSelect) {
    fontSelect.value = getLocalStorageItem(fontKey) || "Open Sans";
    if (!fontSelect.value)
        fontSelect.value = "Open Sans";
    document.documentElement.dataset.font = fontSelect.value;
}
const sanitizeThemeChoice = (val) => val === "inverted" || val === "glass" ? val : "default";
const sanitizeMobileNavSticky = (value, fallback = true) => value == null ? fallback : !!value;
const readStoredMobileNavSticky = () => getLocalStorageItem(LS.mobileNavSticky) !== "0";
let currentThemeChoice = sanitizeThemeChoice(getLocalStorageItem(LS.themeChoice) || "default");
let isDarkMode = getLocalStorageItem(LS.theme) === "1";
let isMobileNavSticky = sanitizeMobileNavSticky(readStoredMobileNavSticky(), true);
const updateCurrencySymbols = () => {
    document.querySelectorAll("[data-currency-symbol]").forEach((el) => {
        el.textContent = GBP_CURRENCY.symbol;
    });
    document.querySelectorAll("template").forEach((tpl) => {
        const fragment = tpl.content;
        if (!fragment)
            return;
        fragment.querySelectorAll("[data-currency-symbol]").forEach((el) => {
            el.textContent = GBP_CURRENCY.symbol;
        });
    });
};
const currencyTick = (v) => fmtCurrency(v);
function applyMobileNavSticky(enabled, { persistChoice = true } = {}) {
    const normalized = !!enabled;
    isMobileNavSticky = normalized;
    const body = document.body;
    if (body)
        body.classList.toggle("mobile-header-static", !normalized);
    const toggle = document.getElementById("mobileNavStickyToggle");
    if (toggle && toggle.checked !== normalized)
        toggle.checked = normalized;
    if (activeProfile)
        activeProfile.mobileNavSticky = normalized;
    if (persistChoice) {
        try {
            localStorage.setItem(LS.mobileNavSticky, normalized ? "1" : "0");
        }
        catch (_) { }
        if (activeProfile)
            persist();
    }
    updateMobileHeaderOffset();
    return normalized;
}
const SCENARIO_KEYS = ["low", "base", "high"];
const SCENARIO_LABELS = {
    low: "Low Growth",
    base: "Expected Growth",
    high: "High Growth",
};

// Generated from src/ts/calculations/tax.ts. Do not edit here.
"use strict";
function scenarioReturn(input, fallback) {
    const value = Number.parseFloat(input);
    return Number.isFinite(value) ? value : fallback;
}
function getAnnualAssetFeeRate(asset) {
    if (!asset || typeof asset !== "object")
        return 0;
    return toNonNegativeNumber(asset.annualFeeRate, 0);
}
function getAnnualAssetFeeCap(asset) {
    if (!asset || typeof asset !== "object")
        return 0;
    return toNonNegativeNumber(asset.annualFeeCap, 0);
}
let taxSettings = normalizeTaxSettings();
let taxComputationCache = null;
function invalidateTaxCache() {
    taxComputationCache = null;
}
function computeAssetTaxDetails() {
    const now = Date.now();
    if (taxComputationCache && now < taxComputationCache.nextStart)
        return taxComputationCache;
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
    const current = openingTax(assets, now, band, remaining);
    const projected = new Map(current.detailMap);
    const future = new Map();
    for (const asset of assets) {
        if (!asset)
            continue;
        const start = getStartDate(asset);
        if (start <= now)
            continue;
        if (!future.has(start))
            future.set(start, []);
        future.get(start).push(asset);
    }
    const starts = [...future.keys()].sort((a, b) => a - b);
    for (const start of starts) {
        const group = openingTax(future.get(start), start, band, remaining);
        for (const [id, detail] of group.detailMap)
            projected.set(id, detail);
    }
    taxComputationCache = { ...current, projected, band, allowances, nextStart: starts[0] ?? Infinity };
    return taxComputationCache;
}
function openingTax(holdings, asOf, band, remaining) {
    const scenarioTotals = SCENARIO_KEYS.reduce((acc, key) => {
        acc[key] = { income: 0, rental: 0, dividend: 0, capital: 0 };
        return acc;
    }, {});
    const currentValues = new Map();
    holdings.forEach((asset) => {
        if (!asset)
            return;
        const id = asset.dateAdded;
        const baseValue = calculateCurrentValue(asset, asOf);
        currentValues.set(id, baseValue);
        const meta = getTaxTreatmentMeta(asset.taxTreatment);
        if (!meta?.totalsKey || !(baseValue > 0))
            return;
        SCENARIO_KEYS.forEach((scenario) => {
            const grossRate = getGrossRate(asset, scenario);
            if (!(grossRate > 0))
                return;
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
        if (!asset)
            return;
        const id = asset.dateAdded;
        const baseValue = currentValues.get(id) || 0;
        const meta = getTaxTreatmentMeta(asset.taxTreatment);
        const detail = {};
        SCENARIO_KEYS.forEach((scenario) => {
            const grossRate = getGrossRate(asset, scenario);
            const grossAmount = baseValue * (grossRate / 100);
            const annualFeeRate = getAnnualAssetFeeRate(asset);
            const annualFeeCap = getAnnualAssetFeeCap(asset);
            const annualFeeAmountUncapped = baseValue * (annualFeeRate / 100);
            const annualFeeAmount = annualFeeCap > 0
                ? Math.min(annualFeeAmountUncapped, annualFeeCap)
                : annualFeeAmountUncapped;
            const annualFeeEffectiveRate = baseValue > 0 ? (annualFeeAmount / baseValue) * 100 : annualFeeRate;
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
                if (grossAmount > 0)
                    effectiveTaxRate = taxDue / grossAmount;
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
            const taxRateKey = type === "income" || type === "rental"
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
    if (!meta)
        return "";
    return `<span class="inline-flex items-center gap-2 whitespace-nowrap">${meta.label}</span>`;
}
function clearTaxCalculatorResult() {
    const el = $("taxCalculatorResult");
    if (el)
        el.innerHTML = "";
}
function updateTaxSettingsUI() {
    const bandSelect = $("taxBandSelect");
    if (bandSelect && bandSelect.value !== taxSettings.band)
        bandSelect.value = taxSettings.band;
    const formatInput = (val) => {
        const num = Number.parseFloat(val);
        if (!Number.isFinite(num))
            return "";
        return Number(num.toFixed(2)).toString();
    };
    const incomeInput = $("taxIncomeAllowance");
    if (incomeInput)
        incomeInput.value = formatInput(taxSettings.incomeAllowance);
    const dividendInput = $("taxDividendAllowance");
    if (dividendInput)
        dividendInput.value = formatInput(taxSettings.dividendAllowance);
    const capitalInput = $("taxCapitalAllowance");
    if (capitalInput)
        capitalInput.value = formatInput(taxSettings.capitalAllowance);
    const summary = $("taxBandSummary");
    if (summary)
        summary.textContent = getBandSummary(taxSettings.band);
    const allowanceSummary = $("taxAllowanceSummary");
    if (allowanceSummary)
        allowanceSummary.textContent = `Savings: ${fmtCurrency(taxSettings.incomeAllowance)}, Dividends: ${fmtCurrency(taxSettings.dividendAllowance)}, Capital gains: ${fmtCurrency(taxSettings.capitalAllowance)}`;
    updateTaxCalculatorInputs();
}
function applyTaxSettingsChanges({ refreshUI = false, clearCalculator = false, } = {}) {
    taxSettings = normalizeTaxSettings(taxSettings);
    if (activeProfile) {
        activeProfile.taxSettings = taxSettings;
        persist();
    }
    invalidateTaxCache();
    if (refreshUI)
        updateTaxSettingsUI();
    renderAssets();
    refreshFireProjection();
    if (clearCalculator)
        clearTaxCalculatorResult();
}

// Generated from src/ts/services/import.ts. Do not edit here.
"use strict";
const fmtDate = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
}).format;
const ensureArray = (value) => (Array.isArray(value) ? value : []);
const sanitizePassiveSelection = (raw) => {
    if (raw == null)
        return null;
    const source = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.ids)
            ? raw.ids
            : null;
    if (!Array.isArray(source))
        return null;
    const seen = new Set();
    const normalized = [];
    source.forEach((entry) => {
        const id = Number(entry);
        if (Number.isFinite(id) && !seen.has(id)) {
            seen.add(id);
            normalized.push(id);
        }
    });
    return normalized;
};
function loadPassiveAssetSelection(profile) {
    if (!profile) {
        passiveAssetSelection = null;
        return;
    }
    const rawSelection = profile.passiveIncomeAssetSelection ?? profile.passiveIncomeSelection;
    const normalized = sanitizePassiveSelection(rawSelection);
    if (normalized === null) {
        passiveAssetSelection = null;
        profile.passiveIncomeAssetSelection = null;
        return;
    }
    profile.passiveIncomeAssetSelection = normalized;
    passiveAssetSelection = new Set(normalized);
}
function normalizeImportedProfile(profile, index = 0) {
    const baseId = profile?.id != null && profile.id !== "" ? profile.id : Date.now() + index;
    return {
        id: baseId,
        name: profile?.name || `Profile ${index + 1}`,
        assets: ensureArray(profile?.assets).map((asset) => {
            if (!asset || typeof asset !== "object")
                return asset;
            return {
                ...asset,
                depositDay: DEFAULT_DEPOSIT_DAY,
            };
        }),
        incomes: ensureArray(profile?.incomes),
        expenses: ensureArray(profile?.expenses),
        liabilities: ensureArray(profile?.liabilities),
        snapshots: ensureArray(profile?.snapshots),
        simEvents: ensureArray(profile?.simEvents),
        goalValue: profile?.goalValue || 0,
        goalTargetDate: profile?.goalTargetDate || null,
        inflationRate: profile?.inflationRate != null ? profile.inflationRate : 2.5,
        fireExpenses: profile?.fireExpenses != null ? profile.fireExpenses : 0,
        fireExpensesFrequency: profile?.fireExpensesFrequency === "monthly" ? "monthly" : "annual",
        fireWithdrawalRate: profile?.fireWithdrawalRate > 0 ? profile.fireWithdrawalRate : 4,
        fireProjectionYears: profile?.fireProjectionYears > 0 ? profile.fireProjectionYears : 30,
        fireForecastCosts: profile?.fireForecastCosts != null ? profile.fireForecastCosts : 0,
        fireForecastFrequency: profile?.fireForecastFrequency === "monthly" ? "monthly" : "annual",
        fireForecastInflation: profile?.fireForecastInflation >= 0 ? profile.fireForecastInflation : 2.5,
        fireForecastRetireDate: profile?.fireForecastRetireDate != null &&
            isFinite(profile.fireForecastRetireDate)
            ? profile.fireForecastRetireDate
            : null,
        taxSettings: normalizeTaxSettings(profile?.taxSettings),
        themeChoice: sanitizeThemeChoice(profile?.themeChoice),
        darkMode: !!profile?.darkMode,
        passiveIncomeAssetSelection: sanitizePassiveSelection(profile?.passiveIncomeAssetSelection ?? profile?.passiveIncomeSelection),
        firstTimeContentHidden: profile &&
            Object.prototype.hasOwnProperty.call(profile, "firstTimeContentHidden")
            ? !!profile.firstTimeContentHidden
            : getStoredFirstTimeHidden(),
        mobileNavSticky: sanitizeMobileNavSticky(profile?.mobileNavSticky, readStoredMobileNavSticky()),
        scenarioEventsEnabled: profile?.scenarioEventsEnabled != null
            ? !!profile.scenarioEventsEnabled
            : true,
    };
}
function prepareImportedProfiles(data) {
    if (Array.isArray(data?.profiles) && data.profiles.length > 0) {
        const normalized = data.profiles.map((profile, index) => normalizeImportedProfile(profile, index));
        const activeCandidate = data?.activeProfileId;
        const active = normalized.find((p) => p.id == activeCandidate)?.id ||
            normalized[0]?.id ||
            null;
        return { profiles: normalized, activeProfileId: active };
    }
    const fallbackProfile = normalizeImportedProfile({
        id: data?.id ?? Date.now(),
        name: data?.name || data?.profileName || "Imported",
        assets: data?.assets,
        incomes: data?.incomes,
        expenses: data?.expenses,
        liabilities: data?.liabilities,
        snapshots: data?.snapshots,
        simEvents: data?.simEvents,
        goalValue: data?.goalValue,
        goalTargetDate: data?.goalTargetDate,
        inflationRate: data?.inflationRate,
        fireExpenses: data?.fireExpenses,
        fireExpensesFrequency: data?.fireExpensesFrequency,
        fireWithdrawalRate: data?.fireWithdrawalRate,
        fireProjectionYears: data?.fireProjectionYears,
        fireForecastCosts: data?.fireForecastCosts,
        fireForecastFrequency: data?.fireForecastFrequency,
        fireForecastInflation: data?.fireForecastInflation,
        fireForecastRetireDate: data?.fireForecastRetireDate,
    }, 0);
    return { profiles: [fallbackProfile], activeProfileId: fallbackProfile.id };
}
function parseImportPayload(rawContent, password) {
    let json = rawContent;
    if (password) {
        const bytes = CryptoJS.AES.decrypt(json, password);
        json = bytes.toString(CryptoJS.enc.Utf8);
        if (!json)
            throw new Error("Decryption failed");
    }
    const data = JSON.parse(json);
    return prepareImportedProfiles(data);
}
function attemptImportPreview() {
    if (!importFileContent) {
        resetProfilePicker("import");
        return;
    }
    const passwordInput = getLatestById("importPassword");
    const password = passwordInput ? passwordInput.value : "";
    try {
        const parsed = parseImportPayload(importFileContent, password);
        populateProfilePickerOptions("import", parsed.profiles);
    }
    catch (_) {
        if (password) {
            resetProfilePicker("import", "Enter the correct password to preview profiles", {
                hint: "Unable to decrypt with the current password. Adjust the password to preview profiles.",
            });
        }
        else {
            resetProfilePicker("import", "Select a file to choose profiles", {
                hint: "Provide the file password if it was encrypted to preview its profiles.",
            });
        }
    }
}
function saveCurrentProfile() {
    if (!activeProfile)
        return;
    activeProfile.assets = assets;
    activeProfile.incomes = incomes;
    activeProfile.expenses = expenses;
    activeProfile.liabilities = liabilities;
    activeProfile.snapshots = snapshots;
    activeProfile.simEvents = simEvents;
    activeProfile.scenarioEventsEnabled = scenarioEventsEnabled;
    activeProfile.goalValue = goalValue;
    activeProfile.goalTargetDate = goalTargetDate;
    activeProfile.inflationRate = inflationRate;
    activeProfile.fireExpenses = fireExpenses;
    activeProfile.fireExpensesFrequency = fireExpensesFrequency;
    activeProfile.fireWithdrawalRate = fireWithdrawalRate;
    activeProfile.fireProjectionYears = fireProjectionYears;
    activeProfile.fireForecastCosts = fireForecastCosts;
    activeProfile.fireForecastFrequency = fireForecastFrequency;
    activeProfile.fireForecastInflation = fireForecastInflation;
    activeProfile.fireForecastRetireDate = fireForecastRetireDate;
    activeProfile.taxSettings = normalizeTaxSettings(taxSettings);
    activeProfile.themeChoice = currentThemeChoice;
    activeProfile.darkMode = isDarkMode;
    activeProfile.mobileNavSticky = isMobileNavSticky;
    if (passiveAssetSelection === null) {
        activeProfile.passiveIncomeAssetSelection = null;
    }
    else {
        activeProfile.passiveIncomeAssetSelection = Array.from(passiveAssetSelection);
    }
}
function persist() {
    saveCurrentProfile();
    save(LS.profiles, profiles);
    if (activeProfile)
        localStorage.setItem(LS.activeProfile, String(activeProfile.id));
}
function updateGoalButton() {
    const btn = $("goalBtn");
    if (btn)
        btn.textContent = goalValue > 0 && goalTargetDate ? "Update" : "Set";
}

// Generated from src/ts/calculations/schedules.ts. Do not edit here.
"use strict";
const monthlyFrom = (freq, amount) => ({
    none: 0,
    monthly: amount,
    quarterly: amount / 3,
    yearly: amount / 12,
})[freq] || 0;
const DEFAULT_DEPOSIT_DAY = 31;
const clampDepositDay = (value, fallback = DEFAULT_DEPOSIT_DAY) => {
    const raw = Number.parseInt(value, 10);
    if (!Number.isFinite(raw))
        return fallback;
    if (raw < 1)
        return 1;
    if (raw > 31)
        return 31;
    return raw;
};
const daysInMonth = (year, monthIndex) => {
    const m = monthIndex + 1;
    if (m === 2)
        return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
    return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
};
const buildDepositDate = (year, monthIndex, depositDay) => {
    const day = clampDepositDay(depositDay);
    const limit = daysInMonth(year, monthIndex);
    const clampedDay = Math.min(day, limit);
    const date = new Date(year, monthIndex, clampedDay);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
};
const addMonthsForDeposit = (timestamp, monthsToAdd, depositDay) => {
    const date = new Date(timestamp);
    date.setHours(0, 0, 0, 0);
    const targetMonth = date.getMonth() + monthsToAdd;
    const year = date.getFullYear() + Math.floor(targetMonth / 12);
    const monthIndex = ((targetMonth % 12) + 12) % 12;
    return buildDepositDate(year, monthIndex, depositDay);
};
const DEPOSIT_MONTH_STEPS = { monthly: 1, quarterly: 3, yearly: 12 };
const completedDepositPeriods = (start, monthsPerPeriod, referenceTime) => {
    // Anchor quarterly and yearly payments to the start month. Reopening
    // the app in a different month must not reset the schedule.
    const first = new Date(start);
    const ref = new Date(referenceTime);
    const offset = (ref.getFullYear() - first.getFullYear()) * 12
        + ref.getMonth() - first.getMonth();
    return Math.max(0, Math.floor(offset / monthsPerPeriod));
};
const normalizeDepositLimit = value => {
    const count = Number(value);
    return Number.isSafeInteger(count) && count > 0 ? count : null;
};
const remainingDeposits = (asset, now = Date.now()) => {
    const limit = normalizeDepositLimit(asset.depositLimit);
    const step = DEPOSIT_MONTH_STEPS[asset.frequency];
    if (!limit || !step)
        return Infinity;
    return Math.max(0, limit - completedDepositPeriods(getStartDate(asset), step, now));
};
// Use the same month-end date and strict cutoff as the deposit iterator.
const finalCashDepositDate = asset => {
    const limit = normalizeDepositLimit(asset.depositLimit);
    const step = DEPOSIT_MONTH_STEPS[asset.frequency];
    if (!limit || !step || !(asset.originalDeposit > 0) || asset.cashAtMaturity === false) {
        return Infinity;
    }
    const date = addMonthsForDeposit(getStartDate(asset), limit * step - 1, DEFAULT_DEPOSIT_DAY);
    return Number.isFinite(date) ? date : Infinity;
};
const firstDepositOnOrAfter = (start, monthsPerPeriod, depositDay, referenceTime = start) => {
    if (!(monthsPerPeriod > 0))
        return null;
    const period = completedDepositPeriods(start, monthsPerPeriod, referenceTime) + 1;
    const nextDeposit = addMonthsForDeposit(start, period * monthsPerPeriod - 1, depositDay);
    // Chart points are month openings, so this month's closing payment is
    // still due even when the projection is run on the final calendar day.
    return nextDeposit;
};
const createDepositIterator = (asset, referenceTime = Date.now()) => {
    if (!asset)
        return null;
    const monthsPerPeriod = DEPOSIT_MONTH_STEPS[asset.frequency] || 0;
    if (!(monthsPerPeriod > 0))
        return null;
    const amountRaw = Number.parseFloat(asset.originalDeposit);
    if (!(amountRaw > 0))
        return null;
    const depositDay = DEFAULT_DEPOSIT_DAY;
    const start = getStartDate(asset);
    let remaining = remainingDeposits(asset, referenceTime);
    if (!remaining)
        return null;
    let nextDeposit = firstDepositOnOrAfter(start, monthsPerPeriod, depositDay, referenceTime);
    if (!Number.isFinite(nextDeposit))
        return null;
    const consumeBefore = (limit) => {
        if (!Number.isFinite(limit) || nextDeposit == null)
            return 0;
        let total = 0;
        let iterations = 0;
        const safetyLimit = 1000;
        while (nextDeposit != null &&
            nextDeposit < limit &&
            iterations < safetyLimit) {
            total += amountRaw;
            remaining -= 1;
            if (remaining === 0) {
                nextDeposit = null;
                break;
            }
            const candidate = addMonthsForDeposit(nextDeposit, monthsPerPeriod, depositDay);
            if (!Number.isFinite(candidate) || candidate <= nextDeposit) {
                nextDeposit = null;
                break;
            }
            nextDeposit = candidate;
            iterations += 1;
        }
        return total;
    };
    return {
        consumeBefore,
        peekNext: () => nextDeposit,
    };
};
const startOfToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
};
const toTimestamp = (value) => {
    if (typeof value === "number" && Number.isFinite(value))
        return value;
    if (!value)
        return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value))
        return parseDateInput(value);
    const parsed = new Date(value);
    const time = parsed.getTime();
    return Number.isFinite(time) ? time : null;
};
const parseDateInput = (value, fallback) => {
    const defaultTime = Number.isFinite(fallback) ? fallback : startOfToday();
    if (!value)
        return defaultTime;
    // Treat ISO "YYYY-MM-DD" values as local dates instead of UTC to avoid the
    // browser shifting Sunday selections (and other days) to the previous day in
    // negative timezones.
    const isoMatch = /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (isoMatch) {
        const [year, month, day] = value
            .split("-")
            .map((part) => parseInt(part, 10));
        if (Number.isInteger(year) &&
            Number.isInteger(month) &&
            Number.isInteger(day)) {
            const localDate = new Date(year, month - 1, day);
            if (Number.isFinite(localDate.getTime())) {
                localDate.setHours(0, 0, 0, 0);
                return localDate.getTime();
            }
        }
    }
    const parsed = new Date(value);
    const time = parsed.getTime();
    if (!Number.isFinite(time))
        return defaultTime;
    parsed.setHours(0, 0, 0, 0);
    return parsed.getTime();
};
const toDateInputValue = (timestamp) => {
    const time = toTimestamp(timestamp);
    if (time == null)
        return "";
    const date = new Date(time);
    if (!Number.isFinite(date.getTime()))
        return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};
function calendarTime(value) {
    const time = toTimestamp(value);
    if (time == null || time % 86400000 !== 0)
        return time;
    // Older date inputs were saved as midnight UTC, even during British summer time.
    return parseDateInput(new Date(time).toISOString().slice(0, 10));
}
const getStartDate = (item) => {
    if (!item)
        return startOfToday();
    const start = toTimestamp(item.startDate);
    if (start != null)
        return start;
    const added = toTimestamp(item.dateAdded);
    if (added != null)
        return added;
    return startOfToday();
};
// Seed a simple demo profile (creates/uses a profile named "Demo")

// Generated from src/ts/services/demo.ts. Do not edit here.
"use strict";
function loadDemoData() {
    const seedIntoActive = () => {
        const now = Date.now();
        // Assets
        assets = [
            {
                name: "Cash",
                value: 3000,
                originalDeposit: 0,
                frequency: "none",
                dateAdded: now - 1000 * 60 * 60 * 24 * 60,
                startDate: now - 1000 * 60 * 60 * 24 * 60,
                return: 0,
                lowGrowth: 0,
                highGrowth: 0,
                monthlyDeposit: monthlyFrom("none", 0),
                includeInPassive: true,
                taxTreatment: "income",
                depositDay: DEFAULT_DEPOSIT_DAY,
            },
            {
                name: "Index Fund",
                value: 20000,
                originalDeposit: 500,
                frequency: "monthly",
                dateAdded: now - 1000 * 60 * 60 * 24 * 45,
                startDate: now - 1000 * 60 * 60 * 24 * 45,
                return: 5,
                lowGrowth: 2,
                highGrowth: 8,
                monthlyDeposit: monthlyFrom("monthly", 500),
                includeInPassive: true,
                taxTreatment: "capital-gains",
                depositDay: DEFAULT_DEPOSIT_DAY,
            },
            {
                name: "Bond Fund",
                value: 10000,
                originalDeposit: 200,
                frequency: "monthly",
                dateAdded: now - 1000 * 60 * 60 * 24 * 30,
                startDate: now - 1000 * 60 * 60 * 24 * 30,
                return: 3,
                lowGrowth: 1,
                highGrowth: 5,
                monthlyDeposit: monthlyFrom("monthly", 200),
                includeInPassive: true,
                taxTreatment: "income",
                depositDay: DEFAULT_DEPOSIT_DAY,
            },
        ];
        incomes = [
            {
                name: "Monthly Salary",
                amount: 4000,
                frequency: "monthly",
                dateAdded: now - 1000 * 60 * 60 * 24 * 50,
                startDate: now - 1000 * 60 * 60 * 24 * 50,
                monthlyAmount: monthlyFrom("monthly", 4000),
            },
        ];
        expenses = [];
        passiveAssetSelection = null;
        if (activeProfile)
            activeProfile.passiveIncomeAssetSelection = null;
        // Optional liability example
        liabilities = [
            {
                name: "Student Loan",
                value: 5000,
                interest: 3,
                originalPayment: 120,
                frequency: "monthly",
                dateAdded: now - 1000 * 60 * 60 * 24 * 20,
                startDate: now - 1000 * 60 * 60 * 24 * 20,
                monthlyPayment: monthlyFrom("monthly", 120),
            },
        ];
        // A couple of what-if events
        const nextYear = new Date(new Date().getFullYear() + 1, 0, 15).getTime();
        const twoYears = new Date(new Date().getFullYear() + 2, 5, 1).getTime();
        simEvents = [
            { name: "Bonus", amount: 2000, isPercent: false, date: nextYear },
            {
                name: "Car Purchase",
                amount: -10000,
                isPercent: false,
                date: twoYears,
            },
        ];
        scenarioEventsEnabled = true;
        // Goal in ~10 years; calibrate so only High hits the goal
        const targetYr = new Date().getFullYear() + 10;
        goalTargetDate = new Date(targetYr, 11, 31).getTime();
        // Build scenarios and pick a goal between Base and High (above Base, below High)
        const scenarios = buildForecastScenarios();
        const lastIdx = scenarios.base.length - 1;
        const baseEnd = scenarios.base[lastIdx];
        const highEnd = scenarios.high[lastIdx];
        // Choose a goal 10% above Base but 5% below High (fallback to midpoint)
        let proposed = Math.min(highEnd * 0.95, Math.max(baseEnd * 1.1, (baseEnd + highEnd) / 2));
        if (!(proposed > baseEnd && proposed < highEnd))
            proposed = (baseEnd + highEnd) * 0.6;
        // Round to nearest 1,000 for a clean number
        goalValue = Math.max(1000, Math.round(proposed / 1000) * 1000);
        fireExpenses = 30000;
        fireExpensesFrequency = "annual";
        fireWithdrawalRate = 4;
        fireLastInputs = {
            annualExpenses: fireExpenses,
            withdrawalRate: fireWithdrawalRate,
        };
        fireForecastCosts = fireExpenses;
        fireForecastFrequency = "annual";
        fireForecastInflation = inflationRate;
        fireForecastRetireDate = goalTargetDate;
        taxSettings = normalizeTaxSettings({ band: "basic" });
        activeProfile.taxSettings = taxSettings;
        invalidateTaxCache();
        updateFireFormInputs();
        updateFireForecastInputs();
        // Push to UI and storage
        $("goalValue").value = goalValue || "";
        $("goalYear").value = targetYr;
        renderAssets();
        renderIncomes();
        renderExpenses();
        renderLiabilities();
        renderEvents();
        updateTaxSettingsUI();
        updateGoalButton();
        updateWealthChart();
        updateEmptyStates();
        refreshFireProjection();
        persist();
        showAlert("Demo data loaded into the Demo profile. Only High growth meets the goal by your target year.", () => {
            navigateTo("forecasts");
        });
    };
    const demo = (profiles || []).find((p) => (p.name || "").toLowerCase() === "demo");
    if (demo) {
        showConfirm('Replace data in the "Demo" profile?', () => {
            switchProfile(demo.id);
            seedIntoActive();
        });
    }
    else {
        // Create a fresh Demo profile and seed it
        addProfile("Demo");
        // addProfile switches to the new profile
        seedIntoActive();
    }
}

// Generated from src/ts/services/storage.ts. Do not edit here.
"use strict";
/* c8 ignore start */
function normalizeData() {
    assets.forEach((a) => {
        if (!a || typeof a !== "object")
            return;
        const added = toTimestamp(a.dateAdded) ?? Date.now();
        a.dateAdded = added;
        const existingExplicit = calendarTime(a.explicitStartDate);
        const start = calendarTime(a.startDate);
        const inferredExplicit = existingExplicit != null
            ? existingExplicit
            : start != null && start !== added
                ? start
                : null;
        a.explicitStartDate = inferredExplicit;
        a.startDate = start ?? added;
        if (a.originalDeposit == null)
            a.originalDeposit = 0;
        if (!a.frequency)
            a.frequency = "none";
        if (a.monthlyDeposit == null)
            a.monthlyDeposit = monthlyFrom(a.frequency, a.originalDeposit);
        a.depositDay = DEFAULT_DEPOSIT_DAY;
        a.depositLimit = normalizeDepositLimit(a.depositLimit);
        const ret = parseFloat(String(a.return)) || 0;
        if (a.lowGrowth == null)
            a.lowGrowth = ret;
        if (a.highGrowth == null)
            a.highGrowth = ret;
        a.annualFeeRate = toNonNegativeNumber(a.annualFeeRate, 0);
        a.annualFeeCap = toNonNegativeNumber(a.annualFeeCap, 0);
        if (a.includeInPassive === undefined)
            a.includeInPassive = true;
        if (a.excludeNetCashflow === undefined)
            a.excludeNetCashflow = false;
        a.taxTreatment = normalizeTaxTreatment(a.taxTreatment);
    });
    incomes.forEach((inc) => {
        if (!inc || typeof inc !== "object")
            return;
        const added = toTimestamp(inc.dateAdded) ?? Date.now();
        inc.dateAdded = added;
        const existingExplicit = calendarTime(inc.explicitStartDate);
        const start = calendarTime(inc.startDate);
        const inferredExplicit = existingExplicit != null
            ? existingExplicit
            : start != null && start !== added
                ? start
                : null;
        inc.explicitStartDate = inferredExplicit;
        inc.startDate = start ?? added;
        if (!inc.frequency)
            inc.frequency = "monthly";
        if (inc.amount == null)
            inc.amount = 0;
        if (inc.monthlyAmount == null)
            inc.monthlyAmount = monthlyFrom(inc.frequency, inc.amount);
    });
    expenses.forEach((exp) => {
        if (!exp || typeof exp !== "object")
            return;
        const added = toTimestamp(exp.dateAdded) ?? Date.now();
        exp.dateAdded = added;
        const existingExplicit = calendarTime(exp.explicitStartDate);
        const start = calendarTime(exp.startDate);
        const inferredExplicit = existingExplicit != null
            ? existingExplicit
            : start != null && start !== added
                ? start
                : null;
        exp.explicitStartDate = inferredExplicit;
        exp.startDate = start ?? added;
        if (!exp.frequency)
            exp.frequency = "monthly";
        if (exp.amount == null)
            exp.amount = 0;
        if (exp.monthlyAmount == null)
            exp.monthlyAmount = monthlyFrom(exp.frequency, exp.amount);
    });
    liabilities.forEach((l) => {
        if (!l || typeof l !== "object")
            return;
        const added = toTimestamp(l.dateAdded) ?? Date.now();
        l.dateAdded = added;
        const existingExplicit = calendarTime(l.explicitStartDate);
        const start = calendarTime(l.startDate);
        const inferredExplicit = existingExplicit != null
            ? existingExplicit
            : start != null && start !== added
                ? start
                : null;
        l.explicitStartDate = inferredExplicit;
        l.startDate = start ?? added;
        if (l.originalPayment == null)
            l.originalPayment = 0;
        if (!l.frequency)
            l.frequency = "none";
        if (l.monthlyPayment == null)
            l.monthlyPayment = monthlyFrom(l.frequency, l.originalPayment);
        if (l.value == null)
            l.value = 0;
        if (l.interest == null)
            l.interest = 0;
    });
    simEvents.forEach((ev) => {
        if (!ev)
            return;
        if (ev.assetId != null)
            ev.assetId = Number(ev.assetId);
        ev.isPercent = !!ev.isPercent;
        ev.date = calendarTime(ev.date) ?? ev.date;
    });
    simEvents.sort((a, b) => a.date - b.date);
    invalidateTaxCache();
}
function initProfiles() {
    profiles = load(LS.profiles, null);
    let id = localStorage.getItem(LS.activeProfile);
    const storedNavSticky = readStoredMobileNavSticky();
    try {
        localStorage.removeItem(storageKey("currency"));
        localStorage.removeItem("currency");
    }
    catch (_) { }
    if (!profiles) {
        const def = {
            id: Date.now(),
            name: "Default",
            assets: load(LS.assets, []),
            liabilities: load(LS.liabs, []),
            incomes: [],
            expenses: [],
            snapshots: load(LS.snaps, []),
            simEvents: load(LS.events, []),
            goalValue: +localStorage.getItem(LS.goal) || 0,
            goalTargetDate: +localStorage.getItem(LS.goalDate) || null,
            fireExpenses: 0,
            fireExpensesFrequency: "annual",
            fireWithdrawalRate: 4,
            fireProjectionYears: 30,
            fireForecastCosts: 0,
            fireForecastFrequency: "annual",
            fireForecastInflation: 2.5,
            fireForecastRetireDate: null,
            taxSettings: normalizeTaxSettings(),
            themeChoice: sanitizeThemeChoice(localStorage.getItem(LS.themeChoice) || "default"),
            darkMode: localStorage.getItem(LS.theme) === "1",
            passiveIncomeAssetSelection: null,
            firstTimeContentHidden: getStoredFirstTimeHidden(),
            mobileNavSticky: storedNavSticky,
            scenarioEventsEnabled: true,
        };
        profiles = [def];
        id = def.id;
        save(LS.profiles, profiles);
    }
    if (profiles) {
        const fallbackThemeChoice = currentThemeChoice;
        const fallbackDarkMode = isDarkMode;
        let profilesUpdated = false;
        profiles.forEach((p) => {
            p.taxSettings = normalizeTaxSettings(p.taxSettings);
            if (p.fireExpenses == null)
                p.fireExpenses = 0;
            p.fireExpensesFrequency =
                p.fireExpensesFrequency === "monthly" ? "monthly" : "annual";
            if (!(p.fireWithdrawalRate > 0))
                p.fireWithdrawalRate = 4;
            if (!(p.fireProjectionYears > 0))
                p.fireProjectionYears = 30;
            if (p.fireForecastCosts == null)
                p.fireForecastCosts = 0;
            p.fireForecastFrequency =
                p.fireForecastFrequency === "monthly" ? "monthly" : "annual";
            if (!(p.fireForecastInflation >= 0))
                p.fireForecastInflation = 2.5;
            if (p.fireForecastRetireDate != null &&
                !isFinite(p.fireForecastRetireDate))
                p.fireForecastRetireDate = null;
            if (Object.prototype.hasOwnProperty.call(p, "currencyCode")) {
                delete p.currencyCode;
                profilesUpdated = true;
            }
            if (Object.prototype.hasOwnProperty.call(p, "currency")) {
                delete p.currency;
                profilesUpdated = true;
            }
            if (p.themeChoice != null && p.themeChoice !== "") {
                const sanitizedTheme = sanitizeThemeChoice(p.themeChoice);
                if (sanitizedTheme !== p.themeChoice) {
                    p.themeChoice = sanitizedTheme;
                    profilesUpdated = true;
                }
            }
            else if (fallbackThemeChoice != null &&
                p.themeChoice !== fallbackThemeChoice) {
                p.themeChoice = fallbackThemeChoice;
                profilesUpdated = true;
            }
            if (p.darkMode != null) {
                const normalizedDark = !!p.darkMode;
                if (normalizedDark !== p.darkMode) {
                    p.darkMode = normalizedDark;
                    profilesUpdated = true;
                }
            }
            else if (p.darkMode !== fallbackDarkMode) {
                p.darkMode = fallbackDarkMode;
                profilesUpdated = true;
            }
            if (Object.prototype.hasOwnProperty.call(p, "firstTimeContentHidden")) {
                const normalizedHidden = !!p.firstTimeContentHidden;
                if (normalizedHidden !== p.firstTimeContentHidden) {
                    p.firstTimeContentHidden = normalizedHidden;
                    profilesUpdated = true;
                }
            }
            else {
                p.firstTimeContentHidden = getStoredFirstTimeHidden();
                profilesUpdated = true;
            }
            if (Object.prototype.hasOwnProperty.call(p, "mobileNavSticky")) {
                const normalizedSticky = sanitizeMobileNavSticky(p.mobileNavSticky, storedNavSticky);
                if (normalizedSticky !== p.mobileNavSticky) {
                    p.mobileNavSticky = normalizedSticky;
                    profilesUpdated = true;
                }
            }
            else {
                p.mobileNavSticky = storedNavSticky;
                profilesUpdated = true;
            }
            if (!Object.prototype.hasOwnProperty.call(p, "scenarioEventsEnabled")) {
                p.scenarioEventsEnabled = true;
                profilesUpdated = true;
            }
            else {
                const normalizedScenario = !!p.scenarioEventsEnabled;
                if (normalizedScenario !== p.scenarioEventsEnabled) {
                    p.scenarioEventsEnabled = normalizedScenario;
                    profilesUpdated = true;
                }
            }
            const normalizedSelection = sanitizePassiveSelection(p.passiveIncomeAssetSelection ?? p.passiveIncomeSelection);
            const previousSelection = sanitizePassiveSelection(p.passiveIncomeAssetSelection);
            const selectionsMatch = (previousSelection === null && normalizedSelection === null) ||
                (Array.isArray(previousSelection) &&
                    Array.isArray(normalizedSelection) &&
                    previousSelection.length === normalizedSelection.length &&
                    previousSelection.every((val, idx) => val === normalizedSelection[idx]));
            if (!selectionsMatch || p.passiveIncomeSelection != null) {
                profilesUpdated = true;
            }
            p.passiveIncomeAssetSelection = normalizedSelection;
            if (p.passiveIncomeSelection != null)
                delete p.passiveIncomeSelection;
            if (!Array.isArray(p.incomes)) {
                p.incomes = [];
                profilesUpdated = true;
            }
            if (!Array.isArray(p.expenses)) {
                p.expenses = [];
                profilesUpdated = true;
            }
        });
        if (profilesUpdated)
            save(LS.profiles, profiles);
    }
    activeProfile = profiles.find((p) => p.id == id) || profiles[0];
    assets = activeProfile.assets || [];
    incomes = activeProfile.incomes || [];
    liabilities = activeProfile.liabilities || [];
    expenses = activeProfile.expenses || [];
    snapshots = activeProfile.snapshots || [];
    simEvents = activeProfile.simEvents || [];
    scenarioEventsEnabled =
        activeProfile.scenarioEventsEnabled != null
            ? !!activeProfile.scenarioEventsEnabled
            : true;
    activeProfile.scenarioEventsEnabled = scenarioEventsEnabled;
    goalValue = activeProfile.goalValue || 0;
    goalTargetDate = activeProfile.goalTargetDate || null;
    inflationRate =
        activeProfile.inflationRate != null ? activeProfile.inflationRate : 2.5;
    fireExpenses =
        activeProfile.fireExpenses != null ? activeProfile.fireExpenses : 0;
    fireExpensesFrequency =
        activeProfile.fireExpensesFrequency === "monthly" ? "monthly" : "annual";
    fireWithdrawalRate =
        activeProfile.fireWithdrawalRate > 0 ? activeProfile.fireWithdrawalRate : 4;
    fireProjectionYears =
        activeProfile.fireProjectionYears && activeProfile.fireProjectionYears > 0
            ? activeProfile.fireProjectionYears
            : 30;
    fireForecastCosts =
        activeProfile.fireForecastCosts != null
            ? activeProfile.fireForecastCosts
            : 0;
    fireForecastFrequency =
        activeProfile.fireForecastFrequency === "monthly" ? "monthly" : "annual";
    fireForecastInflation =
        activeProfile.fireForecastInflation >= 0
            ? activeProfile.fireForecastInflation
            : 2.5;
    fireForecastRetireDate =
        activeProfile.fireForecastRetireDate &&
            isFinite(activeProfile.fireForecastRetireDate)
            ? activeProfile.fireForecastRetireDate
            : null;
    fireLastInputs =
        fireExpenses > 0 && fireWithdrawalRate > 0
            ? { annualExpenses: fireExpenses, withdrawalRate: fireWithdrawalRate }
            : null;
    activeProfile.fireExpenses = fireExpenses;
    activeProfile.fireExpensesFrequency = fireExpensesFrequency;
    activeProfile.fireWithdrawalRate = fireWithdrawalRate;
    activeProfile.fireProjectionYears = fireProjectionYears;
    activeProfile.fireForecastCosts = fireForecastCosts;
    activeProfile.fireForecastFrequency = fireForecastFrequency;
    activeProfile.fireForecastInflation = fireForecastInflation;
    activeProfile.fireForecastRetireDate = fireForecastRetireDate;
    normalizeData();
    loadPassiveAssetSelection(activeProfile);
    taxSettings = normalizeTaxSettings(activeProfile.taxSettings);
    activeProfile.taxSettings = taxSettings;
    invalidateTaxCache();
    applyProfilePreferences(activeProfile);
    applyFirstTimeContentHidden(isFirstTimeContentHidden(activeProfile), {
        persistProfile: false,
    });
    localStorage.setItem(LS.activeProfile, String(activeProfile.id));
}
initProfiles();

// Generated from src/ts/calculations/portfolio.ts. Do not edit here.
"use strict";
const calculateCurrentValue = (asset, now = Date.now()) => {
    if (!asset)
        return 0;
    const start = getStartDate(asset);
    if (now < start)
        return 0;
    const value = Number.parseFloat(String(asset.value));
    return Number.isFinite(value) ? value : 0;
};
const getPassiveIncomeTargetDate = () => {
    const today = startOfToday();
    if (Number.isFinite(passiveIncomeAsOf)) {
        return Math.max(passiveIncomeAsOf, today);
    }
    return today;
};
// Keep every segment on the same calendar. An event on 28 February
// must not move a 31 January investment's next anniversary to 28 March.
const passiveMonthsAt = (start, time) => {
    if (time <= start)
        return 0;
    const origin = new Date(start);
    const anniversary = offset => {
        const date = new Date(addMonthsForDeposit(start, offset, origin.getDate()));
        return date.setHours(origin.getHours(), origin.getMinutes(), origin.getSeconds(), origin.getMilliseconds());
    };
    let months = Forecast.elapsedMonths(start, time);
    if (months > 0 && time < anniversary(months))
        months--;
    const previous = anniversary(months);
    const next = anniversary(months + 1);
    return months + (time - previous) / (next - previous);
};
const applyPassiveGrowth = (value, fromTime, toTime, annualRate, start = fromTime, fee = null) => {
    if (!(toTime > fromTime) || !Number.isFinite(value))
        return value || 0;
    const years = (passiveMonthsAt(start, toTime) - passiveMonthsAt(start, fromTime)) / 12;
    if (!(years > 0))
        return value || 0;
    if (fee?.annualFeeCap > 0 && fee.annualFeeRate > 0) {
        const applyGrowth = Forecast.growthStep(annualRate, fee);
        const months = years * 12;
        const whole = Math.floor(months);
        for (let i = 0; i < whole; i++)
            value = applyGrowth(value);
        return months > whole ? Forecast.growthStep(annualRate, fee, months - whole)(value) : value;
    }
    const rateDecimal = (parseFloat(annualRate) || 0) / 100;
    if (rateDecimal === 0)
        return value || 0;
    const base = 1 + rateDecimal;
    if (base <= 0)
        return 0;
    const factor = Math.pow(base, years);
    if (!Number.isFinite(factor))
        return value || 0;
    return (value || 0) * factor;
};
const applyEventToValue = (value, event) => {
    if (!event)
        return value || 0;
    if (event.isPercent) {
        const factor = 1 + (parseFloat(event.amount) || 0) / 100;
        return (value || 0) * factor;
    }
    return (value || 0) + (parseFloat(event.amount) || 0);
};
const calculatePassiveAssetValueAt = (asset, targetTs, eventsByAsset, nowTs = Date.now()) => {
    if (!asset)
        return 0;
    const startTimestamp = getStartDate(asset);
    if (!(targetTs >= startTimestamp))
        return 0;
    const assetEventsRaw = eventsByAsset.get(asset.dateAdded) || [];
    const relevantEvents = [];
    for (let i = 0; i < assetEventsRaw.length; i++) {
        const ev = assetEventsRaw[i];
        if (!ev)
            continue;
        if (ev.date < startTimestamp)
            continue;
        if (ev.date > targetTs)
            break;
        relevantEvents.push(ev);
    }
    const cutoff = Math.min(targetTs, nowTs);
    let value;
    let referenceTime;
    if (cutoff >= startTimestamp) {
        value = calculateCurrentValue(asset, cutoff);
        for (let i = 0; i < relevantEvents.length; i++) {
            const ev = relevantEvents[i];
            if (ev.date > cutoff)
                break;
            value = applyEventToValue(value, ev);
        }
        referenceTime = cutoff;
    }
    else {
        value = parseFloat(asset.value) || 0;
        for (let i = 0; i < relevantEvents.length; i++) {
            const ev = relevantEvents[i];
            if (ev.date > startTimestamp)
                break;
            value = applyEventToValue(value, ev);
        }
        referenceTime = startTimestamp;
    }
    if (targetTs <= referenceTime)
        return value || 0;
    let prevTime = referenceTime;
    const taxDetail = computeAssetTaxDetails().projected.get(asset.dateAdded);
    const annualRate = (taxDetail?.base?.netRate ?? parseFloat(asset.return)) || 0;
    for (let i = 0; i < relevantEvents.length; i++) {
        const ev = relevantEvents[i];
        if (ev.date <= referenceTime)
            continue;
        if (ev.date > targetTs)
            break;
        value = applyPassiveGrowth(value, prevTime, ev.date, annualRate, referenceTime, taxDetail?.base);
        prevTime = ev.date;
        value = applyEventToValue(value, ev);
    }
    if (targetTs > prevTime) {
        value = applyPassiveGrowth(value, prevTime, targetTs, annualRate, referenceTime, taxDetail?.base);
    }
    return value || 0;
};
const liabilityBalanceAfterMonths = (liability, months) => {
    let balance = liability.value;
    for (let month = 1; month <= months && balance > 0; month++) {
        balance = Forecast.loanMonth(liability, balance, month).balance;
    }
    return balance;
};
const calculateCurrentLiability = (liability, now = Date.now()) => {
    if (!liability)
        return 0;
    const start = getStartDate(liability);
    if (now < start)
        return 0;
    const months = Forecast.elapsedMonths(start, now);
    return liabilityBalanceAfterMonths(liability, months);
};
function calculateNetWorth(now = Date.now()) {
    const totalAssets = assets.reduce((sum, asset) => sum + calculateCurrentValue(asset, now), 0);
    const totalLiabilities = liabilities.reduce((sum, liability) => sum + calculateCurrentLiability(liability, now), 0);
    return totalAssets - totalLiabilities;
}
function calculatePassiveWorth(now = Date.now()) {
    return assets.reduce((sum, asset) => {
        if (!asset || asset.includeInPassive === false)
            return sum;
        return sum + calculateCurrentValue(asset, now);
    }, 0);
}
// A chart point represents the opening of a month. Rebuild on each forecast
// so a tab left open over a month boundary never reuses stale dates.

// Generated from src/ts/calculations/scenarios.ts. Do not edit here.
"use strict";
function getForecastLabels(years) {
    const now = new Date();
    return Array.from({ length: years * 12 + 1 }, (_, i) => new Date(now.getFullYear(), now.getMonth() + i, 1));
}
function scheduledAmounts(item, amount, times, now) {
    const iterator = createDepositIterator({
        ...item, originalDeposit: amount,
    }, now);
    return times.map(time => iterator?.consumeBefore(time) || 0);
}
// Both stress tests and the main chart use the same start, contribution and
// event ordering. A stress run only needs one scenario and its selected assets.
function projectPortfolio(selected, times, events, keys, includeBreakdown = false) {
    const now = Date.now();
    const totals = Object.fromEntries(keys.map(key => [key, times.map(() => 0)]));
    const transfers = times.map(() => 0);
    const details = [];
    let maturedCash;
    const tax = computeAssetTaxDetails().projected;
    const sorted = [...events].sort((a, b) => a.date - b.date);
    for (const asset of selected) {
        const id = asset.dateAdded;
        const start = getStartDate(asset);
        const finalDeposit = finalCashDepositDate(asset);
        const cashFrom = finalDeposit < times.at(-1)
            ? times.findIndex(time => time > finalDeposit)
            : Infinity;
        const deposits = scheduledAmounts(asset, asset.originalDeposit, times, now);
        const assetEvents = sorted.filter(event => event.assetId != null && event.assetId === id && event.date >= start);
        const values = {};
        const annualRates = {};
        const grossRates = {};
        for (const key of keys) {
            grossRates[key] = getGrossRate(asset, key);
            annualRates[key] = tax.get(id)?.[key]?.netRate ?? grossRates[key];
            values[key] = Forecast.projectAsset({
                opening: Number(asset.value) || 0,
                annualReturn: annualRates[key],
                fee: tax.get(id)?.[key],
                start: start <= now ? times[0] : start,
                times, deposits, cashFrom, events: assetEvents,
            });
            values[key].forEach((value, i) => { totals[key][i] += value; });
        }
        if (!asset.excludeNetCashflow) {
            deposits.forEach((amount, i) => { transfers[i] += amount; });
        }
        if (includeBreakdown) {
            // Totals already include the proceeds. Only move them in the breakdown.
            if (Number.isFinite(cashFrom)) {
                maturedCash ??= Object.fromEntries(keys.map(key => [key, times.map(() => 0)]));
                for (const key of keys) {
                    for (let i = cashFrom; i < times.length; i++) {
                        maturedCash[key][i] += values[key][i];
                        values[key][i] = 0;
                    }
                }
            }
            details.push({ id, name: asset.name, ...values, cashFrom, annualRates, grossRates, tax: tax.get(id) });
        }
    }
    if (maturedCash) {
        details.push({ name: "Cash from matured accounts", isMaturedCash: true, ...maturedCash });
    }
    // Global shocks are one-off cash adjustments. A percentage applies to the
    // balance at the event, never to subsequent deposits.
    const globalEvents = sorted.filter(event => event.assetId == null);
    if (globalEvents.length) {
        const adjustments = {};
        for (const key of keys) {
            let cash = 0;
            let next = 0;
            adjustments[key] = times.map((time, i) => {
                while (next < globalEvents.length && globalEvents[next].date <= time) {
                    const event = globalEvents[next++];
                    cash += event.isPercent ? (totals[key][i] + cash) * event.amount / 100 : event.amount;
                }
                totals[key][i] += cash;
                return cash;
            });
        }
        if (includeBreakdown) {
            details.push({ id: "__global_events__", name: "One-off events (net)", ...adjustments, isGlobalEvent: true });
        }
    }
    return { totals, transfers, details };
}
function buildForecastScenarios(yearsOverride = null, opts = {}) {
    const { passiveOnly = false, includeBreakdown = false } = opts;
    const labels = yearsOverride > 0 ? getForecastLabels(yearsOverride) : getGoalLabels();
    const times = labels.map(Number);
    const selected = passiveOnly ? assets.filter(a => a.includeInPassive !== false) : assets;
    const { totals, transfers, details } = projectPortfolio(selected, times, scenarioEventsEnabled ? simEvents : [], SCENARIO_KEYS, includeBreakdown);
    if (!passiveOnly) {
        const now = Date.now();
        const flows = times.map(() => 0);
        for (const item of incomes) {
            scheduledAmounts(item, item.amount, times, now).forEach((amount, i) => { flows[i] += amount; });
        }
        for (const item of expenses) {
            scheduledAmounts(item, item.amount, times, now).forEach((amount, i) => { flows[i] -= amount; });
        }
        for (const loan of liabilities) {
            const start = getStartDate(loan);
            let active = start <= now;
            let month = Forecast.elapsedMonths(start, now);
            let balance = active ? calculateCurrentLiability(loan, now) : loan.value;
            const outstanding = times.map((time, i) => {
                if (!active && time < start)
                    return 0;
                if (active && i > 0 && balance > 0) {
                    const step = Forecast.loanMonth(loan, balance, ++month);
                    balance = step.balance;
                    transfers[i] += step.payment;
                }
                active = true;
                return -balance;
            });
            if (includeBreakdown) {
                details.push({
                    name: loan.name || "Liability", isLiability: true,
                    base: outstanding, low: outstanding, high: outstanding,
                });
            }
            for (const key of SCENARIO_KEYS) {
                outstanding.forEach((value, i) => { totals[key][i] += value; });
            }
        }
        // With income recorded, use the remaining cash, not gross income plus
        // the investments and principal repayments already funded by that cash.
        const trackIncome = incomes.some(item => item.amount > 0 && DEPOSIT_MONTH_STEPS[item.frequency]);
        let running = 0;
        const cash = flows.map((amount, i) => {
            running += amount - (trackIncome ? transfers[i] : 0);
            return running;
        });
        for (const key of SCENARIO_KEYS) {
            cash.forEach((value, i) => { totals[key][i] += value; });
        }
        if (includeBreakdown && cash.some(value => value !== 0)) {
            details.push({
                id: "__cashflow_surplus__", name: "Cumulative cash balance",
                base: cash, low: cash, high: cash, isIncomeSurplus: true,
            });
        }
    }
    const scenarios = {
        labels, ...totals,
        minSeriesValue: Math.min(...totals.base, ...totals.low, ...totals.high),
        currentBaseline: passiveOnly ? calculatePassiveWorth() : calculateNetWorth(),
    };
    if (includeBreakdown)
        scenarios.assetDetails = details;
    if (!passiveOnly)
        lastForecastScenarios = scenarios;
    return scenarios;
}
function getSnapshotForecastSeries(scenarios) {
    // Save only investment growth between points. Cash, debt payments, new
    // holdings and one-off events belong to their exact forecast boundaries.
    const growth = scenarios.labels.map(() => 0);
    for (const row of scenarios.assetDetails) {
        if (!row.annualRates)
            continue;
        const step = Forecast.growthStep(row.annualRates.base, row.tax?.base);
        for (let i = 1; i < growth.length; i++) {
            const opening = row.base[i - 1];
            growth[i] += step(opening) - opening;
        }
    }
    return scenarios.labels.map((label, index) => ({
        date: label.toISOString(),
        value: scenarios.base[index],
        growth: growth[index],
    }));
}
// Compare at currency precision, keeping full precision during compounding.
function reachesGoal(value) {
    return Math.round(value * 100) >= Math.round(goalValue * 100);
}
function getGoalAchievementDatesFromScenarios(scenarios) {
    if (!scenarios || !(goalValue > 0)) {
        return { low: null, base: null, high: null };
    }
    const findHitDate = (series) => {
        if (!Array.isArray(series))
            return null;
        for (let i = 0; i < series.length; i++) {
            if (reachesGoal(series[i])) {
                const label = scenarios.labels?.[i];
                return label instanceof Date ? label.toISOString() : null;
            }
        }
        return null;
    };
    return {
        low: findHitDate(scenarios.low),
        base: findHitDate(scenarios.base),
        high: findHitDate(scenarios.high),
    };
}
function getCurrentGoalAchievementDates() {
    const scenarios = lastForecastScenarios || buildForecastScenarios();
    return getGoalAchievementDatesFromScenarios(scenarios);
}
function describeGoalDateImpact(baseDateIso, comparedDateIso) {
    if (!baseDateIso && !comparedDateIso) {
        return {
            impactLabel: "Not projected in either view",
            impactClass: "text-gray-600 dark:text-gray-300",
        };
    }
    if (!baseDateIso && comparedDateIso) {
        return {
            impactLabel: "Now projected (was not previously met)",
            impactClass: "text-green-600 dark:text-green-400",
        };
    }
    if (baseDateIso && !comparedDateIso) {
        return {
            impactLabel: "No longer projected within the forecast horizon",
            impactClass: "text-red-600 dark:text-red-400",
        };
    }
    const baseDate = Date.parse(baseDateIso);
    const comparedDate = Date.parse(comparedDateIso);
    if (!Number.isFinite(baseDate) || !Number.isFinite(comparedDate)) {
        return {
            impactLabel: "Date comparison unavailable",
            impactClass: "text-gray-600 dark:text-gray-300",
        };
    }
    const dayDiff = Math.round((comparedDate - baseDate) / (1000 * 60 * 60 * 24));
    if (Math.abs(dayDiff) <= 15) {
        return {
            impactLabel: "On roughly the same timeline",
            impactClass: "text-blue-600 dark:text-blue-400",
        };
    }
    const absMonths = Math.max(1, Math.round(Math.abs(dayDiff) / 30.44));
    const monthsLabel = `${absMonths} month${absMonths === 1 ? "" : "s"}`;
    if (dayDiff < 0) {
        return {
            impactLabel: `${monthsLabel} faster`,
            impactClass: "text-green-600 dark:text-green-400",
        };
    }
    return {
        impactLabel: `${monthsLabel} slower`,
        impactClass: "text-red-600 dark:text-red-400",
    };
}
function getGoalTargetYear() {
    return goalTargetDate ? new Date(goalTargetDate).getFullYear() : null;
}
// Whole-year charts can extend beyond the selected goal. Keep the final
// December closing payment but exclude January events and later growth.
function getGoalLabels() {
    const labels = getForecastLabels(getGoalHorizonYears());
    if (!goalTargetDate)
        return labels;
    const end = new Date(goalTargetDate);
    end.setHours(23, 59, 59, 999);
    const within = labels.filter(date => date <= end);
    if (!within.length)
        return [labels[0]];
    if (end.getDate() !== 1)
        within.push(end);
    return within;
}
function getGoalHorizonYears() {
    if (!goalTargetDate)
        return 30;
    const now = new Date();
    const target = new Date(goalTargetDate);
    const diff = (+target - +now) / (1000 * 60 * 60 * 24 * 365.25);
    return diff > 1 ? Math.ceil(diff) : 1;
}

// Generated from src/ts/ui/dialogs.ts. Do not edit here.
"use strict";
// Modal helpers (single shell)
const modalEl = $("modal"), modalBody = $("modal-body");
const closeModal = () => modalEl.classList.add("modal-hidden");
const openModalNode = (node) => {
    modalBody.replaceChildren(node);
    modalEl.classList.remove("modal-hidden");
};
function showAlert(message, onClose = null) {
    const tpl = document.importNode($("tpl-alert").content, true);
    const messageContainer = tpl.querySelector("[data-text]");
    const isNode = message !== null && typeof message === "object" && message.nodeType;
    if (isNode) {
        messageContainer.innerHTML = "";
        messageContainer.appendChild(message);
        messageContainer.classList.add("text-left", "space-y-4");
    }
    else {
        messageContainer.textContent =
            typeof message === "string" || typeof message === "number"
                ? String(message)
                : "";
        messageContainer.classList.remove("text-left", "space-y-4");
    }
    tpl.querySelector("[data-ok]").onclick = () => {
        closeModal();
        if (onClose)
            onClose();
    };
    openModalNode(tpl);
}
function showConfirm(message, onConfirm) {
    const tpl = document.importNode($("tpl-confirm").content, true);
    tpl.querySelector("[data-text]").textContent = message;
    tpl.querySelector("[data-confirm]").onclick = () => {
        onConfirm();
        closeModal();
    };
    tpl.querySelector("[data-cancel]").onclick = closeModal;
    openModalNode(tpl);
}
function showPrompt(message, defaultValue, onConfirm) {
    const tpl = document.importNode($("tpl-prompt").content, true);
    tpl.querySelector("[data-text]").textContent = message;
    const input = tpl.querySelector("[data-input]");
    input.value = defaultValue || "";
    tpl.querySelector("[data-ok]").onclick = () => {
        onConfirm(input.value.trim());
        closeModal();
    };
    tpl.querySelector("[data-cancel]").onclick = closeModal;
    openModalNode(tpl);
    input.focus();
}
function showSnapshotDetails(snapshot) {
    const tpl = document.importNode($("tpl-snapshot-details").content, true);
    tpl.querySelector("[data-date]").textContent =
        `Snapshot taken on: ${new Date(snapshot.date).toLocaleString()}`;
    const list = tpl.querySelector("[data-list]");
    list.innerHTML = `<table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
  <thead class="bg-gray-200 dark:bg-gray-700">
    <tr><th class="table-header">Asset Name</th><th class="table-header">Value</th></tr>
  </thead>
  <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
    ${[...snapshot.assets]
        .sort((a, b) => (a?.name || "").localeCompare(b?.name || ""))
        .map((a) => `<tr class="text-sm text-gray-700 dark:text-gray-300">
      <td class="px-6 py-4 whitespace-nowrap">${a.name}</td>
      <td class="px-6 py-4 whitespace-nowrap">${fmtCurrency(a.value)}</td>
    </tr>`)
        .join("")}
  </tbody>
</table>`;
    tpl.querySelector("[data-close]").onclick = closeModal;
    openModalNode(tpl);
}
function showEditAsset(index) {
    const asset = assets[index];
    if (!asset)
        return;
    const tpl = document.importNode($("tpl-edit-asset").content, true);
    tpl.querySelector("#editAssetIndex").value = index;
    tpl.querySelector("#editAssetName").value = asset.name;
    setupIconPicker(tpl.querySelector("#editAssetIcon"), tpl.querySelector("#editAssetName"), asset.portfolioIcon);
    tpl.querySelector("#editAssetValue").value = asset.value;
    tpl.querySelector("#editDepositAmount").value = asset.originalDeposit;
    tpl.querySelector("#editDepositFrequency").value = asset.frequency;
    tpl.querySelector("#editDepositLimit").value = asset.depositLimit ?? "";
    tpl.querySelector("#editCashAtMaturity").checked = asset.cashAtMaturity !== false;
    const editAssetStart = tpl.querySelector("#editAssetStartDate");
    if (editAssetStart)
        editAssetStart.value = toDateInputValue(asset.explicitStartDate);
    tpl.querySelector("#editAssetReturn").value = asset.return;
    tpl.querySelector("#editLowGrowth").value = asset.lowGrowth;
    tpl.querySelector("#editHighGrowth").value = asset.highGrowth;
    const editAssetFee = tpl.querySelector("#editAssetAnnualFeeRate");
    if (editAssetFee)
        editAssetFee.value = getAnnualAssetFeeRate(asset);
    const editAssetFeeCap = tpl.querySelector("#editAssetAnnualFeeCap");
    if (editAssetFeeCap)
        editAssetFeeCap.value = getAnnualAssetFeeCap(asset);
    const editTaxSelect = tpl.querySelector("#editAssetTaxTreatment");
    if (editTaxSelect)
        editTaxSelect.value = normalizeTaxTreatment(asset.taxTreatment);
    const inc = asset.includeInPassive !== false;
    const incEl = tpl.querySelector("#editIncludePassive");
    if (incEl)
        incEl.checked = inc;
    const excludeCbx = tpl.querySelector("#editExcludeNetCashflow");
    if (excludeCbx)
        excludeCbx.checked = !!asset.excludeNetCashflow;
    tpl.querySelector("[data-close]").onclick = closeModal;
    tpl.querySelector("#editAssetFormModal").onsubmit = (e) => {
        e.preventDefault();
        const f = e.target;
        const i = +f.querySelector("#editAssetIndex").value;
        const a = assets[i];
        if (!a)
            return;
        a.name = f.querySelector("#editAssetName").value;
        a.portfolioIcon = f.querySelector("[name=portfolioIcon]:checked").value;
        a.value = parseFloat(f.querySelector("#editAssetValue").value);
        a.originalDeposit =
            parseFloat(f.querySelector("#editDepositAmount").value) || 0;
        a.frequency = f.querySelector("#editDepositFrequency").value;
        a.depositLimit = normalizeDepositLimit(f.querySelector("#editDepositLimit").value);
        a.cashAtMaturity = f.querySelector("#editCashAtMaturity").checked;
        const explicitInput = f.querySelector("#editAssetStartDate")?.value;
        a.explicitStartDate = toTimestamp(explicitInput);
        a.startDate = a.explicitStartDate ?? getStartDate(a);
        const ret = parseFloat(f.querySelector("#editAssetReturn").value) || 0;
        a.return = ret;
        a.lowGrowth = scenarioReturn(f.querySelector("#editLowGrowth").value, ret);
        a.highGrowth = scenarioReturn(f.querySelector("#editHighGrowth").value, ret);
        a.annualFeeRate = toNonNegativeNumber(f.querySelector("#editAssetAnnualFeeRate")?.value, 0);
        a.annualFeeCap = toNonNegativeNumber(f.querySelector("#editAssetAnnualFeeCap")?.value, 0);
        a.monthlyDeposit = monthlyFrom(a.frequency, a.originalDeposit);
        const incCbx = f.querySelector("#editIncludePassive");
        a.includeInPassive = incCbx ? !!incCbx.checked : true;
        const excludeCbx = f.querySelector("#editExcludeNetCashflow");
        a.excludeNetCashflow = excludeCbx ? !!excludeCbx.checked : false;
        const taxSelect = f.querySelector("#editAssetTaxTreatment");
        if (taxSelect)
            a.taxTreatment = normalizeTaxTreatment(taxSelect.value);
        invalidateTaxCache();
        closeModal();
        renderAssets();
        renderEvents();
    };
    openModalNode(tpl);
}
function showEditIncome(index) {
    const income = incomes[index];
    if (!income)
        return;
    const tpl = document.importNode($("tpl-edit-income").content, true);
    tpl.querySelector("#editIncomeIndex").value = index;
    tpl.querySelector("#editIncomeName").value = income.name;
    tpl.querySelector("#editIncomeAmount").value = income.amount;
    const freqSel = tpl.querySelector("#editIncomeFrequency");
    if (freqSel)
        freqSel.value = income.frequency || "monthly";
    const editIncomeStart = tpl.querySelector("#editIncomeStartDate");
    if (editIncomeStart)
        editIncomeStart.value = toDateInputValue(income.explicitStartDate);
    tpl.querySelector("[data-close]").onclick = closeModal;
    tpl.querySelector("#editIncomeFormModal").onsubmit = (e) => {
        e.preventDefault();
        const f = e.target;
        const i = +f.querySelector("#editIncomeIndex").value;
        const inc = incomes[i];
        if (!inc)
            return;
        inc.name = f.querySelector("#editIncomeName").value;
        inc.amount = parseFloat(f.querySelector("#editIncomeAmount").value) || 0;
        inc.frequency = f.querySelector("#editIncomeFrequency").value;
        const explicitInput = f.querySelector("#editIncomeStartDate")?.value;
        inc.explicitStartDate = toTimestamp(explicitInput);
        inc.startDate = inc.explicitStartDate ?? getStartDate(inc);
        inc.monthlyAmount = monthlyFrom(inc.frequency, inc.amount);
        closeModal();
        renderIncomes();
        updateWealthChart();
        updateEmptyStates();
    };
    openModalNode(tpl);
}
function showEditExpense(index) {
    const expense = expenses[index];
    if (!expense)
        return;
    const tpl = document.importNode($("tpl-edit-expense").content, true);
    tpl.querySelector("#editExpenseIndex").value = index;
    tpl.querySelector("#editExpenseName").value = expense.name;
    tpl.querySelector("#editExpenseAmount").value = expense.amount;
    const freqSel = tpl.querySelector("#editExpenseFrequency");
    if (freqSel)
        freqSel.value = expense.frequency || "monthly";
    const editExpenseStart = tpl.querySelector("#editExpenseStartDate");
    if (editExpenseStart)
        editExpenseStart.value = toDateInputValue(expense.explicitStartDate);
    tpl.querySelector("[data-close]").onclick = closeModal;
    tpl.querySelector("#editExpenseFormModal").onsubmit = (e) => {
        e.preventDefault();
        const f = e.target;
        const i = +f.querySelector("#editExpenseIndex").value;
        const exp = expenses[i];
        if (!exp)
            return;
        exp.name = f.querySelector("#editExpenseName").value;
        exp.amount = parseFloat(f.querySelector("#editExpenseAmount").value) || 0;
        exp.frequency = f.querySelector("#editExpenseFrequency").value;
        const explicitInput = f.querySelector("#editExpenseStartDate")?.value;
        exp.explicitStartDate = toTimestamp(explicitInput);
        exp.startDate = exp.explicitStartDate ?? getStartDate(exp);
        exp.monthlyAmount = monthlyFrom(exp.frequency, exp.amount);
        closeModal();
        renderExpenses();
        updateWealthChart();
        updateEmptyStates();
    };
    openModalNode(tpl);
}
function showEditLiability(index) {
    const liab = liabilities[index];
    if (!liab)
        return;
    const tpl = document.importNode($("tpl-edit-liability").content, true);
    tpl.querySelector("#editLiabilityIndex").value = index;
    tpl.querySelector("#editLiabilityName").value = liab.name;
    tpl.querySelector("#editLiabilityValue").value = liab.value;
    tpl.querySelector("#editLiabilityInterest").value = liab.interest || 0;
    tpl.querySelector("#editLiabilityPaymentAmount").value = liab.originalPayment;
    tpl.querySelector("#editLiabilityPaymentFrequency").value = liab.frequency;
    const editLiabilityStart = tpl.querySelector("#editLiabilityStartDate");
    if (editLiabilityStart)
        editLiabilityStart.value = toDateInputValue(liab.explicitStartDate);
    tpl.querySelector("[data-close]").onclick = closeModal;
    tpl.querySelector("#editLiabilityFormModal").onsubmit = (e) => {
        e.preventDefault();
        const f = e.target;
        const i = +f.querySelector("#editLiabilityIndex").value;
        const l = liabilities[i];
        if (!l)
            return;
        l.name = f.querySelector("#editLiabilityName").value;
        l.value = parseFloat(f.querySelector("#editLiabilityValue").value) || 0;
        l.interest =
            parseFloat(f.querySelector("#editLiabilityInterest").value) || 0;
        l.originalPayment =
            parseFloat(f.querySelector("#editLiabilityPaymentAmount").value) || 0;
        l.frequency = f.querySelector("#editLiabilityPaymentFrequency").value;
        l.monthlyPayment = monthlyFrom(l.frequency, l.originalPayment);
        const explicitInput = f.querySelector("#editLiabilityStartDate")?.value;
        l.explicitStartDate = toTimestamp(explicitInput);
        l.startDate = l.explicitStartDate ?? getStartDate(l);
        closeModal();
        renderLiabilities();
    };
    openModalNode(tpl);
}
function showEditEvent(index) {
    const ev = simEvents[index];
    if (!ev)
        return;
    const tpl = document.importNode($("tpl-edit-event").content, true);
    tpl.querySelector("#editEventIndex").value = index;
    tpl.querySelector("#editEventName").value = ev.name;
    tpl.querySelector("#editEventDirection").value =
        ev.amount < 0 ? "loss" : "gain";
    tpl.querySelector("#editEventAmount").value = Math.abs(ev.amount);
    tpl.querySelector("#editEventType").value = ev.isPercent
        ? "percent"
        : "absolute";
    tpl.querySelector("#editEventDate").value = toDateInputValue(ev.date);
    const sel = tpl.querySelector("#editEventAsset");
    renderEventAssetOptions(sel);
    sel.value = ev.assetId || "";
    tpl.querySelector("[data-close]").onclick = closeModal;
    tpl.querySelector("#editEventForm").onsubmit = (e) => {
        e.preventDefault();
        const f = e.target;
        const i = +f.querySelector("#editEventIndex").value;
        const evt = simEvents[i];
        if (!evt)
            return;
        evt.name = f.querySelector("#editEventName").value;
        const dir = f.querySelector("#editEventDirection").value === "loss" ? "loss" : "gain";
        const editAmountRaw = parseFloat(f.querySelector("#editEventAmount").value);
        const editAmount = Number.isFinite(editAmountRaw)
            ? Math.abs(editAmountRaw)
            : NaN;
        evt.amount = dir === "loss" ? -editAmount : editAmount;
        evt.isPercent = f.querySelector("#editEventType").value === "percent";
        evt.date = toTimestamp(f.querySelector("#editEventDate").value);
        const assetVal = f.querySelector("#editEventAsset").value;
        if (assetVal) {
            evt.assetId = Number(assetVal);
        }
        else {
            delete evt.assetId;
        }
        if (!evt.name || !Number.isFinite(evt.amount) || !evt.date) {
            return;
        }
        simEvents.sort((a, b) => a.date - b.date);
        closeModal();
        renderEvents();
        updateEmptyStates();
    };
    openModalNode(tpl);
}
function showFinancialRowEditor(action, index) {
    const normalizedIndex = Number(index);
    if (!Number.isFinite(normalizedIndex))
        return;
    switch (action) {
        case "edit-asset":
            showEditAsset(normalizedIndex);
            break;
        case "edit-income":
            showEditIncome(normalizedIndex);
            break;
        case "edit-expense":
            showEditExpense(normalizedIndex);
            break;
        case "edit-liability":
            showEditLiability(normalizedIndex);
            break;
        default:
            break;
    }
}
// Table header generator + sorting (condensed columns)
const ASSET_COLS = [
    "Asset Name",
    "Start Date",
    "Value",
    "Deposit",
    "Growth Rates",
    "Tax Treatment",
];
const ASSET_KEYS = ["name", "start", "value", "deposit", "return", "tax"];
let assetSort = { key: "name", dir: "asc" };
function buildAssetHeader() {
    const headHtml = ASSET_COLS.map((h, idx) => {
        const key = ASSET_KEYS[idx];
        const isActive = assetSort.key === key;
        const arrow = isActive ? (assetSort.dir === "asc" ? "▲" : "▼") : "";
        const inner = `<div class="flex items-center gap-1 whitespace-nowrap"><span>${h}</span><span class="sort-arrow">${arrow}</span></div>`;
        return `<th scope="col" class="table-header cursor-pointer select-none align-middle" data-sort="${key}">${inner}</th>`;
    }).join("");
    $("assetTableHeader").innerHTML =
        `<tr>${headHtml}<th class="relative px-6 py-3"><span class="sr-only">Actions</span></th></tr>`;
}
function sortAssetsForView(list) {
    const dir = assetSort.dir === "desc" ? -1 : 1;
    const cmp = (a, b) => {
        switch (assetSort.key) {
            case "name":
                return ((a.name || "").localeCompare(b.name || "", undefined, {
                    sensitivity: "base",
                }) * dir);
            case "start": {
                const aStart = getStartDate(a);
                const bStart = getStartDate(b);
                return (aStart - bStart) * dir;
            }
            case "value":
                return ((a.value || 0) - (b.value || 0)) * dir;
            case "deposit":
                return ((a.originalDeposit || 0) - (b.originalDeposit || 0)) * dir;
            case "return": {
                const al = a.lowGrowth ?? a.return ?? 0;
                const bl = b.lowGrowth ?? b.return ?? 0;
                if (al !== bl)
                    return (al - bl) * dir; // primary: low growth
                const ae = a.return ?? 0;
                const be = b.return ?? 0;
                if (ae !== be)
                    return (ae - be) * dir; // secondary: expected
                const ah = a.highGrowth ?? a.return ?? 0;
                const bh = b.highGrowth ?? b.return ?? 0;
                return (ah - bh) * dir; // tertiary: high growth
            }
            case "tax": {
                const at = normalizeTaxTreatment(a.taxTreatment);
                const bt = normalizeTaxTreatment(b.taxTreatment);
                if (at !== bt)
                    return at.localeCompare(bt, undefined, { sensitivity: "base" }) * dir;
                const ar = getGrossRate(a, "base");
                const br = getGrossRate(b, "base");
                return (ar - br) * dir;
            }
            case "current":
                return (calculateCurrentValue(a) - calculateCurrentValue(b)) * dir; // fallback
            default:
                return 0;
        }
    };
    return list.sort(cmp);
}
const STRESS_COLS = ["Asset", "Date", "Change"];
const STRESS_KEYS = ["name", "date", "amount"];
let stressSort = { key: "date", dir: "asc" };
let stressSampleEvents = [];
function buildStressHeader() {
    if (!$("stressEventsTableHeader"))
        return;
    const headHtml = STRESS_COLS.map((h, idx) => {
        const key = STRESS_KEYS[idx];
        const isActive = stressSort.key === key;
        const arrow = isActive ? (stressSort.dir === "asc" ? "▲" : "▼") : "";
        const inner = `<div class="flex items-center gap-1 whitespace-nowrap"><span>${h}</span><span class="sort-arrow">${arrow}</span></div>`;
        return `<th class="table-header cursor-pointer select-none" data-sort="${key}">${inner}</th>`;
    }).join("");
    $("stressEventsTableHeader").innerHTML = `<tr>${headHtml}</tr>`;
}
function sortStressEventsForView(list) {
    const dir = stressSort.dir === "desc" ? -1 : 1;
    const cmp = (a, b) => {
        switch (stressSort.key) {
            case "name":
                return ((a.name || "").localeCompare(b.name || "", undefined, {
                    sensitivity: "base",
                }) * dir);
            case "date":
                return ((a.date || 0) - (b.date || 0)) * dir;
            case "amount":
                return ((a.amount || 0) - (b.amount || 0)) * dir;
            default:
                return 0;
        }
    };
    return list.sort(cmp);
}
function renderStressEvents() {
    const body = $("stressEventsTableBody");
    if (!body)
        return;
    const sorted = sortStressEventsForView([...stressSampleEvents]);
    const rows = sorted
        .map((ev) => `
      <tr>
        <td class="px-6 py-4 whitespace-nowrap">${ev.name}</td>
        <td class="px-6 py-4 whitespace-nowrap">${fmtDate(new Date(ev.date))}</td>
        <td class="px-6 py-4 whitespace-nowrap">${ev.amount.toFixed(1)}%</td>
      </tr>`)
        .join("") ||
        `<tr><td colspan="3" class="px-6 py-4 text-sm text-gray-500 dark:text-gray-300">No random events</td></tr>`;
    body.innerHTML = rows;
}

// Generated from src/ts/charts/common.ts. Do not edit here.
"use strict";
// Charts: helpers
const growthColours = ["#9ba9bc", "#41e2ac", "#62c6ff"];
const compactPounds = new Intl.NumberFormat("en-GB", {
    style: "currency", currency: "GBP", notation: "compact", maximumSignificantDigits: 4,
});
const shortMoney = value => compactPounds.format(value).toLowerCase();
const portfolioIcons = [
    ["Auto", "wand-magic-sparkles"],
    ["Pension", "umbrella", /pension|sipp|retirement/i],
    ["Investing", "chart-line", /stock|share|invest|\betf\b|fund/i],
    ["Bonds", "ticket", /bond|ns&i/i],
    ["Property", "house", /property|house|flat|home/i],
    ["Savings", "piggy-bank", /saving|saver|isa\b|deposit/i],
    ["Cash", "wallet", /cash|current account/i],
    ["Bank", "building-columns"],
];
function resolvePortfolioIcon(name, choice) {
    // Only use classes from our own list, including for imported profiles.
    const manual = portfolioIcons.find(([label]) => choice === label && label !== "Auto");
    return manual || portfolioIcons.find(([, , match]) => match?.test(name)) || portfolioIcons.at(-1);
}
function setupIconPicker(field, input, selected = "Auto") {
    if (!field || !input)
        return;
    const choice = portfolioIcons.some(([label]) => label === selected) ? selected : "Auto";
    const group = field.querySelector(".icon-choices");
    group.innerHTML = portfolioIcons.map(([label, icon]) => `
    <label><input type="radio" class="sr-only" name="portfolioIcon" value="${label}" ${label === choice ? "checked" : ""}>
      <span><i class="fa-solid fa-${icon}" aria-hidden="true"></i>${label}</span>
    </label>`).join("");
    const preview = () => {
        const pick = group.querySelector(":checked").value;
        const [label, icon] = resolvePortfolioIcon(input.value, pick);
        field.querySelector(".icon-preview").innerHTML = `<i class="fa-solid fa-${icon}" aria-hidden="true"></i>
      ${pick === "Auto" ? "Automatic icon" : "Selected icon"} · ${label}`;
    };
    on(group, "change", preview);
    on(input, "input", preview);
    on(field.closest("form"), "reset", () => queueMicrotask(preview));
    preview();
}
const getOrCreateLegendList = (chart, id) => {
    const legendContainer = document.getElementById(id);
    if (!legendContainer)
        return null;
    let listContainer = legendContainer.querySelector("ul");
    if (!listContainer) {
        listContainer = document.createElement("ul");
        listContainer.className = "chart-html-legend-list";
        legendContainer.appendChild(listContainer);
    }
    return listContainer;
};
const HtmlLegend = {
    id: "htmlLegend",
    afterUpdate(chart, _args, options) {
        if (options.containerID === "assetBreakdownLegend") {
            document.querySelectorAll("#assetBreakdownLegend button").forEach((button, i) => {
                button.setAttribute("aria-pressed", String(chart.getDataVisibility(i)));
            });
            return;
        }
        const listContainer = getOrCreateLegendList(chart, options.containerID);
        if (!listContainer)
            return;
        while (listContainer.firstChild) {
            listContainer.firstChild.remove();
        }
        const items = chart.options.plugins.legend.labels.generateLabels(chart);
        items.forEach((item) => {
            const listItem = document.createElement("li");
            listItem.className = "chart-html-legend-item";
            listItem.onclick = () => {
                if (chart.config.type === "pie" || chart.config.type === "doughnut") {
                    chart.toggleDataVisibility(item.index);
                }
                else {
                    chart.setDatasetVisibility(item.datasetIndex, !chart.isDatasetVisible(item.datasetIndex));
                }
                chart.update();
            };
            const colorBox = document.createElement("span");
            colorBox.className = "chart-html-legend-swatch";
            colorBox.style.background = item.fillStyle;
            colorBox.style.borderColor = item.strokeStyle;
            colorBox.style.borderWidth = `${item.lineWidth}px`;
            const textContainer = document.createElement("span");
            textContainer.className = "chart-html-legend-label";
            if (item.hidden)
                textContainer.classList.add("is-hidden");
            textContainer.appendChild(document.createTextNode(item.text));
            listItem.appendChild(colorBox);
            listItem.appendChild(textContainer);
            listContainer.appendChild(listItem);
        });
    },
};
// A restored canvas can lose its transform while retaining its full pixel
// dimensions. Chart.js then skips rescaling because the size hasn't changed.
const ChartPixelScale = {
    id: "chartPixelScale",
    beforeDraw(chart) {
        const ratio = chart.currentDevicePixelRatio;
        chart.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    },
};
// Plugin to add extra spacing beneath the legend (push chart down)
const LegendPad = {
    id: "legendPad",
    beforeInit(chart, _args, opts) {
        const lg = chart?.legend;
        if (!lg || !lg.fit)
            return;
        const extra = opts && typeof opts.extra === "number" ? opts.extra : 24;
        const originalFit = lg.fit;
        lg.fit = function fit() {
            originalFit.bind(lg)();
            this.height += extra;
        };
    },
};
const baseLineOpts = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { bottom: 24 } },
    scales: {
        y: { ticks: { callback: (v) => fmtCurrency(v) } },
        x: {
            type: "time",
            time: { unit: "year", tooltipFormat: "MMM yyyy" },
        },
    },
    elements: { point: { radius: 1, hoverRadius: 5, hitRadius: 6 } },
    plugins: {
        legend: {
            padding: 40,
            labels: { padding: 20 },
            onHover: (e) => {
                try {
                    if (e?.native?.target)
                        e.native.target.style.cursor = "pointer";
                }
                catch (_) { }
            },
            onLeave: (e) => {
                try {
                    if (e?.native?.target)
                        e.native.target.style.cursor = "default";
                }
                catch (_) { }
            },
        },
        legendPad: { extra: 28 },
        zoom: {
            pan: { enabled: true, mode: "x" },
            zoom: {
                wheel: { enabled: true },
                pinch: { enabled: true },
                mode: "x",
            },
        },
        tooltip: {
            bodyFont: { size: 11 },
            titleFont: { size: 12 },
            callbacks: {
                label: (c) => `${c.dataset.label}: ${fmtCurrency(c.raw.y)}`,
            },
        },
    },
};
const getActiveTooltipElements = (chart) => {
    if (!chart?.tooltip)
        return [];
    if (typeof chart.tooltip.getActiveElements === "function") {
        return chart.tooltip.getActiveElements();
    }
    return chart.tooltip._active || [];
};
const clearChartTooltip = (chart) => {
    if (!chart?.tooltip)
        return;
    try {
        if (typeof chart.tooltip.setActiveElements === "function") {
            chart.tooltip.setActiveElements([], { x: 0, y: 0 });
        }
        else {
            chart.tooltip._active = [];
        }
        chart.update();
    }
    catch (_) { }
};
const attachMobileTooltipDismiss = (chart, canvas) => {
    if (!chart || !canvas)
        return;
    if (canvas._wtTooltipDismiss) {
        canvas.removeEventListener("pointerdown", canvas._wtTooltipDismiss);
    }
    if (canvas._wtTooltipLeave) {
        canvas.removeEventListener("pointerleave", canvas._wtTooltipLeave);
    }
    const handler = (event) => {
        const active = getActiveTooltipElements(chart);
        if (!active.length)
            return;
        const elements = chart.getElementsAtEventForMode(event, "nearest", { intersect: true }, true);
        const samePoint = active.length === 1 &&
            elements.length === 1 &&
            active[0].datasetIndex === elements[0].datasetIndex &&
            active[0].index === elements[0].index;
        if (samePoint || elements.length === 0) {
            clearChartTooltip(chart);
        }
    };
    const leaveHandler = () => {
        if (!getActiveTooltipElements(chart).length)
            return;
        clearChartTooltip(chart);
    };
    canvas.addEventListener("pointerdown", handler, { passive: true });
    canvas.addEventListener("pointerleave", leaveHandler);
    canvas._wtTooltipDismiss = handler;
    canvas._wtTooltipLeave = leaveHandler;
};
const updateChartContainers = () => {
    const containers = document.querySelectorAll(".chart-container");
    if (!containers.length)
        return;
    const targetHeight = Math.min(600, Math.max(300, window.innerHeight * 0.65));
    const padding = window.innerWidth < 640 ? "8px 0" : "12px 0";
    containers.forEach((container) => {
        if (container.matches(".allocation-ring, .forecast-plot"))
            return;
        container.style.height = `${targetHeight}px`;
        container.style.padding = padding;
    });
};
const ensureChart = (ref, ctx, cfg) => {
    if (ref?.ctx?.canvas === ctx.canvas) {
        ref.config.data = cfg.data;
        ref.config.options = cfg.options;
        ref.update();
        return ref;
    }
    ref?.destroy();
    return new Chart(ctx, cfg);
};
// A required sale price must meet the target even at the displayed 0.01p tick.
function minimumSalePrice(pence) {
    const ticks = pence * 100;
    return (Math.ceil(ticks - 4 * Number.EPSILON * ticks) / 100).toFixed(2);
}
const pieTooltip = (context) => {
    const total = context.chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
    const pct = (total ? (context.raw / total) * 100 : 0).toFixed(2);
    return `${context.label}: ${fmtCurrency(context.raw)} (${pct}%)`;
};
function onForecastGesture({ chart }) {
    document.querySelector('.forecast-ranges [aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    adaptChartToZoom(chart);
}
function adaptChartToZoom(chart) {
    // Derive range from current x-scale; prefer options min/max which the
    // zoom plugin updates, then fall back to computed scale bounds.
    const sx = chart.scales.x;
    let min = chart.options?.scales?.x?.min ?? sx.min;
    let max = chart.options?.scales?.x?.max ?? sx.max;
    const range = max - min;
    const twoYears = 2 * 365.25 * 24 * 60 * 60 * 1000, fiveYears = 5 * 365.25 * 24 * 60 * 60 * 1000;
    chart.options.scales.x.time.unit =
        range <= twoYears ? "month" : range <= fiveYears ? "quarter" : "year";
    // Leave the paths clean when zoomed out, but keep every point tappable.
    chart.data.datasets.slice(0, 3).forEach(dataset => {
        dataset.pointRadius = range <= twoYears ? 2 : 0;
    });
    // Schedule a microtask update so we run outside the current plugin tick
    // and ensure the new point sizes render immediately without animation.
    (typeof requestAnimationFrame === "function"
        ? requestAnimationFrame
        : (fn) => setTimeout(fn, 0))(() => {
        try {
            chart.update("none");
        }
        catch (_) { }
    });
}
function updateChartTheme() {
    const isDark = document.documentElement.classList.contains("dark");
    const grid = isDark ? "#374151" : "#e5e7eb";
    const tick = isDark ? "#ffffff" : "#374151";
    const isMobile = window.innerWidth < 768;
    // Set global default text colour for tooltips/labels
    if (typeof Chart !== "undefined") {
        Chart.defaults.color = tick;
    }
    [
        wealthChart,
        snapshotChart,
        assetBreakdownChart,
        futurePortfolioChart,
    ].forEach((c) => {
        if (!c)
            return;
        const { scales, plugins } = c.options;
        if (scales?.x) {
            scales.x.grid.color = grid;
            scales.x.ticks.color = tick;
        }
        if (scales?.y) {
            scales.y.grid.color = grid;
            scales.y.ticks.color = tick;
        }
        if (plugins?.legend) {
            plugins.legend.padding = isMobile ? 8 : (plugins.legend.padding ?? 40);
            if (plugins.legend.labels) {
                plugins.legend.labels.color = tick;
                plugins.legend.labels.padding = isMobile
                    ? 6
                    : (plugins.legend.labels.padding ?? 30);
            }
        }
        if (c !== wealthChart && c !== assetBreakdownChart && c.options?.layout?.padding) {
            c.options.layout.padding.top = isMobile
                ? 16
                : (c.options.layout.padding.top ?? 56);
        }
        // Ensure point outlines match series colour in both themes
        if (c.data?.datasets) {
            c.data.datasets.forEach((d) => {
                if (!d?.label)
                    return;
                if (d.label.includes("Goal") || d.label.includes("Baseline"))
                    return;
                if (d.borderColor)
                    d.pointBorderColor = d.borderColor;
                d.pointBorderWidth = 2;
            });
        }
        c.update();
    });
}

// Generated from src/ts/ui/theme.ts. Do not edit here.
"use strict";
function applyThemeChoice(val, { persistChoice = true } = {}) {
    currentThemeChoice = sanitizeThemeChoice(val);
    const root = document.documentElement;
    ["theme-inverted", "theme-glass"].forEach((cls) => root.classList.remove(cls));
    if (currentThemeChoice === "inverted")
        root.classList.add("theme-inverted");
    if (currentThemeChoice === "glass")
        root.classList.add("theme-glass");
    const select = document.getElementById("themeSelect");
    if (select && select.value !== currentThemeChoice)
        select.value = currentThemeChoice;
    if (activeProfile)
        activeProfile.themeChoice = currentThemeChoice;
    if (persistChoice) {
        try {
            localStorage.setItem(LS.themeChoice, currentThemeChoice);
        }
        catch (_) { }
        if (activeProfile)
            persist();
    }
    // Refresh charts for any spacing/colour changes
    try {
        updateChartTheme();
    }
    catch (_) { }
}
function applyDarkMode(enabled, { persistChoice = true, withTransition = false } = {}) {
    isDarkMode = !!enabled;
    const root = document.documentElement;
    if (withTransition)
        root.classList.add("theme-transition");
    root.classList.toggle("dark", isDarkMode);
    if (withTransition) {
        setTimeout(() => root.classList.remove("theme-transition"), 500);
    }
    else {
        root.classList.remove("theme-transition");
    }
    if (typeof Chart !== "undefined") {
        Chart.defaults.color = isDarkMode ? "#ffffff" : "#374151";
    }
    try {
        updateChartTheme();
    }
    catch (_) { }
    const toggle = document.getElementById("themeToggle");
    if (toggle && toggle.checked !== isDarkMode)
        toggle.checked = isDarkMode;
    if (activeProfile)
        activeProfile.darkMode = isDarkMode;
    if (persistChoice) {
        try {
            localStorage.setItem(LS.theme, isDarkMode ? "1" : "0");
        }
        catch (_) { }
        if (activeProfile)
            persist();
    }
}
function applyProfilePreferences(profile) {
    updateCurrencySymbols();
    const storedThemeChoice = localStorage.getItem(LS.themeChoice) || "default";
    const themePref = profile?.themeChoice != null && profile.themeChoice !== ""
        ? profile.themeChoice
        : storedThemeChoice;
    applyThemeChoice(themePref, { persistChoice: false });
    if (profile)
        profile.themeChoice = currentThemeChoice;
    const storedDarkRaw = localStorage.getItem(LS.theme);
    const darkPref = profile?.darkMode == null ? storedDarkRaw === "1" : !!profile.darkMode;
    applyDarkMode(darkPref, { persistChoice: false, withTransition: false });
    if (profile)
        profile.darkMode = isDarkMode;
    const storedNavPref = readStoredMobileNavSticky();
    const navPref = profile
        ? sanitizeMobileNavSticky(profile.mobileNavSticky, storedNavPref)
        : storedNavPref;
    applyMobileNavSticky(navPref, { persistChoice: false });
    if (profile)
        profile.mobileNavSticky = isMobileNavSticky;
}
// Passive income summary (based on expected returns)

// Generated from src/ts/calculations/retirement.ts. Do not edit here.
"use strict";
function annualIncomeAtBalance(value, detail, fallbackRate) {
    if (!detail)
        return value * (Number(fallbackRate) || 0) / 100;
    const beforeFee = detail.netRate + detail.annualFeeEffectiveRate;
    const charge = Math.max(0, value) * detail.annualFeeRate / 100;
    const fee = detail.annualFeeCap > 0 ? Math.min(charge, detail.annualFeeCap) : charge;
    return value * beforeFee / 100 - fee;
}
function updatePassiveIncome() {
    const card = $("passiveIncomeCard");
    if (!card)
        return;
    const hasAssets = assets.length > 0;
    card.hidden = !hasAssets;
    if (!hasAssets) {
        const message = $("passiveAssetSelectionMessage");
        if (message)
            message.classList.add("hidden");
        updateFireForecastCard();
        return;
    }
    const targetTs = getPassiveIncomeTargetDate();
    passiveIncomeAsOf = targetTs;
    const dateInput = $("passiveIncomeDate");
    if (dateInput) {
        const inputVal = toDateInputValue(targetTs);
        if (dateInput.value !== inputVal)
            dateInput.value = inputVal;
    }
    const eligibleAssets = getPassiveEligibleAssets();
    const eligibleIds = new Set(eligibleAssets.map((asset) => asset.dateAdded));
    let selectedIds;
    if (passiveAssetSelection === null) {
        selectedIds = eligibleIds;
    }
    else {
        selectedIds = new Set();
        passiveAssetSelection.forEach((id) => {
            if (eligibleIds.has(id))
                selectedIds.add(id);
        });
    }
    const consideredAssets = passiveAssetSelection === null
        ? eligibleAssets
        : eligibleAssets.filter((asset) => selectedIds.has(asset.dateAdded));
    const selectedCount = selectedIds.size;
    updatePassiveAssetSummary();
    updatePassiveAssetSelectionMessage(eligibleAssets.length, selectedCount);
    const set = (id, val) => {
        const el = $(id);
        if (el)
            el.textContent = fmtCurrency(val);
    };
    if (selectedCount === 0) {
        set("passiveDaily", 0);
        set("passiveWeekly", 0);
        set("passiveMonthly", 0);
        updateFireForecastCard();
        return;
    }
    const eventsByAsset = new Map();
    const activeEvents = scenarioEventsEnabled ? simEvents : [];
    activeEvents.forEach((ev) => {
        if (!ev || ev.assetId == null)
            return;
        if (!selectedIds.has(ev.assetId))
            return;
        if (!eventsByAsset.has(ev.assetId))
            eventsByAsset.set(ev.assetId, []);
        eventsByAsset.get(ev.assetId).push(ev);
    });
    eventsByAsset.forEach((list) => list.sort((a, b) => a.date - b.date));
    const nowTs = Date.now();
    let annualIncome = 0;
    const taxDetails = computeAssetTaxDetails();
    consideredAssets.forEach((asset) => {
        if (targetTs > finalCashDepositDate(asset))
            return;
        const valueAtDate = calculatePassiveAssetValueAt(asset, targetTs, eventsByAsset, nowTs);
        annualIncome += annualIncomeAtBalance(valueAtDate, taxDetails.projected.get(asset.dateAdded)?.base, asset.return);
    });
    const daily = annualIncome / 365.25;
    const weekly = annualIncome / 52;
    const monthly = annualIncome / 12;
    set("passiveDaily", daily || 0);
    set("passiveWeekly", weekly || 0);
    set("passiveMonthly", monthly || 0);
    updateFireForecastCard();
}
function updateFireFormInputs() {
    const amountInput = $("fireLivingExpenses");
    const freqSelect = $("fireExpensesFrequency");
    const rateInput = $("fireWithdrawalRate");
    const frequency = fireExpensesFrequency === "monthly" ? "monthly" : "annual";
    if (freqSelect)
        freqSelect.value = frequency;
    if (rateInput) {
        const rateVal = fireWithdrawalRate > 0 ? fireWithdrawalRate : 4;
        rateInput.value = Number(rateVal.toFixed(2)).toString();
        rateInput.disabled = false;
    }
    if (amountInput) {
        if (fireExpenses > 0) {
            const display = frequency === "monthly" ? fireExpenses / 12 : fireExpenses;
            amountInput.value = Number(display.toFixed(2)).toString();
        }
        else {
            amountInput.value = "";
        }
    }
}
function updateFireForecastInputs() {
    const amountInput = $("fireForecastLivingCosts");
    const freqSelect = $("fireForecastFrequency");
    const inflationInput = $("fireForecastInflation");
    const retireInput = $("fireForecastRetireDate");
    const frequency = fireForecastFrequency === "monthly" ? "monthly" : "annual";
    if (freqSelect)
        freqSelect.value = frequency;
    if (amountInput) {
        if (fireForecastCosts > 0) {
            const display = frequency === "monthly" ? fireForecastCosts / 12 : fireForecastCosts;
            amountInput.value = Number(display.toFixed(2)).toString();
        }
        else {
            amountInput.value = "";
        }
    }
    if (inflationInput) {
        const inflSource = fireForecastInflation != null ? fireForecastInflation : 0;
        const infl = Number(inflSource.toFixed(2));
        inflationInput.value = infl.toString();
    }
    if (retireInput) {
        if (fireForecastRetireDate && isFinite(fireForecastRetireDate)) {
            const d = new Date(fireForecastRetireDate);
            if (!Number.isNaN(d.getTime())) {
                retireInput.value = formatDateForInput(d);
            }
            else {
                retireInput.value = "";
            }
        }
        else {
            retireInput.value = "";
        }
    }
}
function updateFireForecastCard() {
    const card = $("fireForecastCard");
    if (!card)
        return;
    updateFireForecastInputs();
    const summaryEl = $("fireForecastSummary");
    const resultsEl = $("fireForecastResults");
    if (resultsEl)
        resultsEl.innerHTML = "";
    if (summaryEl)
        summaryEl.textContent = "";
    const passiveAssets = assets.filter((a) => a && a.includeInPassive !== false);
    if (passiveAssets.length === 0) {
        if (summaryEl)
            summaryEl.innerHTML =
                '<p class="text-sm text-gray-600 dark:text-gray-300">Mark at least one asset as providing passive income to project FIRE readiness.</p>';
        return;
    }
    if (!(fireForecastCosts > 0)) {
        if (summaryEl)
            summaryEl.innerHTML =
                '<p class="text-sm text-gray-600 dark:text-gray-300">Enter your living costs above and update the forecast to see when passive income could cover them.</p>';
        return;
    }
    const scenarios = buildForecastScenarios(null, {
        passiveOnly: true,
        includeBreakdown: true,
    });
    const labels = (scenarios && scenarios.labels) || [];
    const assetDetails = (scenarios && scenarios.assetDetails) || [];
    if (!labels.length || !assetDetails.length) {
        if (summaryEl)
            summaryEl.innerHTML =
                '<p class="text-sm text-gray-600 dark:text-gray-300">Add growth inputs for your passive income assets to model FIRE readiness.</p>';
        return;
    }
    const annualCost = fireForecastCosts;
    const inflationPct = Number(fireForecastInflation) || 0;
    const retireDate = fireForecastRetireDate && isFinite(fireForecastRetireDate)
        ? new Date(fireForecastRetireDate)
        : null;
    if (retireDate)
        retireDate.setHours(0, 0, 0, 0);
    let startIndex = 0;
    if (retireDate && retireDate.getTime() > startOfToday()) {
        startIndex = labels.findIndex((d) => d >= retireDate);
    }
    if (startIndex < 0)
        startIndex = labels.length;
    if (startIndex >= labels.length) {
        if (summaryEl)
            summaryEl.innerHTML =
                '<p class="text-sm text-gray-600 dark:text-gray-300">Your retirement start date is beyond the current forecast horizon. Extend your goal target year to project further.</p>';
        return;
    }
    const formatMonthYear = (date) => date
        ? date.toLocaleString("default", { month: "short", year: "numeric" })
        : "";
    const costDescriptor = fireForecastFrequency === "monthly"
        ? `${fmtCurrency(annualCost / 12)} per month (${fmtCurrency(annualCost)} per year)`
        : `${fmtCurrency(annualCost)} per year`;
    const inflLabel = inflationPct.toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    });
    const inflationText = inflationPct > 0
        ? `Inflation is applied at ${inflLabel}% per year (compounded monthly).`
        : `Inflation is set to 0%, so inflation-adjusted and no-inflation dates may match.`;
    const retireText = retireDate
        ? `Calculations begin from ${formatMonthYear(retireDate)}.`
        : `Calculations begin immediately.`;
    if (summaryEl)
        summaryEl.innerHTML = `<p>We project ${passiveAssets.length} passive income asset${passiveAssets.length === 1 ? "" : "s"} using your growth assumptions and compare their annual passive income to ${costDescriptor}. ${inflationText} ${retireText} Each scenario shows when income first covers your costs, plus the same calculation without inflation.</p>`;
    const inflationFactorText = (factor) => {
        if (!(factor > 0))
            return "unchanged from today";
        const delta = (factor - 1) * 100;
        if (Math.abs(delta) < 0.1)
            return "unchanged from today";
        const sign = delta >= 0 ? "+" : "";
        return `${sign}${delta.toFixed(1)}% vs today`;
    };
    const computeCoverage = (scenarioKey, rateKey) => {
        const result = { withInflation: null, withoutInflation: null };
        for (let i = startIndex; i < labels.length; i++) {
            const date = labels[i];
            const yearsAhead = i / 12;
            const inflationFactor = Math.pow(1 + inflationPct / 100, yearsAhead);
            let annualPassive = 0;
            assetDetails.forEach((detail) => {
                const values = detail[scenarioKey] || [];
                const rate = detail.annualRates?.[rateKey] ?? 0;
                const value = values[i] ?? 0;
                annualPassive += annualIncomeAtBalance(value, detail.tax?.[rateKey], rate);
            });
            if (!result.withoutInflation && moneyDifference(annualPassive, annualCost) >= 0) {
                result.withoutInflation = {
                    index: i,
                    date,
                    passive: annualPassive,
                    living: annualCost,
                    inflationFactor: 1,
                };
            }
            const adjustedCost = annualCost * inflationFactor;
            if (!result.withInflation && moneyDifference(annualPassive, adjustedCost) >= 0) {
                result.withInflation = {
                    index: i,
                    date,
                    passive: annualPassive,
                    living: adjustedCost,
                    inflationFactor,
                };
            }
            if (result.withInflation && result.withoutInflation)
                break;
        }
        return result;
    };
    const tooltips = {
        low: "Uses each asset's low growth rate.",
        base: "Uses each asset's expected growth rate.",
        high: "Uses each asset's high growth rate.",
    };
    const scenarioConfigs = [
        { key: "low", rate: "low", label: "Low Growth" },
        { key: "base", rate: "base", label: "Expected Growth" },
        { key: "high", rate: "high", label: "High Growth" },
    ];
    const cards = scenarioConfigs.map((cfg) => {
        const coverage = computeCoverage(cfg.key, cfg.rate);
        const withInfl = coverage.withInflation;
        const noInfl = coverage.withoutInflation;
        const formatCoverageHit = (hit) => {
            if (!hit)
                return '<span class="text-red-600">Not reached</span>';
            if (hit.index === 0) {
                return '<span class="text-green-500">Goal met now</span>';
            }
            return `<span class="text-green-500">${formatMonthYear(hit.date)}</span>`;
        };
        const withHit = formatCoverageHit(withInfl);
        const withoutHit = formatCoverageHit(noInfl);
        const withDetail = withInfl
            ? `Inflation-adjusted living costs: ${fmtCurrency(withInfl.living)} (${inflationFactorText(withInfl.inflationFactor)}). Passive income: ${fmtCurrency(withInfl.passive)} per year (~${fmtCurrency(withInfl.passive / 12)} per month).`
            : "Passive income stays below your inflation-adjusted living costs within this forecast horizon.";
        const withoutDetail = noInfl
            ? `Living costs today: ${fmtCurrency(noInfl.living)}. Passive income: ${fmtCurrency(noInfl.passive)} per year (~${fmtCurrency(noInfl.passive / 12)} per month).`
            : "Passive income also stays below today's living costs within this horizon.";
        let deltaLine = "";
        if (withInfl && noInfl && withInfl.date && noInfl.date) {
            const deltaMonths = withInfl.index - noInfl.index;
            if (deltaMonths > 0) {
                deltaLine = `<p class="text-xs text-gray-500 dark:text-gray-400 mt-2">Inflation delays coverage by about ${deltaMonths} month${deltaMonths === 1 ? "" : "s"}.</p>`;
            }
            else if (deltaMonths < 0) {
                const adv = Math.abs(deltaMonths);
                deltaLine = `<p class="text-xs text-gray-500 dark:text-gray-400 mt-2">Inflation brings coverage forward by about ${adv} month${adv === 1 ? "" : "s"}.</p>`;
            }
        }
        return `
      <div class="p-3 rounded-lg bg-gray-100 dark:bg-gray-700 text-left stat-box relative z-0 hover:z-50">
        <h5 class="font-bold text-gray-900 dark:text-gray-100 flex items-center justify-between">
          ${cfg.label}
          <span class="relative group inline-block align-middle cursor-help ml-2">
            <span class="text-gray-400">?</span>
            <span class="hidden group-hover:block absolute z-50 mt-2 w-64 p-3 rounded-lg shadow bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-200 text-xs">${tooltips[cfg.key]}</span>
          </span>
        </h5>
        <p class="text-sm mt-2">Inflation-adjusted: ${withHit}</p>
        <p class="text-xs text-gray-600 dark:text-gray-300 mt-1">${withDetail}</p>
        <p class="text-sm mt-3">No inflation: ${withoutHit}</p>
        <p class="text-xs text-gray-600 dark:text-gray-300 mt-1">${withoutDetail}</p>
        ${deltaLine}
      </div>
    `;
    });
    if (resultsEl)
        resultsEl.innerHTML = cards.join("\n");
}
// no-op: auto-SWR removed; user enters expected real return directly
function refreshFireProjection() {
    const resultEl = $("fireResult");
    if (!resultEl)
        return;
    if (!fireLastInputs) {
        resultEl.innerHTML =
            '<p class="text-sm text-gray-600 dark:text-gray-300">Enter your living costs to see your FIRE target.</p>';
        return;
    }
    const { annualExpenses, withdrawalRate } = fireLastInputs;
    if (!(annualExpenses > 0) || !(withdrawalRate > 0)) {
        resultEl.innerHTML =
            '<p class="text-sm text-gray-600 dark:text-gray-300">Enter your living costs to see your FIRE target.</p>';
        return;
    }
    // Simple FIRE number using a safe withdrawal rate (SWR)
    const r = withdrawalRate / 100;
    const fireNumber = annualExpenses / r;
    const netWorth = calculateNetWorth();
    const progressPct = fireNumber > 0 ? (netWorth / fireNumber) * 100 : 0;
    const clampedProgress = Math.min(100, Math.max(0, progressPct));
    const rateLabel = withdrawalRate.toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    });
    let rateFootnote = `Safe withdrawal rate: ${rateLabel}%`;
    const frequencyLabel = fireExpensesFrequency === "monthly" ? "monthly" : "annual";
    const progressLabel = netWorth >= fireNumber
        ? "You're already at or above your FIRE number."
        : `Progress: ${clampedProgress.toFixed(1)}% of your FIRE number.`;
    // Build a simple green progress bar
    const progressBar = `
    <div class="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3 overflow-hidden">
      <div class="bg-green-500 h-3" style="width: ${clampedProgress}%;"></div>
    </div>
  `;
    resultEl.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-3">
        <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Annual Living Costs</p>
        <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(annualExpenses)}</p>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">Entered as ${frequencyLabel} spending.</p>
      </div>
      <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-3">
        <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">FIRE Number</p>
        <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(fireNumber)}</p>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${rateFootnote}</p>
      </div>
      <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-3">
        <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Progress</p>
        <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${clampedProgress.toFixed(1)}%</p>
        <div class="mt-2">${progressBar}</div>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-2">${progressLabel}</p>
      </div>
    </div>
  `;
}
function renderProfileOptions() {
    const sel = $("profileSelect");
    if (sel) {
        sel.innerHTML = profiles
            .map((p) => `<option value="${p.id}">${p.name}</option>`)
            .join("");
        if (activeProfile)
            sel.value = activeProfile.id;
    }
    if (profilePickers.export) {
        populateProfilePickerOptions("export", profiles);
    }
}

// Generated from src/ts/services/profiles.ts. Do not edit here.
"use strict";
function switchProfile(id, { showFeedback = false } = {}) {
    saveCurrentProfile();
    activeProfile = profiles.find((p) => p.id == id);
    if (!activeProfile)
        return;
    assets = activeProfile.assets || [];
    incomes = activeProfile.incomes || [];
    expenses = activeProfile.expenses || [];
    liabilities = activeProfile.liabilities || [];
    snapshots = activeProfile.snapshots || [];
    simEvents = activeProfile.simEvents || [];
    goalValue = activeProfile.goalValue || 0;
    goalTargetDate = activeProfile.goalTargetDate || null;
    inflationRate =
        activeProfile.inflationRate != null ? activeProfile.inflationRate : 2.5;
    fireExpenses =
        activeProfile.fireExpenses != null ? activeProfile.fireExpenses : 0;
    fireExpensesFrequency =
        activeProfile.fireExpensesFrequency === "monthly" ? "monthly" : "annual";
    fireWithdrawalRate =
        activeProfile.fireWithdrawalRate > 0 ? activeProfile.fireWithdrawalRate : 4;
    fireProjectionYears =
        activeProfile.fireProjectionYears && activeProfile.fireProjectionYears > 0
            ? activeProfile.fireProjectionYears
            : 30;
    fireForecastCosts =
        activeProfile.fireForecastCosts != null
            ? activeProfile.fireForecastCosts
            : 0;
    fireForecastFrequency =
        activeProfile.fireForecastFrequency === "monthly" ? "monthly" : "annual";
    fireForecastInflation =
        activeProfile.fireForecastInflation >= 0
            ? activeProfile.fireForecastInflation
            : 2.5;
    fireForecastRetireDate =
        activeProfile.fireForecastRetireDate &&
            isFinite(activeProfile.fireForecastRetireDate)
            ? activeProfile.fireForecastRetireDate
            : null;
    // removed: fireUsePortfolioSWR
    fireLastInputs =
        fireExpenses > 0 && fireWithdrawalRate > 0
            ? { annualExpenses: fireExpenses, withdrawalRate: fireWithdrawalRate }
            : null;
    applyProfilePreferences(activeProfile);
    applyFirstTimeContentHidden(isFirstTimeContentHidden(activeProfile), {
        persistProfile: false,
    });
    $("goalValue").value = goalValue || "";
    $("goalYear").value = goalTargetDate
        ? new Date(goalTargetDate).getFullYear()
        : "";
    const inflEl = $("inflationRate");
    if (inflEl)
        inflEl.value = inflationRate;
    updateFireFormInputs();
    updateFireForecastInputs();
    updateGoalButton();
    normalizeData();
    loadPassiveAssetSelection(activeProfile);
    taxSettings = normalizeTaxSettings(activeProfile.taxSettings);
    activeProfile.taxSettings = taxSettings;
    invalidateTaxCache();
    updateTaxSettingsUI();
    renderAssets();
    renderIncomes();
    renderExpenses();
    renderLiabilities();
    renderEvents();
    renderSnapshots();
    updateWealthChart();
    updateInflationImpactCard();
    updateSnapshotChart();
    renderAssetBreakdownChart();
    updatePassiveIncome();
    updateFireForecastCard();
    updateEmptyStates();
    refreshFireProjection();
    persist();
    renderProfileOptions();
    if (showFeedback && activeProfile) {
        const name = (activeProfile.name || "").trim() || "Unnamed profile";
        showAlert(`Switched to profile ${name}`);
    }
}
function addProfile(name) {
    const id = Date.now();
    profiles.push({
        id,
        name: name || `Profile ${profiles.length + 1}`,
        assets: [],
        incomes: [],
        expenses: [],
        liabilities: [],
        snapshots: [],
        simEvents: [],
        goalValue: 0,
        goalTargetDate: null,
        fireExpenses: 0,
        fireExpensesFrequency: "annual",
        fireWithdrawalRate: 4,
        fireProjectionYears: 30,
        // removed: fireUsePortfolioSWR
        fireForecastCosts: 0,
        fireForecastFrequency: "annual",
        fireForecastInflation: 2.5,
        fireForecastRetireDate: null,
        taxSettings: normalizeTaxSettings(),
        themeChoice: currentThemeChoice,
        darkMode: isDarkMode,
        passiveIncomeAssetSelection: null,
        firstTimeContentHidden: isFirstTimeContentHidden(),
        mobileNavSticky: isMobileNavSticky,
        scenarioEventsEnabled: true,
    });
    if (profiles.length === 2 &&
        profiles[0].name === "Default" &&
        !profiles[0].assets.length &&
        !profiles[0].liabilities.length &&
        !profiles[0].snapshots.length &&
        !profiles[0].simEvents.length &&
        !profiles[0].goalValue &&
        !profiles[0].goalTargetDate) {
        profiles.splice(0, 1);
    }
    switchProfile(id);
}
function renameActiveProfile(name) {
    if (!activeProfile)
        return;
    activeProfile.name = name || activeProfile.name;
    persist();
    renderProfileOptions();
}
function deleteActiveProfile() {
    if (!activeProfile)
        return;
    const id = activeProfile.id;
    profiles = profiles.filter((p) => p.id !== id);
    activeProfile = null;
    if (profiles.length) {
        switchProfile(profiles[0].id);
    }
    else {
        assets = [];
        incomes = [];
        expenses = [];
        liabilities = [];
        snapshots = [];
        simEvents = [];
        scenarioEventsEnabled = true;
        goalValue = 0;
        goalTargetDate = null;
        fireExpenses = 0;
        fireExpensesFrequency = "annual";
        fireWithdrawalRate = 4;
        fireLastInputs = null;
        fireForecastCosts = 0;
        fireForecastFrequency = "annual";
        fireForecastInflation = 2.5;
        fireForecastRetireDate = null;
        passiveAssetSelection = null;
        $("goalYear").value = "";
        taxSettings = normalizeTaxSettings();
        updateTaxSettingsUI();
        invalidateTaxCache();
        $("goalValue").value = "";
        updateFireFormInputs();
        updateFireForecastInputs();
        updateGoalButton();
        renderAssets();
        renderIncomes();
        renderExpenses();
        renderLiabilities();
        renderEvents();
        renderSnapshots();
        updateWealthChart();
        updateSnapshotChart();
        renderAssetBreakdownChart();
        updatePassiveIncome();
        updateFireForecastCard();
        refreshFireProjection();
        updateEmptyStates();
        applyFirstTimeContentHidden(false, { persistProfile: false });
        persist();
        renderProfileOptions();
    }
}
// Empty states and gating UX for new users

// Generated from src/ts/ui/visibility.ts. Do not edit here.
"use strict";
function canRunStressTest() {
    return goalValue > 0 && goalTargetDate != null && assets.length > 0;
}
function updateEmptyStates() {
    const hasAssets = assets.length > 0;
    const hasIncome = incomes.length > 0;
    const hasExpenses = expenses.length > 0;
    const hasLiabs = liabilities.length > 0;
    const hasGoalData = goalValue > 0 || goalTargetDate;
    const hasGoal = goalValue > 0 && goalTargetDate;
    const canForecast = hasAssets || hasLiabs || hasIncome || hasExpenses;
    const goalInsightsAvailable = canForecast && hasGoal;
    const canStressTest = canRunStressTest();
    const hasAnyData = hasAssets ||
        hasIncome ||
        hasExpenses ||
        hasLiabs ||
        snapshots.length > 0 ||
        simEvents.length > 0 ||
        hasGoalData;
    const isFresh = !hasAnyData;
    const hasPortfolioInsights = hasAssets || hasIncome || hasExpenses || hasLiabs;
    // Save Snapshot gating
    const snapBtn = $("snapshotBtn");
    const snapHint = $("snapshotEmptyHint");
    if (snapBtn)
        snapBtn.disabled = !(hasAssets || hasLiabs);
    if (snapHint)
        snapHint.classList.toggle("hidden", hasAssets || hasLiabs);
    // Export gating
    const expBtn = $("exportBtn");
    const expHint = $("exportEmptyHint");
    if (expBtn)
        expBtn.disabled = !hasAnyData;
    if (expHint)
        expHint.classList.toggle("hidden", hasAnyData);
    // Events hint
    const evHint = $("eventsHint");
    if (evHint)
        evHint.classList.toggle("hidden", hasAssets || hasLiabs);
    // Hide full cards for brand-new users
    const ForecastCard = $("ForecastCard");
    const forecastGoalsCard = $("forecastGoalsCard");
    const forecastRecommendationsCard = $("forecastRecommendationsCard");
    if (ForecastCard)
        ForecastCard.hidden = !canForecast;
    if (forecastGoalsCard)
        forecastGoalsCard.hidden = !goalInsightsAvailable;
    if (forecastRecommendationsCard)
        forecastRecommendationsCard.hidden = !canForecast;
    const saveSnapCard = $("saveSnapshotCard");
    if (saveSnapCard)
        saveSnapCard.hidden = isFresh;
    if ($("newSnapshot"))
        $("newSnapshot").hidden = !hasAssets;
    const snapHistCard = $("snapshotHistoryCard");
    if (snapHistCard)
        snapHistCard.hidden = snapshots.length === 0;
    const progressCard = $("progressCheckCard");
    if (progressCard)
        progressCard.hidden = snapshots.length === 0 || !canForecast;
    const exportCard = $("exportCard");
    if (exportCard)
        exportCard.hidden = isFresh;
    const futurePortfolioCard = $("futurePortfolioCard");
    if (futurePortfolioCard)
        futurePortfolioCard.hidden = !hasAssets;
    const stressTestCard = $("StressTestCard");
    if (stressTestCard)
        stressTestCard.hidden = !canStressTest;
    if (!canStressTest) {
        const stressResult = $("stressTestResult");
        if (stressResult) {
            stressResult.className = "mt-4 text-sm";
            stressResult.innerHTML = "";
        }
    }
    const snapshotSection = $("snapshots");
    if (snapshotSection)
        snapshotSection.classList.toggle("hidden", isFresh);
    // Forecast navigation visibility
    const forecastBtn = document.querySelector('nav button[data-target="forecasts"]');
    if (forecastBtn) {
        const wasHidden = forecastBtn.classList.contains("hidden");
        forecastBtn.classList.toggle("hidden", !canForecast);
        if (canForecast && wasHidden) {
            forecastBtn.classList.add("fade-in");
            setTimeout(() => forecastBtn.classList.remove("fade-in"), 500);
        }
    }
    if (!canForecast && $("forecasts").classList.contains("active")) {
        navigateTo("data-entry");
    }
    // Portfolio navigation visibility
    const portfolioBtn = document.querySelector('nav button[data-target="portfolio-analysis"]');
    if (portfolioBtn) {
        const wasHidden = portfolioBtn.classList.contains("hidden");
        portfolioBtn.classList.toggle("hidden", !hasPortfolioInsights);
        if (hasPortfolioInsights && wasHidden) {
            portfolioBtn.classList.add("fade-in");
            setTimeout(() => portfolioBtn.classList.remove("fade-in"), 500);
        }
    }
    if (!hasPortfolioInsights &&
        $("portfolio-analysis").classList.contains("active")) {
        navigateTo("data-entry");
    }
    const snapshotsBtn = document.querySelector('nav button[data-target="snapshots"]');
    const hasSnapshotAccess = !isFresh;
    if (snapshotsBtn) {
        const wasHidden = snapshotsBtn.classList.contains("hidden");
        snapshotsBtn.classList.toggle("hidden", !hasSnapshotAccess);
        if (hasSnapshotAccess && wasHidden) {
            snapshotsBtn.classList.add("fade-in");
            setTimeout(() => snapshotsBtn.classList.remove("fade-in"), 500);
        }
    }
    if (!hasSnapshotAccess && $("snapshots").classList.contains("active")) {
        navigateTo("data-entry");
    }
}
function updateNetCashFlowCard() {
    const card = $("netCashFlowCard");
    if (!card)
        return;
    const valueEl = $("netCashFlowValue");
    const emptyEl = $("netCashFlowEmpty");
    const tableContainer = $("netCashFlowTableContainer");
    const tableBody = $("netCashFlowTableBody");
    const incomeTotalEl = $("netCashFlowIncomeTotal");
    const expenseTotalEl = $("netCashFlowExpenseTotal");
    const netTotalEl = $("netCashFlowNetTotal");
    const today = Date.now();
    const isActive = (item) => getStartDate(item) <= today;
    const applyNetCashFlowColor = (value) => {
        if (!valueEl)
            return;
        valueEl.classList.remove("text-green-600", "dark:text-green-400", "text-red-600", "dark:text-red-400", "text-gray-900", "dark:text-gray-100");
        if (value > 0) {
            valueEl.classList.add("text-green-600", "dark:text-green-400");
        }
        else if (value < 0) {
            valueEl.classList.add("text-red-600", "dark:text-red-400");
        }
        else {
            valueEl.classList.add("text-gray-900", "dark:text-gray-100");
        }
    };
    const incomeRows = incomes
        .filter(isActive)
        .map((inc) => ({
        name: inc.name || "Income",
        amount: monthlyFrom(inc.frequency, inc.amount || 0),
        type: "Income",
        isOutflow: false,
    }))
        .filter((row) => row.amount > 0);
    const expenseRows = expenses
        .filter(isActive)
        .map((exp) => ({
        name: exp.name || "Expense",
        amount: monthlyFrom(exp.frequency, exp.amount || 0),
        type: "Expense",
        isOutflow: true,
    }))
        .filter((row) => row.amount > 0);
    const repaymentRows = liabilities
        .filter(isActive)
        .map(loan => ({
        name: loan.name || "Liability",
        amount: Forecast.averageRepayment(loan, calculateCurrentLiability(loan, today), Forecast.elapsedMonths(getStartDate(loan), today)),
        type: "Loan repayment (monthly average)",
        isOutflow: true,
    }))
        .filter(row => row.amount > 0);
    const contributionRows = assets
        .filter((asset) => asset && asset.excludeNetCashflow !== true)
        .filter(asset => remainingDeposits(asset, today) > 0)
        .filter(isActive)
        .map((asset) => ({
        name: asset.name || "Contribution",
        amount: monthlyFrom(asset.frequency, asset.originalDeposit || 0),
        type: "Asset contribution",
        isOutflow: true,
    }))
        .filter((row) => row.amount > 0);
    const rows = [...incomeRows, ...expenseRows, ...repaymentRows, ...contributionRows].sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
    }));
    const incomeTotal = incomeRows.reduce((sum, row) => sum + row.amount, 0);
    const expenseTotal = [...expenseRows, ...repaymentRows, ...contributionRows].reduce((sum, row) => sum + row.amount, 0);
    const net = incomeTotal - expenseTotal;
    const setText = (el, value) => {
        if (el)
            el.textContent = fmtCurrency(value);
    };
    setText(valueEl, net);
    applyNetCashFlowColor(net);
    setText(incomeTotalEl, incomeTotal);
    setText(expenseTotalEl, -expenseTotal);
    setText(netTotalEl, net);
    if (!tableContainer || !tableBody || !emptyEl)
        return;
    const hasRows = rows.length > 0;
    emptyEl.classList.toggle("hidden", hasRows);
    tableContainer.classList.toggle("hidden", !hasRows);
    if (!hasRows) {
        tableBody.innerHTML = "";
        return;
    }
    tableBody.innerHTML = rows
        .map((row) => {
        const amountClass = row.isOutflow
            ? "text-red-600 dark:text-red-400"
            : "text-green-600 dark:text-green-400";
        const amountLabel = fmtCurrency(row.isOutflow ? -row.amount : row.amount);
        return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
  <td class="px-6 py-3 whitespace-nowrap">${row.name}</td>
  <td class="px-6 py-3 whitespace-nowrap">${row.type}</td>
  <td class="px-6 py-3 whitespace-nowrap text-right font-semibold ${amountClass}">${amountLabel}</td>
</tr>`;
    })
        .join("");
}

// Generated from src/ts/ui/tables.ts. Do not edit here.
"use strict";
// Rendering
function renderAssets() {
    const tableBody = $("assetTableBody");
    const tableContainer = tableBody.closest(".overflow-x-auto");
    tableContainer.hidden = assets.length === 0;
    const sorted = typeof sortAssetsForView === "function"
        ? sortAssetsForView([...assets])
        : [...assets].sort((a, b) => a.name.localeCompare(b.name));
    const taxSummary = computeAssetTaxDetails();
    const taxDetails = taxSummary.projected;
    tableBody.innerHTML = sorted
        .map((asset) => {
        const originalIndex = assets.findIndex((a) => a === asset);
        const currentValue = calculateCurrentValue(asset);
        const hasDeposit = asset.originalDeposit > 0 && asset.frequency !== "none";
        const depositText = (() => {
            if (!hasDeposit)
                return "-";
            if (asset.frequency) {
                const remaining = remainingDeposits(asset);
                const status = Number.isFinite(remaining)
                    ? remaining === 0 ? ", complete" : `, ${remaining} of ${normalizeDepositLimit(asset.depositLimit)} left`
                    : "";
                return `${fmtCurrency(asset.originalDeposit)} (${asset.frequency}${status})`;
            }
            return fmtCurrency(asset.originalDeposit);
        })();
        const explicitStart = toTimestamp(asset.explicitStartDate);
        let startCell = "-";
        if (explicitStart != null) {
            const startLabel = fmtDate(new Date(explicitStart));
            const isUpcoming = explicitStart > Date.now();
            startCell = isUpcoming
                ? `${startLabel}<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100">Upcoming</span>`
                : startLabel;
        }
        const passiveBadge = asset.includeInPassive !== false
            ? '<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100" title="Included in Current Passive Income Estimates">Passive Income</span>'
            : "";
        const detail = taxDetails.get(asset.dateAdded);
        const lowGross = getGrossRate(asset, "low");
        const baseGross = getGrossRate(asset, "base");
        const highGross = getGrossRate(asset, "high");
        const lowNet = detail?.low?.netRate ?? lowGross;
        const baseNet = detail?.base?.netRate ?? baseGross;
        const highNet = detail?.high?.netRate ?? highGross;
        const growthLines = '<span class="inline-flex items-center gap-4 whitespace-nowrap">' +
            `<span><span class="text-xs text-gray-500 dark:text-gray-400">Low:</span> ${formatGrossNetRate(lowGross, lowNet)}</span>` +
            `<span><span class="text-xs text-gray-500 dark:text-gray-400">Exp:</span> ${formatGrossNetRate(baseGross, baseNet)}</span>` +
            `<span><span class="text-xs text-gray-500 dark:text-gray-400">High:</span> ${formatGrossNetRate(highGross, highNet)}</span>` +
            "</span>";
        const taxInfo = describeAssetTax(asset);
        return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 select-none" data-long-press-action="edit-asset" data-index="${originalIndex}">
    <td class="px-6 py-3 whitespace-nowrap align-middle">${asset.name}${passiveBadge}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${startCell}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle font-semibold">${fmtCurrency(currentValue)}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${depositText}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${growthLines}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${taxInfo}</td>
    <td class="px-6 py-3 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
      <button data-action="edit-asset" data-index="${originalIndex}" class="btn-icon" title="Edit Asset">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
      </button>
      <button data-action="delete-asset" data-index="${originalIndex}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Asset">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
      </button>
    </td>
  </tr>`;
    })
        .join("");
    updateTotals();
    renderEventAssetOptions();
    renderTaxCalculatorOptions();
    renderStressAssetOptions();
    renderPassiveAssetPickerOptions();
    persist();
    updateWealthChart();
    renderAssetBreakdownChart();
    updatePassiveIncome();
    updateNetCashFlowCard();
    updateSnapshotComparisonCard();
}
function renderIncomes() {
    const tableBody = $("incomeTableBody");
    if (!tableBody)
        return;
    const tableContainer = tableBody.closest(".overflow-x-auto");
    if (tableContainer)
        tableContainer.hidden = incomes.length === 0;
    const sorted = [...incomes].sort((a, b) => (a?.name || "").localeCompare(b?.name || "", undefined, {
        sensitivity: "base",
    }));
    tableBody.innerHTML = sorted
        .map((inc) => {
        const idx = incomes.findIndex((i) => i === inc);
        const explicitStart = toTimestamp(inc.explicitStartDate);
        let startCell = "-";
        if (explicitStart != null) {
            const startLabel = fmtDate(new Date(explicitStart));
            const isUpcoming = explicitStart > Date.now();
            startCell = isUpcoming
                ? `${startLabel}<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100">Upcoming</span>`
                : startLabel;
        }
        const hasAmount = inc.amount > 0 && inc.frequency !== "none";
        const amountLabel = hasAmount
            ? `${fmtCurrency(inc.amount)} (${inc.frequency})`
            : fmtCurrency(inc.amount || 0);
        return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 select-none" data-long-press-action="edit-income" data-index="${idx}">
    <td class="px-6 py-3 whitespace-nowrap align-middle">${inc.name}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${startCell}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle font-semibold">${amountLabel}</td>
    <td class="px-6 py-3 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
      <button data-action="edit-income" data-index="${idx}" class="btn-icon" title="Edit Income">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
      </button>
      <button data-action="delete-income" data-index="${idx}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Income">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
      </button>
    </td>
  </tr>`;
    })
        .join("");
    persist();
    updateWealthChart();
    updateEmptyStates();
    updateNetCashFlowCard();
}
function renderExpenses() {
    const tableBody = $("expenseTableBody");
    if (!tableBody)
        return;
    const tableContainer = tableBody.closest(".overflow-x-auto");
    if (tableContainer)
        tableContainer.hidden = expenses.length === 0;
    const sorted = [...expenses].sort((a, b) => (a?.name || "").localeCompare(b?.name || "", undefined, {
        sensitivity: "base",
    }));
    tableBody.innerHTML = sorted
        .map((exp) => {
        const idx = expenses.findIndex((e) => e === exp);
        const explicitStart = toTimestamp(exp.explicitStartDate);
        let startCell = "-";
        if (explicitStart != null) {
            const startLabel = fmtDate(new Date(explicitStart));
            const isUpcoming = explicitStart > Date.now();
            startCell = isUpcoming
                ? `${startLabel}<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100">Upcoming</span>`
                : startLabel;
        }
        const hasAmount = exp.amount > 0 && exp.frequency !== "none";
        const amountLabel = hasAmount
            ? `${fmtCurrency(exp.amount)} (${exp.frequency})`
            : fmtCurrency(exp.amount || 0);
        return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 select-none" data-long-press-action="edit-expense" data-index="${idx}">
    <td class="px-6 py-3 whitespace-nowrap align-middle">${exp.name}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${startCell}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle font-semibold">${amountLabel}</td>
    <td class="px-6 py-3 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
      <button data-action="edit-expense" data-index="${idx}" class="btn-icon" title="Edit Expense">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
      </button>
      <button data-action="delete-expense" data-index="${idx}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Expense">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
      </button>
    </td>
  </tr>`;
    })
        .join("");
    persist();
    updateWealthChart();
    updateEmptyStates();
    updateNetCashFlowCard();
}
function renderEventAssetOptions(sel = $("eventAsset")) {
    if (!sel)
        return;
    const current = sel.value;
    const opts = [...assets].sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
    }));
    sel.innerHTML =
        '<option value="">None</option>' +
            opts
                .map((a) => `<option value="${a.dateAdded}">${a.name}</option>`)
                .join("");
    if (current)
        sel.value = current;
}
function renderTaxCalculatorOptions() {
    const select = $("taxAssetSelect");
    if (!select)
        return;
    const current = select.value;
    const opts = [...assets].sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
    }));
    const options = ['<option value="">Manual entry</option>'];
    opts.forEach((asset) => {
        options.push(`<option value="${asset.dateAdded}">${asset.name}</option>`);
    });
    select.innerHTML = options.join("");
    if (current)
        select.value = current;
    if (select.selectedIndex === -1)
        select.value = "";
    updateTaxCalculatorInputs();
}
function updateTaxCalculatorInputs() {
    const select = $("taxAssetSelect");
    const valueInput = $("taxAssetValue");
    const rateInput = $("taxAssetReturn");
    const treatmentSelect = $("taxAssetTreatment");
    const notice = $("taxCalculatorSourceNotice");
    if (!select || !valueInput || !rateInput || !treatmentSelect)
        return;
    const assetId = select.value;
    if (assetId) {
        const asset = assets.find((a) => String(a.dateAdded) === assetId);
        if (!asset) {
            select.value = "";
            updateTaxCalculatorInputs();
            return;
        }
        const currentValue = calculateCurrentValue(asset);
        valueInput.value = Number(currentValue.toFixed(2)).toString();
        const grossRate = getGrossRate(asset, "base");
        rateInput.value = Number(grossRate.toFixed(2)).toString();
        treatmentSelect.value = normalizeTaxTreatment(asset.taxTreatment);
        valueInput.readOnly = true;
        rateInput.readOnly = true;
        treatmentSelect.disabled = true;
        if (notice)
            notice.textContent =
                "Using the selected asset's current value and expected return. Allowances are shared across all taxable assets.";
        return;
    }
    valueInput.readOnly = false;
    rateInput.readOnly = false;
    treatmentSelect.disabled = false;
    if (notice)
        notice.textContent =
            "Manual scenario. The allowances above are applied entirely to this asset.";
}
function updateStressAssetsButtonLabel() {
    const btn = $("stressAssetsToggle");
    if (!btn)
        return;
    const total = assets.length;
    const selected = stressAssetIds.size;
    btn.textContent =
        selected === total ? "All Assets" : `${selected}/${total} Selected`;
}
function renderStressAssetOptions() {
    const menu = $("stressAssetsMenu");
    if (!menu)
        return;
    const currentIds = new Set(assets.map((a) => a.dateAdded));
    stressAssetIds.forEach((id) => {
        if (!currentIds.has(id))
            stressAssetIds.delete(id);
    });
    assets.forEach((a) => stressAssetIds.add(a.dateAdded));
    const opts = [...assets].sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
    }));
    menu.innerHTML = opts
        .map((a) => `<label class="flex items-center px-3 py-2"><input type="checkbox" data-id="${a.dateAdded}" class="mr-2" ${stressAssetIds.has(a.dateAdded) ? "checked" : ""}/><span>${a.name}</span></label>`)
        .join("");
    updateStressAssetsButtonLabel();
}
function renderLiabilities() {
    const tableBody = $("liabilityTableBody");
    if (!tableBody)
        return;
    const tableContainer = tableBody.closest(".overflow-x-auto");
    tableContainer.hidden = liabilities.length === 0;
    tableBody.innerHTML = liabilities
        .map((l, i) => {
        const hasPay = l.originalPayment > 0 && l.frequency !== "none";
        const payText = hasPay
            ? `${fmtCurrency(l.originalPayment)} (${l.frequency})`
            : "-";
        const currentValue = calculateCurrentLiability(l);
        const explicitStart = toTimestamp(l.explicitStartDate);
        let startCell = "-";
        if (explicitStart != null) {
            const startLabel = fmtDate(new Date(explicitStart));
            const isUpcoming = explicitStart > Date.now();
            startCell = isUpcoming
                ? `${startLabel}<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100">Upcoming</span>`
                : startLabel;
        }
        return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 select-none" data-long-press-action="edit-liability" data-index="${i}">
    <td class="px-6 py-4 whitespace-nowrap">${l.name}</td>
    <td class="px-6 py-4 whitespace-nowrap">${startCell}</td>
    <td class="px-6 py-4 whitespace-nowrap font-semibold">${fmtCurrency(currentValue)}</td>
    <td class="px-6 py-4 whitespace-nowrap">${payText}</td>
    <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
      <button data-action="edit-liability" data-index="${i}" class="btn-icon" title="Edit Liability">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
      </button>
      <button data-action="delete-liability" data-index="${i}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Liability">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
      </button>
    </td>
  </tr>`;
    })
        .join("");
    updateTotals();
    persist();
    updateWealthChart();
}
function updateTotals() {
    const totalAssets = assets.reduce((sum, a) => sum + calculateCurrentValue(a), 0);
    const totalLiabs = liabilities.reduce((sum, l) => sum + calculateCurrentLiability(l), 0);
    const current = fmtCurrency(totalAssets - totalLiabs);
    const elWealthOld = $("totalWealth");
    if (elWealthOld)
        elWealthOld.textContent = current;
}
function updateScenarioEventsUI() {
    const toggle = $("scenarioEventsToggle");
    if (toggle)
        toggle.checked = !!scenarioEventsEnabled;
    const status = $("scenarioEventsStatus");
    if (status) {
        const baseClass = "text-xs font-medium mt-1 ";
        if (scenarioEventsEnabled) {
            status.className = baseClass + "text-green-600 dark:text-green-400";
            status.textContent = "Scenario Modelling events are enabled.";
        }
        else {
            status.className = baseClass + "text-amber-600 dark:text-amber-400";
            status.textContent = "Scenario Modelling events are paused.";
        }
    }
}
function applyScenarioEventsEnabled(enabled, { persistChoice = true, refresh = true } = {}) {
    const normalized = !!enabled;
    scenarioEventsEnabled = normalized;
    if (activeProfile)
        activeProfile.scenarioEventsEnabled = normalized;
    updateScenarioEventsUI();
    if (persistChoice)
        persist();
    if (refresh) {
        lastForecastScenarios = null;
        updateWealthChart();
        if (!(assets.length || liabilities.length)) {
            updateFuturePortfolioCard();
        }
        updatePassiveIncome();
    }
}
function renderEvents() {
    const body = $("eventTableBody");
    const container = body.closest(".overflow-x-auto");
    container.hidden = simEvents.length === 0;
    body.innerHTML = simEvents
        .map((ev, i) => {
        const assetName = assets.find((a) => a.dateAdded === ev.assetId)?.name || "-";
        const amt = ev.isPercent ? `${ev.amount}%` : fmtCurrency(ev.amount);
        return `
    <tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
      <td class="px-6 py-4 whitespace-nowrap">${ev.name}</td>
      <td class="px-6 py-4 whitespace-nowrap">${fmtDate(new Date(ev.date))}</td>
      <td class="px-6 py-4 whitespace-nowrap">${ev.assetId ? assetName : "-"}</td>
      <td class="px-6 py-4 whitespace-nowrap font-semibold">${amt}</td>
      <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
        <button data-action="edit-event" data-index="${i}" class="btn-icon" title="Edit Event">
          <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
        </button>
        <button data-action="delete-event" data-index="${i}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Event">
          <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
        </button>
      </td>
    </tr>`;
    })
        .join("");
    updateScenarioEventsUI();
    persist();
    updateWealthChart();
    updatePassiveIncome();
}

// Generated from src/ts/snapshots/history.ts. Do not edit here.
"use strict";
// Before netWorth was stored separately, the opening forecast point
// included outstanding debts. Later points are projections, not balances.
function snapshotNetWorth(record, date) {
    if (Number.isFinite(record.netWorth))
        return record.netWorth;
    for (const series of [record.forecast, record.expectedForecast]) {
        const opening = series?.[0];
        if (!Number.isFinite(opening?.value) || opening.date == null)
            continue;
        const start = new Date(opening.date);
        if (start <= date && start.getFullYear() === date.getFullYear() &&
            start.getMonth() === date.getMonth())
            return opening.value;
    }
    return null;
}
// Derive display values without rewriting saved snapshots or their indices.
function snapshotTimeline(records) {
    return records.map((record, index) => {
        const date = new Date(record.date);
        return { record, index, date, netWorth: snapshotNetWorth(record, date) };
    }).sort((a, b) => +a.date - +b.date);
}
function snapshotYear(timeline, year) {
    const rows = timeline.filter(({ date }) => date.getFullYear() === year ||
        (date.getFullYear() === year - 1 && date.getMonth() === 11));
    // Only the final December reading can serve as the opening balance.
    const comparable = valid => {
        const readings = rows.filter(valid);
        return readings.length >= 2 && readings.at(-1).date.getFullYear() === year;
    };
    const assetsOnly = !comparable(row => Number.isFinite(row.netWorth)) &&
        comparable(row => Number.isFinite(row.record.value));
    const latest = new Map();
    let firstCapture;
    for (const row of rows) {
        // Never subtract an asset total from a debt-adjusted balance.
        const value = assetsOnly ? row.record.value : row.netWorth;
        if (!Number.isFinite(value))
            continue;
        const month = row.date.getFullYear() === year ? row.date.getMonth() : -1;
        const reading = { value, date: row.date };
        if (month >= 0)
            firstCapture ??= reading;
        latest.set(month, reading);
    }
    const months = Array.from({ length: 12 }, (_, i) => latest.has(i) && latest.has(i - 1) ? moneyDifference(latest.get(i).value, latest.get(i - 1).value) : null);
    const indices = [...latest.keys()];
    const first = indices[0];
    const last = indices.at(-1);
    // A single month can still have several captures. Show their actual
    // dates for the total, without inventing a previous month's bar.
    const start = first === last ? firstCapture : latest.get(first);
    const end = latest.get(last);
    const opening = start?.value;
    const change = start && start !== end ? moneyDifference(end.value, opening) : null;
    return { months, first, last, opening, change, assetsOnly, start, end };
}
function renderSnapshotChanges(timeline) {
    const card = $("snapshotChanges");
    if (!card)
        return;
    const selector = $("changeYear");
    const years = [...new Set(timeline.filter(({ record, date, netWorth }) => (Number.isFinite(netWorth) || Number.isFinite(record.value)) && Number.isFinite(+date)).map(row => row.date.getFullYear()))].reverse();
    card.hidden = !years.length;
    if (!years.length)
        return;
    const selected = Number(selector.value);
    selector.replaceChildren(...years.map(year => new Option(String(year), String(year))));
    if (years.includes(selected))
        selector.value = selected;
    selector.onchange = () => {
        const year = Number(selector.value);
        const { months, first, last, opening, change, assetsOnly, start, end } = snapshotYear(timeline, year);
        const metric = assetsOnly ? "Asset change" : "Net worth change";
        $("changeTitle").textContent = metric;
        selector.setAttribute("aria-label", "Year for " + metric.toLowerCase());
        const period = i => new Date(year, i, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
        const total = $("changeTotal");
        total.textContent = change == null ? "—" : signedMoney(change);
        const percent = change != null && opening > 0
            ? ` · ${(change / opening).toLocaleString("en-GB", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" })}` : "";
        const dates = change == null ? "" : first === last
            ? `${fmtDate(start.date)} – ${fmtDate(end.date)}`
            : `${period(first)} – ${period(last)}`;
        $("changePeriod").textContent = change == null ? "Save another snapshot to compare balances."
            : dates + percent;
        const bars = $("changeBars");
        bars.hidden = !months.some(v => v != null);
        const max = Math.max(0.01, ...months.map(Math.abs));
        const note = $("changeNote");
        const explanation = assetsOnly ? "Comparing assets because earlier debt balances are unavailable. " : "";
        note.textContent = explanation + (bars.hidden ? "" : "Latest snapshot each month. Select a bar for details.");
        bars.innerHTML = months.map((v, i) => {
            const label = period(i) + (v == null ? " · No comparison" : " · " + signedMoney(v));
            const state = v == null ? "missing" : v < 0 ? "loss" : v > 0 ? "gain" : "flat";
            return `<button type="button" class="${state}" aria-label="${label}" title="${label}"
        style="--bar:${Math.abs(v) / max * 44}%"><span>${period(i)[0]}</span></button>`;
        }).join("");
        bars.onclick = event => {
            const button = event.target.closest("button");
            if (button)
                note.textContent = explanation + button.title;
        };
    };
    selector.onchange();
}
function renderSnapshots() {
    $("snapshotsHeader").style.display = snapshots.length > 0 ? "block" : "none";
    const timeline = snapshotTimeline(snapshots);
    renderSnapshotChanges(timeline);
    const visibleSnapshots = showAllSnapshots ? timeline : timeline.slice(-SNAPSHOT_DISPLAY_LIMIT);
    $("snapshotUl").innerHTML = visibleSnapshots.slice().reverse()
        .map(({ record: s, index: i, date, netWorth }, position) => {
        const previous = timeline[timeline.length - 2 - position];
        const hasNet = Number.isFinite(netWorth);
        const delta = hasNet && Number.isFinite(previous?.netWorth) ? moneyDifference(netWorth, previous.netWorth) : null;
        const title = document.createElement("span");
        title.textContent = s.name;
        return `
  <li class="snapshot-row">
      <div class="min-w-0 wrap-anywhere">
        <strong>${title.innerHTML}</strong>
        <small>${fmtDate(date)} · ${hasNet ? "Net worth" : "Assets"}</small>
        <span>${fmtCurrency(hasNet ? netWorth : s.value)}</span>
      </div>
      <div class="snapshot-tools">
        ${delta == null ? "" : `<span class="snapshot-delta ${delta < 0 ? "loss" : delta > 0 ? "gain" : ""}" title="Since previous snapshot">${signedMoney(delta)}</span>`}
        <button data-action="view-snapshot" data-index="${i}" class="hidden text-blue-500 hover:text-blue-700 sm:inline-block">View Details</button>
        <button data-action="rename-snapshot" data-index="${i}" class="hidden sm:inline-flex btn-icon text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200" title="Rename Snapshot">
          <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
        </button>
        <button data-action="delete-snapshot" data-index="${i}" class="hidden sm:inline-flex btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Snapshot">
          <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
        </button>
        <div class="relative ml-auto sm:hidden">
          <button
            type="button"
            class="btn btn-gray px-3 py-1.5 text-sm font-medium flex items-center gap-2"
            data-action="toggle-snapshot-actions"
            data-index="${i}"
            data-snapshot-toggle="${i}"
            aria-expanded="false"
          >
            <span class="sr-only">Actions</span>
            <i aria-hidden="true" class="fa-solid fa-ellipsis"></i>
          </button>
          <div
            class="hidden absolute right-0 mt-2 w-44 rounded-lg border border-gray-200 bg-white py-1 shadow-lg z-20 dark:border-gray-600 dark:bg-gray-700"
            data-snapshot-menu="${i}"
          >
            <button type="button" data-action="view-snapshot" data-index="${i}" class="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600">View Details</button>
            <button type="button" data-action="rename-snapshot" data-index="${i}" class="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600">Edit name</button>
            <button type="button" data-action="delete-snapshot" data-index="${i}" class="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-gray-600">Delete</button>
          </div>
        </div>
      </div>
  </li>`;
    })
        .join("");
    const snapshotSeeMore = $("snapshotSeeMore");
    if (snapshotSeeMore) {
        const hasMoreThanLimit = snapshots.length > SNAPSHOT_DISPLAY_LIMIT;
        snapshotSeeMore.classList.toggle("hidden", !hasMoreThanLimit);
        if (hasMoreThanLimit) {
            snapshotSeeMore.textContent = showAllSnapshots ? "Show less" : "See more";
        }
    }
    closeSnapshotActionMenus();
    updateSnapshotChart();
    renderProgressCheck();
    updateSnapshotComparisonCard();
}
function closeSnapshotActionMenus() {
    document
        .querySelectorAll("[data-snapshot-menu]")
        .forEach((menu) => menu.classList.add("hidden"));
    document
        .querySelectorAll("[data-snapshot-toggle]")
        .forEach((btn) => btn.setAttribute("aria-expanded", "false"));
}
function renderProgressCheck() {
    const card = $("progressCheckCard");
    const empty = $("progressCheckEmpty");
    const controls = $("progressCheckControls");
    const select = $("progressCheckSelect");
    const result = $("progressCheckResult");
    if (!card || !select || !result)
        return;
    if (snapshots.length === 0) {
        if (empty)
            empty.classList.remove("hidden");
        if (controls)
            controls.classList.add("hidden");
        select.innerHTML = "";
        progressCheckSelection = null;
        result.innerHTML =
            '<p class="text-sm text-gray-500 dark:text-gray-400">Take a snapshot to unlock forecast progress comparisons.</p>';
        return;
    }
    if (empty)
        empty.classList.add("hidden");
    if (controls)
        controls.classList.remove("hidden");
    const previousSelection = progressCheckSelection;
    const options = snapshots
        .map((s) => `<option value="${s.date}">${s.name} (${fmtDate(new Date(s.date))})</option>`)
        .join("");
    select.innerHTML = options;
    const hasPrev = previousSelection
        ? snapshots.some((s) => s.date === previousSelection)
        : false;
    const selectedValue = hasPrev
        ? previousSelection
        : snapshots[snapshots.length - 1].date;
    select.value = selectedValue;
    progressCheckSelection = selectedValue;
    select.onchange = (ev) => {
        progressCheckSelection = ev.target.value;
        updateProgressCheckResult();
    };
    updateProgressCheckResult();
}
function updateProgressCheckResult() {
    const select = $("progressCheckSelect");
    const result = $("progressCheckResult");
    if (!select || !result)
        return;
    if (snapshots.length === 0) {
        result.innerHTML =
            '<p class="text-sm text-gray-500 dark:text-gray-400">Take a snapshot to unlock forecast progress comparisons.</p>';
        return;
    }
    const selectedDate = select.value;
    const snapshot = snapshots.find((s) => s.date === selectedDate);
    if (!snapshot) {
        result.innerHTML =
            '<p class="text-sm text-gray-500 dark:text-gray-400">Select a snapshot to see how you compare with its saved expected projection.</p>';
        return;
    }
    const forecastSeries = snapshot.forecast || snapshot.expectedForecast;
    if (!Array.isArray(forecastSeries) || forecastSeries.length === 0) {
        result.innerHTML =
            '<p class="text-sm text-gray-500 dark:text-gray-400">This snapshot does not include saved projection data. Capture a new snapshot to compare expected progress.</p>';
        return;
    }
    const comparison = Forecast.snapshotAt(snapshot, new Date());
    if (!comparison) {
        result.textContent = "No saved forecast is available for this date.";
        return;
    }
    const { value: forecastValue, date: comparisonDate, expired, legacy } = comparison;
    if (expired) {
        result.textContent = `This forecast ended on ${fmtDate(comparisonDate)} at ${fmtCurrency(forecastValue)}. Take a new snapshot for a current projection.`;
        return;
    }
    const currentNetWorth = calculateNetWorth();
    const diff = moneyDifference(currentNetWorth, forecastValue);
    const tolerance = 1;
    const diffAbs = fmtCurrency(Math.abs(diff));
    const diffSigned = signedMoney(diff);
    const statusClass = diff > tolerance
        ? "text-green-600 dark:text-green-400"
        : diff < -tolerance
            ? "text-red-600 dark:text-red-400"
            : "text-blue-600 dark:text-blue-400";
    const statusText = diff > tolerance
        ? `You're ahead of this expected projection by ${diffAbs}.`
        : diff < -tolerance
            ? `You're behind this expected projection by ${diffAbs}.`
            : `You're tracking this expected projection closely (within ${diffAbs}).`;
    result.innerHTML = `
    <div class="space-y-3">
      <p class="text-sm text-gray-600 dark:text-gray-300">
        Saved projection from <strong>${snapshot.name}</strong> expected <span class="whitespace-nowrap">${fmtCurrency(forecastValue)}</span> by ${fmtDate(comparisonDate)}.
      </p>
      ${legacy ? '<p class="text-sm">This older snapshot only has monthly totals. The comparison uses the last saved point.</p>' : ""}
      <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Current Net Worth</p>
          <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(currentNetWorth)}</p>
        </div>
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">${legacy ? "Last saved projection" : "Projected by Now"}</p>
          <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(forecastValue)}</p>
        </div>
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Difference</p>
          <p class="text-lg font-semibold ${statusClass}">${diffSigned}</p>
          <p class="text-xs mt-1 ${statusClass}">${statusText}</p>
        </div>
      </div>
    </div>
  `;
}
// Compare the same rounded balances that the user sees, independently
// of the larger thresholds used to colour small changes neutrally.

// Generated from src/ts/snapshots/comparison.ts. Do not edit here.
"use strict";
function moneyDifference(current, previous) {
    return (Math.round(current * 100) - Math.round(previous * 100)) / 100;
}
function signedMoney(value) {
    return (value > 0 ? "+" : "") + fmtCurrency(value);
}
function summarizeSnapshotAssets(assetList) {
    const aggregate = new Map();
    if (Array.isArray(assetList)) {
        assetList.forEach((item) => {
            const name = (item?.name || "").trim();
            if (!name)
                return;
            const rawValue = Number(item?.value);
            const value = Number.isFinite(rawValue) ? rawValue : 0;
            aggregate.set(name, (aggregate.get(name) || 0) + value);
        });
    }
    const entries = Array.from(aggregate.entries()).map(([name, value]) => ({
        name,
        value,
    }));
    const total = entries.reduce((sum, entry) => sum + entry.value, 0);
    return { total, entries, map: aggregate };
}
function getSnapshotsAfter(dateValue) {
    if (!dateValue)
        return [];
    const baseTime = Date.parse(dateValue);
    if (!Number.isFinite(baseTime))
        return [];
    return snapshots
        .filter((s) => Date.parse(s.date) > baseTime)
        .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}
function updateSnapshotComparisonCard() {
    const card = $("snapshotComparisonCard");
    if (!card)
        return;
    const empty = $("snapshotComparisonEmpty");
    const controls = $("snapshotComparisonControls");
    const baseSelect = $("snapshotComparisonBase");
    const targetGroup = $("snapshotComparisonTargetGroup");
    const targetSelect = $("snapshotComparisonTarget");
    const modeSelect = $("snapshotComparisonMode");
    if (!snapshots.length) {
        if (empty)
            empty.classList.remove("hidden");
        if (controls)
            controls.classList.add("hidden");
        if (targetGroup)
            targetGroup.classList.add("hidden");
        snapshotComparisonState = {
            baseDate: null,
            mode: "current",
            targetDate: null,
        };
        if (modeSelect) {
            modeSelect.value = "current";
            modeSelect.disabled = true;
            const snapshotOption = modeSelect.querySelector('option[value="snapshot"]');
            if (snapshotOption)
                snapshotOption.disabled = true;
            modeSelect.onchange = null;
        }
        if (baseSelect)
            baseSelect.onchange = null;
        if (targetSelect)
            targetSelect.onchange = null;
        const result = $("snapshotComparisonResult");
        if (result)
            result.innerHTML = "";
        return;
    }
    if (empty)
        empty.classList.add("hidden");
    if (controls)
        controls.classList.remove("hidden");
    if (baseSelect) {
        baseSelect.innerHTML = snapshots
            .map((s) => `<option value="${s.date}">${s.name} (${fmtDate(new Date(s.date))})</option>`)
            .join("");
    }
    if (!snapshotComparisonState.baseDate ||
        !snapshots.some((s) => s.date === snapshotComparisonState.baseDate)) {
        snapshotComparisonState.baseDate = snapshots[snapshots.length - 1].date;
    }
    const baseSnapshot = snapshots.find((s) => s.date === snapshotComparisonState.baseDate);
    if (baseSelect)
        baseSelect.value = snapshotComparisonState.baseDate;
    const laterSnapshots = getSnapshotsAfter(baseSnapshot?.date);
    if (snapshotComparisonState.mode === "snapshot" && !laterSnapshots.length) {
        snapshotComparisonState.mode = "current";
        snapshotComparisonState.targetDate = null;
    }
    if (modeSelect) {
        modeSelect.disabled = false;
        const snapshotOption = modeSelect.querySelector('option[value="snapshot"]');
        if (snapshotOption)
            snapshotOption.disabled = !laterSnapshots.length;
        if (snapshotComparisonState.mode === "snapshot" &&
            snapshotOption &&
            snapshotOption.disabled) {
            snapshotComparisonState.mode = "current";
        }
        modeSelect.value = snapshotComparisonState.mode;
        modeSelect.onchange = (ev) => {
            const nextMode = ev.target.value === "snapshot" ? "snapshot" : "current";
            snapshotComparisonState.mode = nextMode;
            if (nextMode === "snapshot" && !laterSnapshots.length) {
                snapshotComparisonState.mode = "current";
            }
            if (snapshotComparisonState.mode !== "snapshot") {
                snapshotComparisonState.targetDate = null;
            }
            updateSnapshotComparisonCard();
            renderSnapshotComparisonResult();
        };
    }
    if (snapshotComparisonState.mode === "snapshot" &&
        !laterSnapshots.some((s) => s.date === snapshotComparisonState.targetDate)) {
        snapshotComparisonState.targetDate = laterSnapshots[0]?.date || null;
    }
    if (targetSelect) {
        targetSelect.innerHTML = laterSnapshots
            .map((s) => `<option value="${s.date}">${s.name} (${fmtDate(new Date(s.date))})</option>`)
            .join("");
        if (snapshotComparisonState.targetDate) {
            targetSelect.value = snapshotComparisonState.targetDate;
        }
        else if (laterSnapshots.length) {
            targetSelect.value = laterSnapshots[0].date;
            snapshotComparisonState.targetDate = laterSnapshots[0].date;
        }
        else {
            targetSelect.value = "";
        }
        targetSelect.onchange = (ev) => {
            snapshotComparisonState.targetDate = ev.target.value || null;
            renderSnapshotComparisonResult();
        };
    }
    if (targetGroup) {
        targetGroup.classList.toggle("hidden", snapshotComparisonState.mode !== "snapshot" || !laterSnapshots.length);
    }
    if (baseSelect) {
        baseSelect.onchange = (ev) => {
            snapshotComparisonState.baseDate = ev.target.value;
            updateSnapshotComparisonCard();
            renderSnapshotComparisonResult();
        };
    }
    renderSnapshotComparisonResult();
}
function renderSnapshotComparisonResult() {
    const result = $("snapshotComparisonResult");
    if (!result)
        return;
    if (!snapshots.length) {
        result.innerHTML = "";
        return;
    }
    const baseSnapshot = snapshots.find((s) => s.date === snapshotComparisonState.baseDate) ||
        snapshots[snapshots.length - 1];
    if (!baseSnapshot) {
        result.innerHTML =
            '<p class="text-sm text-gray-500 dark:text-gray-400">Select a snapshot to begin comparing.</p>';
        return;
    }
    const baseSummary = summarizeSnapshotAssets(baseSnapshot.assets);
    let comparisonSummary;
    let comparisonLabel;
    let comparisonDateLabel;
    let comparisonSource = snapshotComparisonState.mode;
    if (snapshotComparisonState.mode === "snapshot") {
        const targetSnapshot = snapshots.find((s) => s.date === snapshotComparisonState.targetDate);
        if (targetSnapshot) {
            comparisonSummary = summarizeSnapshotAssets(targetSnapshot.assets);
            comparisonLabel = targetSnapshot.name;
            comparisonDateLabel = fmtDate(new Date(targetSnapshot.date));
        }
        else {
            comparisonSource = "current";
        }
    }
    if (!comparisonSummary) {
        comparisonSummary = summarizeSnapshotAssets(assets.map((a) => ({
            name: a.name,
            value: calculateCurrentValue(a),
        })));
        comparisonLabel = "Current portfolio";
        comparisonDateLabel = fmtDate(new Date());
        comparisonSource = "current";
    }
    const baseDateLabel = fmtDate(new Date(baseSnapshot.date));
    const totalChange = moneyDifference(comparisonSummary.total, baseSummary.total);
    const changeClass = totalChange > 1
        ? "text-green-600 dark:text-green-400"
        : totalChange < -1
            ? "text-red-600 dark:text-red-400"
            : "text-blue-600 dark:text-blue-400";
    const changeLabel = signedMoney(totalChange);
    const pctChange = baseSummary.total > 0 ? (totalChange / baseSummary.total) * 100 : null;
    const pctLabel = pctChange == null ? "—" : fmtPercent(pctChange, { signed: true });
    const allNames = new Set([
        ...baseSummary.entries.map((entry) => entry.name),
        ...comparisonSummary.entries.map((entry) => entry.name),
    ]);
    const rows = Array.from(allNames)
        .map((name) => {
        const baseValue = baseSummary.map.get(name) || 0;
        const compareValue = comparisonSummary.map.get(name) || 0;
        if (Math.abs(baseValue) < 0.01 && Math.abs(compareValue) < 0.01)
            return null;
        const baseShare = baseSummary.total > 0 ? (baseValue / baseSummary.total) * 100 : 0;
        const compareShare = comparisonSummary.total > 0
            ? (compareValue / comparisonSummary.total) * 100
            : 0;
        const shareDiff = compareShare - baseShare;
        const shareDiffClass = shareDiff > 0.1
            ? "text-green-600 dark:text-green-400"
            : shareDiff < -0.1
                ? "text-red-600 dark:text-red-400"
                : "text-gray-600 dark:text-gray-300";
        const valueDiff = moneyDifference(compareValue, baseValue);
        const valueDiffClass = valueDiff > 1
            ? "text-green-600 dark:text-green-400"
            : valueDiff < -1
                ? "text-red-600 dark:text-red-400"
                : "text-gray-600 dark:text-gray-300";
        const shareChangeLabel = fmtPercent(shareDiff, { signed: true }).replace("%", " pp");
        const valueChangeLabel = signedMoney(valueDiff);
        return {
            name,
            baseValue,
            compareValue,
            baseValueLabel: fmtCurrency(baseValue),
            compareValueLabel: fmtCurrency(compareValue),
            baseShare,
            compareShare,
            shareDiff,
            shareDiffClass,
            shareChangeLabel,
            valueDiffClass,
            valueChangeLabel,
        };
    })
        .filter(Boolean)
        .sort((a, b) => {
        const shareDelta = Math.abs(b.shareDiff) - Math.abs(a.shareDiff);
        if (Math.abs(shareDelta) > 0.0001)
            return shareDelta;
        const valueDelta = Math.abs(b.compareValue - b.baseValue) -
            Math.abs(a.compareValue - a.baseValue);
        if (Math.abs(valueDelta) > 0.0001)
            return valueDelta;
        return a.name.localeCompare(b.name);
    });
    const tableSection = rows.length
        ? `<div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
          <thead class="bg-gray-200 dark:bg-gray-700">
            <tr>
              <th class="table-header">Asset</th>
              <th class="table-header">Base Portfolio %</th>
              <th class="table-header">Compared Portfolio %</th>
              <th class="table-header">Base Value</th>
              <th class="table-header">Compared Value</th>
              <th class="table-header">Allocation change (percentage points)</th>
              <th class="table-header">Value Change</th>
            </tr>
          </thead>
          <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700 text-sm text-gray-700 dark:text-gray-300">
            ${rows
            .map((row) => `
              <tr>
                <td class="px-6 py-3 whitespace-nowrap">${row.name}</td>
                <td class="px-6 py-3 whitespace-nowrap">${fmtPercent(row.baseShare)}</td>
                <td class="px-6 py-3 whitespace-nowrap">${fmtPercent(row.compareShare)}</td>
                <td class="px-6 py-3 whitespace-nowrap">${row.baseValueLabel}</td>
                <td class="px-6 py-3 whitespace-nowrap">${row.compareValueLabel}</td>
                <td class="px-6 py-3 whitespace-nowrap font-semibold ${row.shareDiffClass}">${row.shareChangeLabel}</td>
                <td class="px-6 py-3 whitespace-nowrap font-semibold ${row.valueDiffClass}">${row.valueChangeLabel}</td>
              </tr>
            `)
            .join("")}
          </tbody>
        </table>
      </div>`
        : '<p class="text-sm text-gray-500 dark:text-gray-400">Asset allocation details for this comparison are not available.</p>';
    const scenarioLabels = [
        { key: "low", label: "Low growth" },
        { key: "base", label: "Expected growth" },
        { key: "high", label: "High growth" },
    ];
    const baseGoalDates = baseSnapshot.goalAchievementDates &&
        typeof baseSnapshot.goalAchievementDates === "object"
        ? baseSnapshot.goalAchievementDates
        : {};
    const comparedGoalDates = comparisonSource === "snapshot"
        ? snapshots.find((s) => s.date === snapshotComparisonState.targetDate)
            ?.goalAchievementDates || {}
        : getCurrentGoalAchievementDates();
    const formatGoalDateLabel = (dateIso) => {
        if (!dateIso) {
            const targetYear = getGoalTargetYear();
            return targetYear ? `Not met by ${targetYear}` : "Not met in 30 years";
        }
        const parsed = new Date(dateIso);
        if (Number.isNaN(parsed.getTime()))
            return "Unavailable";
        return parsed.toLocaleString("default", { month: "short", year: "numeric" });
    };
    const goalDateImpactRows = scenarioLabels
        .map((scenario) => {
        const baseGoalDate = baseGoalDates[scenario.key] || null;
        const comparedGoalDate = comparedGoalDates[scenario.key] || null;
        const impact = describeGoalDateImpact(baseGoalDate, comparedGoalDate);
        return `
        <tr>
          <td class="px-6 py-3 whitespace-nowrap">${scenario.label}</td>
          <td class="px-6 py-3 whitespace-nowrap">${formatGoalDateLabel(baseGoalDate)}</td>
          <td class="px-6 py-3 whitespace-nowrap">${formatGoalDateLabel(comparedGoalDate)}</td>
          <td class="px-6 py-3 whitespace-nowrap font-semibold ${impact.impactClass}">${impact.impactLabel}</td>
        </tr>
      `;
    })
        .join("");
    const goalDateSection = goalValue > 0
        ? `<div class="space-y-2">
        <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Goal date impact</h5>
        <p class="text-xs text-gray-500 dark:text-gray-400">Shows how projected goal achievement timelines changed versus the selected snapshot baseline.</p>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
            <thead class="bg-gray-200 dark:bg-gray-700">
              <tr>
                <th class="table-header">Scenario</th>
                <th class="table-header">Snapshot date</th>
                <th class="table-header">Compared date</th>
                <th class="table-header">Impact</th>
              </tr>
            </thead>
            <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700 text-sm text-gray-700 dark:text-gray-300">
              ${goalDateImpactRows}
            </tbody>
          </table>
        </div>
      </div>`
        : "";
    const comparisonNote = comparisonSource === "current"
        ? "Comparing against your latest asset values."
        : "Comparing two saved snapshots.";
    result.innerHTML = `
    <div class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Snapshot</p>
          <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(baseSummary.total)}</p>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${baseSnapshot.name} - ${baseDateLabel}</p>
        </div>
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Compared</p>
          <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(comparisonSummary.total)}</p>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${comparisonLabel} - ${comparisonDateLabel}</p>
        </div>
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Change</p>
          <p class="text-lg font-semibold ${changeClass}">${changeLabel}</p>
          <p class="text-xs ${changeClass} mt-1">${pctLabel} change</p>
        </div>
      </div>
      ${tableSection}
      ${goalDateSection}
      <p class="text-xs text-gray-500 dark:text-gray-400">${comparisonNote}</p>
    </div>
  `;
}

// Generated from src/ts/charts/forecast.ts. Do not edit here.
"use strict";
function goalWindow(series) {
    const hits = series.map(values => goalValue > 0 ? values.findIndex(reachesGoal) : -1);
    const end = series[0].length - 1;
    const lastHit = Math.max(...hits);
    return { hits, end: lastHit < 0 ? end : Math.min(end, lastHit + 6) };
}
function visibleGoal(chart) {
    const index = chart.data.datasets.findIndex(dataset => dataset.label === "Wealth Goal");
    return index >= 0 && chart.isDatasetVisible(index) ? chart.data.datasets[index].data[0].y : null;
}
function forecastTick(value) {
    const target = visibleGoal(this.chart);
    // Keep the goal badge clear of nearby tick labels, even between ticks.
    if (target != null && Math.abs(value - target) * this.height < 20 * (this.max - this.min))
        return "";
    return shortMoney(value);
}
// Draw at the first actual forecast point meeting the goal. A deposit can
// take the balance above the line without ever equalling the target.
const GoalMarkers = {
    id: "goalMarkers",
    afterLayout(chart) {
        const label = $("forecastGoalLabel");
        const target = visibleGoal(chart);
        label.hidden = target == null;
        if (!label.hidden) {
            label.textContent = shortMoney(target) + " goal";
        }
    },
    afterDatasetsDraw(chart) {
        const { ctx, chartArea: area } = chart;
        // Chart.js paints its tooltip after datasets. Keep the badge on the
        // same canvas so only the part under the tooltip is covered.
        const target = visibleGoal(chart);
        if (target != null) {
            const y = chart.scales.y.getPixelForValue(target);
            const text = $("forecastGoalLabel").textContent;
            ctx.save();
            ctx.font = "700 12px " + Chart.defaults.font.family;
            ctx.textBaseline = "middle";
            ctx.textAlign = "left";
            ctx.beginPath();
            ctx.roundRect(0.5, y - 12.5, ctx.measureText(text).width + 17, 25, 7);
            ctx.fillStyle = "#302517";
            ctx.fill();
            ctx.strokeStyle = "#73532b";
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = "#f3c670";
            ctx.fillText(text, 9, y);
            ctx.restore();
        }
        chart.data.datasets.slice(0, 3).forEach((dataset, i) => {
            const idx = dataset.goalIndex;
            if (!(idx >= 0) || !chart.isDatasetVisible(i))
                return;
            const point = chart.getDatasetMeta(i).data[idx];
            if (!point || point.x < area.left || point.x > area.right)
                return;
            ctx.save();
            if (i === 1) {
                ctx.strokeStyle = dataset.borderColor;
                ctx.setLineDash([2, 4]);
                ctx.beginPath();
                ctx.moveTo(point.x, point.y);
                ctx.lineTo(point.x, area.bottom);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            ctx.fillStyle = dataset.borderColor;
            ctx.strokeStyle = "#101417";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(point.x, point.y, i === 1 ? 6 : 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });
    },
};
function renderForecastControls(labels, hits, end, current) {
    const overview = $("forecastOverview");
    if (!overview)
        return;
    const target = goalValue > 0;
    const expected = labels[hits[1]];
    const date = (d, month = "short") => d.toLocaleDateString("en-GB", { month, year: "numeric" });
    const progress = target ? Math.max(0, Math.min(100, current / goalValue * 100)) : 0;
    const months = expected ? (expected.getFullYear() - labels[0].getFullYear()) * 12
        + expected.getMonth() - labels[0].getMonth() : 0;
    const duration = [[Math.floor(months / 12), "year"], [months % 12, "month"]]
        .filter(([n]) => n).map(([n, unit]) => `${n} ${unit}${n === 1 ? "" : "s"}`).join(", ");
    const headline = !expected ? "Not reached" : hits[1] === 0 ? "Goal reached" : date(expected, "long");
    overview.innerHTML = target ? `
    <p>Expected to reach ${fmtCurrency(goalValue)}</p>
    <strong class="wealth-headline">${headline}</strong>
    <span class="wealth-accent">${duration ? duration + " from now" : expected ? "At the start of the forecast" : "By " + date(labels.at(-1))}</span>
    <progress max="100" value="${progress}" aria-label="Wealth goal progress"></progress>
    <div class="progress-caption"><span>${fmtCurrency(current)} today</span><span>${+progress.toFixed(1)}% of goal</span></div>`
        : `Current net worth<strong class="wealth-headline">${fmtCurrency(current)}</strong>`;
    const tabs = document.createElement("div");
    tabs.className = "forecast-ranges";
    const select = (button, index) => {
        for (const tab of tabs.children)
            tab.setAttribute("aria-pressed", String(tab === button));
        const x = wealthChart.options.scales.x;
        x.min = +labels[0];
        x.max = +labels[index];
        clearChartTooltip(wealthChart);
        adaptChartToZoom(wealthChart);
    };
    const ranges = [1, 3, 5, 10].filter(n => n * 12 < labels.length)
        .map(n => [n + "Y", n * 12]);
    ranges.push([target ? "Goal" : "All", end]);
    for (const [title, index] of ranges) {
        const tab = document.createElement("button");
        tab.type = "button";
        tab.textContent = title;
        tab.setAttribute("aria-pressed", String(title === ranges.at(-1)[0]));
        tab.onclick = () => select(tab, index);
        tabs.append(tab);
    }
    overview.append(tabs);
    const keys = $("forecastGoalsDates");
    const extras = $("forecastExtras");
    keys.replaceChildren();
    extras.replaceChildren();
    wealthChart.data.datasets.forEach((dataset, i) => {
        const button = document.createElement("button");
        button.type = "button";
        button.style.setProperty("--slice", dataset.borderColor);
        const label = ["Low growth", "Expected", "High growth"][i] || dataset.label;
        const hit = labels[hits[i]];
        button.innerHTML = `<span>${label}</span>`;
        if (i < 3 && target)
            button.innerHTML += `<strong>${hit ? date(hit) : "Not reached"}</strong>`;
        button.setAttribute("aria-pressed", String(wealthChart.isDatasetVisible?.(i) ?? true));
        button.onclick = () => {
            const visible = !wealthChart.isDatasetVisible(i);
            wealthChart.setDatasetVisibility(i, visible);
            button.setAttribute("aria-pressed", String(visible));
            wealthChart.update();
        };
        (i < 3 ? keys : extras).append(button);
    });
}
function updateWealthChart() {
    const hasData = assets.length > 0 || liabilities.length > 0 || incomes.length > 0;
    $("wealthChart").hidden = !hasData;
    $("wealthChartMessage").hidden = hasData;
    if (!hasData) {
        $("forecastGoalLabel").hidden = true;
        $("forecastOverview")?.replaceChildren();
        $("forecastGoalsDates")?.replaceChildren();
        $("forecastExtras")?.replaceChildren();
        wealthChart?.destroy();
        wealthChart = null;
        lastForecastScenarios = null;
        updateForecastRecommendationsCard();
        refreshFireProjection();
        return;
    }
    const { labels, base, low, high, currentBaseline, assetDetails } = buildForecastScenarios(null, { includeBreakdown: true });
    // The breakdown starts with one row per asset. Keep events, loans and cash
    // at the end without changing the shared forecast data.
    const tooltipRows = assetDetails.slice(0, assets.length).sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })).concat(assetDetails.slice(assets.length));
    const series = [low, base, high];
    const { hits, end } = goalWindow(series);
    const datasets = series.map((values, i) => ({
        label: ["Low Growth", "Expected Growth", "High Growth"][i],
        data: values.map((y, j) => ({ x: labels[j], y })),
        goalIndex: hits[i],
        borderColor: growthColours[i],
        backgroundColor: "rgba(49,213,162,0.15)",
        fill: i === 2 ? 0 : false,
        borderWidth: i === 1 ? 3 : 1.5,
        pointBackgroundColor: growthColours[i],
        pointRadius: 0,
        pointHoverRadius: 6,
        pointHitRadius: 14,
        tension: 0,
    }));
    if (currentBaseline !== 0) {
        datasets.push({
            label: "Current (Baseline)",
            hidden: true,
            data: labels.map((d) => ({ x: d, y: currentBaseline })),
            borderColor: "#6b7280",
            pointRadius: 0,
            borderDash: [2, 2],
            fill: false,
        });
    }
    if (goalValue > 0) {
        datasets.push({
            label: "Wealth Goal",
            data: labels.map((d) => ({ x: d, y: goalValue })),
            borderColor: "#e9b862",
            borderDash: [5, 4],
            borderWidth: 1.5,
            pointRadius: 0,
            fill: false,
        });
    }
    const config = {
        type: "line",
        data: { datasets },
        plugins: [GoalMarkers],
        options: {
            ...baseLineOpts,
            layout: { padding: { top: 10, right: 8 } },
            scales: {
                x: { ...baseLineOpts.scales.x, min: +labels[0], max: +labels[end],
                    time: { ...baseLineOpts.scales.x.time, displayFormats: { month: "MMM yy", quarter: "MMM yy" } },
                    grid: { display: false }, ticks: { maxTicksLimit: 4, maxRotation: 0 } },
                // Chart.js fits the visible series within the active time window,
                // including falling balances and the goal when it is switched on.
                y: { ticks: { callback: forecastTick, maxTicksLimit: 8 } },
            },
            plugins: {
                ...baseLineOpts.plugins,
                legend: { display: false },
                legendPad: false,
                filler: { propagate: false },
                zoom: {
                    ...baseLineOpts.plugins.zoom,
                    // Prevent zooming/panning outside data bounds and beyond full range
                    limits: {
                        x: {
                            min: labels[0].getTime(),
                            max: labels[labels.length - 1].getTime(),
                            maxRange: labels[labels.length - 1].getTime() - labels[0].getTime(),
                        },
                    },
                    pan: {
                        ...baseLineOpts.plugins.zoom.pan,
                        onPan: onForecastGesture,
                        onPanComplete: ({ chart }) => adaptChartToZoom(chart),
                    },
                    zoom: {
                        ...baseLineOpts.plugins.zoom.zoom,
                        onZoom: onForecastGesture,
                        onZoomComplete: ({ chart }) => adaptChartToZoom(chart),
                    },
                },
                tooltip: {
                    bodyFont: { size: 11 },
                    titleFont: { size: 12 },
                    callbacks: {
                        label: (c) => `${c.dataset.label}: ${fmtCurrency(c.raw.y)}`,
                        footer: (items) => {
                            const [item] = items;
                            const { dataIndex, dataset } = item;
                            if (dataset.label.includes("Goal") ||
                                dataset.label.includes("Baseline"))
                                return "";
                            const scenario = dataset.label.includes("Low")
                                ? "low"
                                : dataset.label.includes("High")
                                    ? "high"
                                    : "base";
                            const lines = tooltipRows
                                .filter(row => dataIndex < (row.cashFrom ?? Infinity) &&
                                (!row.isMaturedCash || row[scenario][dataIndex] !== 0))
                                .map(row => `  ${row.name}: ${fmtCurrency(row[scenario][dataIndex])}`);
                            return lines.length ? ["\nForecast breakdown:", ...lines] : [];
                        },
                    },
                },
            },
        },
    };
    wealthChart = ensureChart(wealthChart, $("wealthChart").getContext("2d"), config);
    adaptChartToZoom(wealthChart);
    updateChartTheme();
    attachMobileTooltipDismiss(wealthChart, $("wealthChart"));
    renderForecastControls(labels, hits, end, currentBaseline);
    updateForecastRecommendationsCard(labels, low, base, high);
    updateFuturePortfolioCard();
    updateInflationImpactCard();
    updateProgressCheckResult();
    refreshFireProjection();
    updateFireForecastCard();
}
function getGoalHitsFromChart() {
    if (!wealthChart || !goalValue)
        return null;
    const ds = wealthChart.data?.datasets || [];
    const getHit = (arr) => {
        if (!arr)
            return null;
        for (let i = 0; i < arr.length; i++)
            if (reachesGoal(arr[i].y))
                return arr[i].x;
        return null;
    };
    return {
        low: getHit(ds[0]?.data),
        base: getHit(ds[1]?.data),
        high: getHit(ds[2]?.data),
    };
}
function updateForecastRecommendationsCard(labels = null, lowSeries = null, baseSeries = null, highSeries = null) {
    const container = $("forecastRecommendationsBody");
    if (!container)
        return;
    const arraysValid = Array.isArray(labels) &&
        Array.isArray(lowSeries) &&
        Array.isArray(baseSeries) &&
        Array.isArray(highSeries) &&
        labels.length > 0 &&
        labels.length === lowSeries.length &&
        labels.length === baseSeries.length &&
        labels.length === highSeries.length;
    if (!arraysValid) {
        container.innerHTML =
            '<p class="text-sm text-gray-600 dark:text-gray-300">Update your assets and rerun the forecast to see suggested milestones.</p>';
        return;
    }
    const currentNetWorth = calculateNetWorth();
    const horizons = [
        { years: 1, label: "In 1 year" },
        { years: 3, label: "In 3 years" },
        { years: 5, label: "In 5 years" },
    ];
    const segments = horizons
        .map((horizon) => {
        // Each series starts at month zero, regardless of today's day of month.
        const index = horizon.years * 12;
        const targetDate = labels[index];
        if (!targetDate)
            return null;
        const valueAt = series => series[index]?.y ?? series[index];
        const lowValue = valueAt(lowSeries);
        const baseValue = valueAt(baseSeries);
        const highValue = valueAt(highSeries);
        const availableValues = [lowValue, baseValue, highValue].filter((v) => Number.isFinite(v));
        if (availableValues.length === 0)
            return null;
        const average = availableValues.reduce((sum, value) => sum + value, 0) /
            availableValues.length;
        const roundedDefault = Math.round(average / 10000) * 10000;
        let milestoneTarget = roundedDefault;
        let milestoneSource = "rounded";
        if (Number.isFinite(highValue) && average >= 200000) {
            const optimisticCandidate = Math.ceil(average / 100000) * 100000;
            const hasHeadroom = optimisticCandidate > milestoneTarget &&
                optimisticCandidate > 0 &&
                highValue >= optimisticCandidate;
            const notTooFar = optimisticCandidate - average <= Math.max(average * 0.12, 200000);
            const meaningfulJump = optimisticCandidate - milestoneTarget >= 50000;
            if (hasHeadroom && notTooFar && meaningfulJump) {
                milestoneTarget = optimisticCandidate;
                milestoneSource = "stretch";
            }
        }
        const optimistic = milestoneTarget > average;
        const scenarioBreakdown = [];
        if (Number.isFinite(lowValue))
            scenarioBreakdown.push({ label: "Low", value: lowValue });
        if (Number.isFinite(baseValue))
            scenarioBreakdown.push({ label: "Expected", value: baseValue });
        if (Number.isFinite(highValue))
            scenarioBreakdown.push({ label: "High", value: highValue });
        const scenarioSummary = scenarioBreakdown.length
            ? `
            <div class="space-y-0.5">
              <p class="text-xs font-medium text-gray-600 dark:text-gray-300">Scenario range:</p>
              ${scenarioBreakdown
                .map(({ label, value }) => `
                    <p class="text-xs text-gray-500 dark:text-gray-400 flex justify-between">
                      <span>${label}</span>
                      <span class="font-medium">${fmtCurrency(value)}</span>
                    </p>
                  `)
                .join("")}
            </div>
          `.trim()
            : '<p class="text-xs text-gray-500 dark:text-gray-400">Scenario forecasts unavailable for this horizon.</p>';
        const averageSummary = `Average across scenarios: ${fmtCurrency(average)}.`;
        const outlookLabel = optimistic
            ? "Optimistic stretch goal"
            : "Conservative baseline target";
        const outlookToneClass = optimistic
            ? "text-blue-700 dark:text-blue-200"
            : "text-slate-700 dark:text-slate-200";
        const outlookSummary = `Milestone outlook: <span class="font-semibold ${outlookToneClass}">${outlookLabel}</span>.`;
        let roundingSummary;
        if (milestoneSource === "stretch") {
            const highContext = Number.isFinite(highValue)
                ? ` Your high growth scenario reaches about ${fmtCurrency(highValue)}, so this stretch remains plausible.`
                : "";
            roundingSummary = `Rounded up to the next £100,000 from ${fmtCurrency(average)} to stay within reach of that stretch.${highContext}`;
        }
        else if (optimistic) {
            roundingSummary = `Rounded to the nearest £10,000 from ${fmtCurrency(average)}, nudging the target slightly above the overall forecast average.`;
        }
        else {
            roundingSummary = `Rounded to the nearest £10,000 from ${fmtCurrency(average)} to keep the target grounded.`;
        }
        const gap = milestoneTarget - currentNetWorth;
        const gapAmount = fmtCurrency(Math.abs(gap));
        const currentNetWorthFormatted = fmtCurrency(currentNetWorth);
        const statusClass = gap > 0
            ? "text-slate-700 dark:text-slate-200"
            : gap < 0
                ? "text-emerald-600 dark:text-emerald-300"
                : "text-blue-600 dark:text-blue-300";
        const statusText = gap > 0
            ? `${gapAmount} of additional growth beyond today's ${currentNetWorthFormatted} net worth keeps you aligned to this projection.`
            : gap < 0
                ? `You're about ${gapAmount} ahead of this projection with today's ${currentNetWorthFormatted} net worth.`
                : `You're right on pace at ${currentNetWorthFormatted} compared with this projection.`;
        const targetDateLabel = targetDate.toLocaleString("default", {
            month: "short",
            year: "numeric",
        });
        const badgeClass = optimistic
            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200"
            : "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200";
        const badgeLabel = optimistic ? "Optimistic stretch" : "Conservative";
        const optimisticBadge = `<span class="ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${badgeClass}">${badgeLabel}</span>`;
        return `
        <div class="p-4 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100 stat-box text-left space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="text-md font-medium text-gray-700 dark:text-gray-300">${horizon.label}</h4>
            ${optimisticBadge}
          </div>
          <p class="text-xs text-gray-600 dark:text-gray-300">${targetDateLabel}</p>
          <p class="text-2xl font-bold">${fmtCurrency(milestoneTarget)}</p>
          <p class="text-xs text-gray-600 dark:text-gray-300">${averageSummary}</p>
          ${scenarioSummary}
          <p class="text-xs text-gray-500 dark:text-gray-400">${outlookSummary}</p>
          <p class="text-xs text-gray-500 dark:text-gray-400">${roundingSummary}</p>
          <p class="text-sm font-medium ${statusClass}">${statusText}</p>
        </div>
      `;
    })
        .filter(Boolean);
    if (segments.length === 0) {
        container.innerHTML =
            '<p class="text-sm text-gray-600 dark:text-gray-300">Extend your forecast horizon to cover the next few years and unlock suggested milestones.</p>';
        return;
    }
    container.innerHTML = segments.join("");
}
function updateInflationImpactCard() {
    const lowEl = $("inflLow"), expEl = $("inflExpected"), highEl = $("inflHigh");
    const lowYearEl = $("inflLowYear"), expYearEl = $("inflExpectedYear"), highYearEl = $("inflHighYear");
    const lowEqEl = $("inflLowEq"), expEqEl = $("inflExpectedEq"), highEqEl = $("inflHighEq");
    const rateInput = $("inflationRate");
    const container = $("inflationImpactCard");
    if (!lowEl || !expEl || !highEl || !container)
        return;
    const hasPrereq = goalValue > 0 && (assets.length > 0 || liabilities.length > 0);
    const rate = Math.max(0, parseFloat(rateInput?.value ?? inflationRate) || 0) / 100;
    const hits = getGoalHitsFromChart();
    const dates = wealthChart?.data?.datasets?.[0]?.data || [];
    const yearsTo = (date) => {
        if (!date)
            return null;
        const month = dates.findIndex(point => Number(point.x) === Number(date));
        return month < 0 ? null : month / 12;
    };
    const pv = (date) => {
        const years = yearsTo(date);
        if (years == null)
            return null;
        return goalValue / Math.pow(1 + rate, years);
    };
    const fv = (date) => {
        const years = yearsTo(date);
        if (years == null)
            return null;
        return goalValue * Math.pow(1 + rate, years);
    };
    const missText = () => {
        const y = getGoalTargetYear();
        return y ? `Not met by ${y}` : "Not met in 30 years";
    };
    const setVal = (el, yearEl, date, val) => {
        if (!el)
            return;
        if (!date) {
            el.textContent = missText();
            el.className = "mt-1 text-red-600";
            if (yearEl)
                yearEl.textContent = "";
        }
        else {
            el.textContent = fmtCurrency(val || 0);
            el.className = "mt-1 text-green-500";
            if (yearEl) {
                yearEl.textContent = `Year: ${new Date(date).getFullYear()}`;
                yearEl.className = "text-xs text-gray-500 dark:text-gray-400";
            }
        }
    };
    if (!hasPrereq) {
        if (lowEl) {
            lowEl.textContent = "N/A";
            lowEl.className = "mt-1";
        }
        if (expEl) {
            expEl.textContent = "N/A";
            expEl.className = "mt-1";
        }
        if (highEl) {
            highEl.textContent = "N/A";
            highEl.className = "mt-1";
        }
        if (lowYearEl)
            lowYearEl.textContent = "";
        if (expYearEl)
            expYearEl.textContent = "";
        if (highYearEl)
            highYearEl.textContent = "";
        if (lowEqEl)
            lowEqEl.textContent = "";
        if (expEqEl)
            expEqEl.textContent = "";
        if (highEqEl)
            highEqEl.textContent = "";
        return;
    }
    const lowV = pv(hits?.low);
    const baseV = pv(hits?.base);
    const highV = pv(hits?.high);
    const lowF = fv(hits?.low);
    const baseF = fv(hits?.base);
    const highF = fv(hits?.high);
    setVal(lowEl, lowYearEl, hits?.low, lowV);
    setVal(expEl, expYearEl, hits?.base, baseV);
    setVal(highEl, highYearEl, hits?.high, highV);
    if (lowEqEl)
        lowEqEl.textContent = hits?.low
            ? `Equivalent that year: ${fmtCurrency(lowF || 0)}`
            : "";
    if (expEqEl)
        expEqEl.textContent = hits?.base
            ? `Equivalent that year: ${fmtCurrency(baseF || 0)}`
            : "";
    if (highEqEl)
        highEqEl.textContent = hits?.high
            ? `Equivalent that year: ${fmtCurrency(highF || 0)}`
            : "";
}

// Generated from src/ts/charts/allocation.ts. Do not edit here.
"use strict";
function renderAssetBreakdownChart() {
    const has = assets.length > 0;
    $("assetBreakdownChart").hidden = !has;
    $("noAssetMessage").hidden = has;
    const tableContainer = $("assetBreakdownTableContainer");
    const centre = $("allocationCentre");
    const legend = $("assetBreakdownLegend");
    if (centre)
        centre.hidden = !has;
    if (tableContainer)
        tableContainer.hidden = !has;
    if (!has) {
        assetBreakdownChart?.destroy();
        assetBreakdownChart = null;
        legend?.replaceChildren();
        return;
    }
    const palette = ["#31d5a2", "#719fff", "#62cedf", "#f2ba6f", "#fa889c", "#99c879"];
    const rows = assets.map(asset => ({
        name: asset.name,
        icon: resolvePortfolioIcon(asset.name, asset.portfolioIcon)[1],
        value: calculateCurrentValue(asset),
    })).sort((a, b) => b.value - a.value);
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    const colours = rows.map((_, i) => palette[i] || `hsl(${i * 137.5 % 360} 65% 65%)`);
    if (centre) {
        centre.innerHTML = `Total assets<strong>${fmtCurrency(total)}</strong>${rows.length} ${rows.length === 1 ? "account" : "accounts"}`;
    }
    if (legend) {
        legend.replaceChildren();
        rows.forEach((row, i) => {
            const button = document.createElement("button");
            button.type = "button";
            button.style.setProperty("--slice", colours[i]);
            button.innerHTML = `<i class="fa-solid fa-${row.icon}" aria-hidden="true"></i>
        <span></span><strong>${fmtCurrency(row.value)}
        <small>${total ? +(100 * row.value / total).toFixed(2) : 0}%</small></strong>`;
            button.querySelector("span").textContent = row.name;
            button.onclick = () => {
                assetBreakdownChart.toggleDataVisibility(i);
                assetBreakdownChart.update();
            };
            legend.appendChild(button);
        });
    }
    const cfg = {
        type: "doughnut",
        plugins: [{
                id: "allocationCentre",
                afterDraw(chart) {
                    // Allow the canvas tooltip to occupy the centre of the ring.
                    if (centre)
                        centre.hidden = !!chart.tooltip?.opacity;
                },
            }],
        data: {
            labels: rows.map(row => row.name),
            datasets: [{ data: rows.map(row => row.value), backgroundColor: colours, borderWidth: 0, spacing: 3 }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "80%",
            plugins: {
                // A hidden legend must not push the ring below its centred text.
                legendPad: false,
                htmlLegend: { containerID: "assetBreakdownLegend" },
                legend: { display: false },
                tooltip: { callbacks: { label: pieTooltip } },
            },
        },
    };
    // Visibility is indexed by slice. Do not transfer a hidden slice to another account.
    assetBreakdownChart?.data.datasets[0]?.data.forEach((_, i) => {
        if (!assetBreakdownChart.getDataVisibility(i))
            assetBreakdownChart.toggleDataVisibility(i);
    });
    assetBreakdownChart = ensureChart(assetBreakdownChart, $("assetBreakdownChart").getContext("2d"), cfg);
    updateChartTheme();
}
function updateFuturePortfolioCard() {
    const card = $("futurePortfolioCard");
    if (!card)
        return;
    const messageEl = $("futurePortfolioMessage");
    const resultEl = $("futurePortfolioResult");
    const totalEl = $("futurePortfolioTotal");
    const noteEl = $("futurePortfolioScenarioNote");
    const tableBody = $("futurePortfolioTableBody");
    const tableContainer = $("futurePortfolioTableContainer");
    const scenarioSelect = $("futurePortfolioScenario");
    const dateInput = $("futurePortfolioDate");
    const eventsActive = !!scenarioEventsEnabled;
    const resetOutputs = (message) => {
        if (futurePortfolioChart) {
            futurePortfolioChart.destroy();
            futurePortfolioChart = null;
        }
        const futureLegendContainer = $("futurePortfolioLegend");
        if (futureLegendContainer)
            futureLegendContainer.innerHTML = "";
        if (tableBody)
            tableBody.innerHTML = "";
        if (tableContainer)
            tableContainer.classList.add("hidden");
        if (resultEl)
            resultEl.classList.add("hidden");
        if (messageEl) {
            if (message)
                messageEl.textContent = message;
            messageEl.classList.remove("hidden");
        }
    };
    if (!assets.length) {
        resetOutputs("Add an asset to unlock future portfolio projections using your growth scenarios.");
        return;
    }
    const scenarioKey = scenarioSelect?.value || "";
    const dateStr = dateInput?.value;
    if (!scenarioKey || !dateStr) {
        resetOutputs("Select a growth scenario and future date to see the projected breakdown.");
        return;
    }
    const targetDate = new Date(toTimestamp(dateStr) ?? NaN);
    if (Number.isNaN(targetDate.getTime())) {
        resetOutputs("Enter a valid future date to view projected values.");
        return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    targetDate.setHours(0, 0, 0, 0);
    if (targetDate <= today) {
        resetOutputs("Choose a future date to view projected values.");
        return;
    }
    let scenarios = lastForecastScenarios;
    if (!scenarios || !Array.isArray(scenarios.labels)) {
        scenarios = buildForecastScenarios(null, { includeBreakdown: true });
    }
    else if (!scenarios.assetDetails) {
        scenarios = buildForecastScenarios(null, { includeBreakdown: true });
    }
    const labels = scenarios?.labels || [];
    const assetDetails = scenarios?.assetDetails || [];
    if (!labels.length || !assetDetails.length) {
        resetOutputs("Add growth assumptions to your assets to unlock projected values.");
        return;
    }
    // Use the last completed forecast point. The final label can be a
    // December closing balance, which is unavailable earlier in December.
    const cutoff = new Date(targetDate).setHours(23, 59, 59, 999);
    const index = targetDate > labels.at(-1) ? -1 : labels.findLastIndex(date => date <= cutoff);
    if (index < 0) {
        resetOutputs("Extend your forecast horizon (for example by updating your goal target year) to cover this date.");
        return;
    }
    const rawRows = assetDetails.map((detail) => {
        const values = detail[scenarioKey] || detail.base || [];
        return {
            name: detail.name || "Asset",
            value: values[index] ?? 0,
        };
    });
    const rows = rawRows.filter(row => Math.abs(row.value) >= 0.005);
    const sortedRows = rows.sort((a, b) => b.value - a.value);
    const total = scenarios[scenarioKey][index];
    const chartRows = sortedRows.filter((row) => row.value > 0);
    const positiveTotal = chartRows.reduce((sum, row) => sum + row.value, 0);
    const palette = (i) => `hsl(${(i * 57) % 360},70%,60%)`;
    if (tableBody) {
        tableBody.innerHTML = sortedRows
            .map((row) => {
            const share = positiveTotal > 0 && row.value > 0
                ? ((row.value / positiveTotal) * 100).toFixed(2)
                : "—";
            return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
      <td class="px-6 py-3 whitespace-nowrap">${row.name}</td>
      <td class="px-6 py-3 whitespace-nowrap font-semibold">${fmtCurrency(row.value)}</td>
      <td class="px-6 py-3 whitespace-nowrap">${share}${share === "—" ? "" : "%"}</td>
    </tr>`;
        })
            .join("");
    }
    if (tableContainer)
        tableContainer.classList.toggle("hidden", !sortedRows.length);
    if (!chartRows.length) {
        futurePortfolioChart?.destroy();
        futurePortfolioChart = null;
        const legend = $("futurePortfolioLegend");
        if (legend)
            legend.innerHTML = "";
    }
    $("futurePortfolioChart").parentElement.hidden = !chartRows.length;
    if (chartRows.length) {
        const data = {
            labels: chartRows.map((row) => row.name),
            datasets: [
                {
                    data: chartRows.map((row) => row.value),
                    backgroundColor: chartRows.map((_, i) => palette(i)),
                },
            ],
        };
        const cfg = {
            type: "doughnut",
            data,
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "70%",
                layout: {
                    padding: {
                        bottom: 36,
                    },
                },
                plugins: {
                    htmlLegend: { containerID: "futurePortfolioLegend" },
                    legend: { display: false },
                    tooltip: { callbacks: { label: pieTooltip } },
                },
            },
        };
        const canvas = $("futurePortfolioChart");
        if (canvas) {
            futurePortfolioChart = ensureChart(futurePortfolioChart, canvas.getContext("2d"), cfg);
            updateChartTheme();
        }
    }
    const formattedDate = labels[index].toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
    const scenarioLabel = SCENARIO_LABELS[scenarioKey] || SCENARIO_LABELS.base;
    if (messageEl)
        messageEl.classList.add("hidden");
    if (resultEl)
        resultEl.classList.remove("hidden");
    if (totalEl)
        totalEl.textContent = fmtCurrency(total);
    if (noteEl) {
        const baseText = `Net worth at the forecast point on ${formattedDate} using your ${scenarioLabel} growth scenario. Percentages show shares of positive balances only.`;
        noteEl.textContent = eventsActive
            ? baseText
            : `${baseText} Scenario Modelling events are currently paused, so one-off adjustments are not included.`;
    }
}

// Generated from src/ts/charts/history.ts. Do not edit here.
"use strict";
function updateSnapshotChart() {
    const has = snapshots.length > 0;
    $("snapshotChart").hidden = !has;
    $("noSnapshotMessage").hidden = has;
    if (!has) {
        snapshotChart?.destroy();
        snapshotChart = null;
        const legendContainer = $("snapshotHistoryLegend");
        if (legendContainer)
            legendContainer.innerHTML = "";
        return;
    }
    const snapshotHistory = snapshots.slice(-SNAPSHOT_DISPLAY_LIMIT);
    const labels = snapshotHistory.map((s) => fmtDate(new Date(s.date)));
    const summaries = snapshotHistory.map(s => summarizeSnapshotAssets(s.assets));
    const totals = new Map();
    for (const { entries } of summaries) {
        for (const { name, value } of entries)
            totals.set(name, (totals.get(name) || 0) + value);
    }
    const names = [...totals.keys()].sort((a, b) => totals.get(b) - totals.get(a));
    const datasets = names.map((name, i) => ({
        label: name,
        data: summaries.map(summary => summary.map.get(name) || 0),
        backgroundColor: `hsl(${(i * 57) % 360},70%,60%)`,
    }));
    const cfg = {
        type: "bar",
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            borderRadius: 4,
            layout: {
                padding: {
                    bottom: 36,
                },
            },
            scales: {
                y: {
                    beginAtZero: true,
                    stacked: true,
                    grid: { drawBorder: false },
                    ticks: { callback: currencyTick },
                },
                x: {
                    stacked: true,
                    grid: { display: false },
                },
            },
            plugins: {
                htmlLegend: { containerID: "snapshotHistoryLegend" },
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (c) => `${c.dataset.label}: ${fmtCurrency(c.raw)}`,
                    },
                },
            },
        },
    };
    snapshotChart = ensureChart(snapshotChart, $("snapshotChart").getContext("2d"), cfg);
    updateChartTheme();
}

// Generated from src/ts/calculations/stress.ts. Do not edit here.
"use strict";
function generateRandomEvents(labels, assetIdSet = null) {
    if (!assets.length)
        return [];
    const events = [];
    const assetList = assetIdSet
        ? assets.filter((a) => assetIdSet.has(a.dateAdded))
        : assets;
    // One trial per twelve projected months. Partial years have proportionally
    // fewer chances of a shock. Never move a past shock into tomorrow.
    for (let i = 1; i < labels.length; i += 12) {
        const periods = labels.slice(i, i + 12);
        for (const asset of assetList) {
            const start = getStartDate(asset);
            const eligible = periods.filter(date => date >= start);
            if (Math.random() >= 0.3 * eligible.length / 12)
                continue;
            const date = eligible[Math.floor(Math.random() * eligible.length)];
            events.push({
                name: asset.name,
                assetId: asset.dateAdded,
                amount: Math.max(-15, Math.min(15, randomNormal(0, 5))),
                isPercent: true,
                date: date.getTime(),
            });
        }
    }
    return events;
}
function forecastGoalDate(extraEvents = [], scenario = "base", assetIdSet = null) {
    const labels = getGoalLabels();
    const times = labels.map(Number);
    const selected = assetIdSet ? assets.filter(a => assetIdSet.has(a.dateAdded)) : assets;
    const events = [...(scenarioEventsEnabled ? simEvents : []), ...extraEvents];
    const { totals } = projectPortfolio(selected, times, events, [scenario]);
    const base = totals[scenario];
    const hitIdx = base.findIndex((v) => reachesGoal(v));
    return { hitDate: hitIdx >= 0 ? labels[hitIdx] : null };
}
function runStressTest(iterations, scenario, assetIds) {
    const labels = getGoalLabels();
    const idSet = new Set(assetIds);
    const baseline = forecastGoalDate([], scenario, idSet).hitDate;
    const results = [];
    let sample = null;
    for (let i = 0; i < iterations; i++) {
        const randomEvents = generateRandomEvents(labels, idSet);
        const { hitDate } = forecastGoalDate(randomEvents, scenario, idSet);
        results.push(hitDate);
        if (!sample)
            sample = { events: randomEvents, hitDate };
    }
    const reached = results.filter((d) => !!d).sort((a, b) => a - b);
    const pct = results.length ? (reached.length / results.length) * 100 : 0;
    const middle = Math.floor(reached.length / 2);
    const median = reached.length % 2
        ? reached[middle]
        : reached.length
            ? new Date((Number(reached[middle - 1]) + Number(reached[middle])) / 2)
            : null;
    return {
        baseline,
        pct,
        earliest: reached[0] || null,
        median,
        latest: reached[reached.length - 1] || null,
        sample,
    };
}

// Generated from src/ts/ui/navigation.ts. Do not edit here.
"use strict";
function navigateTo(viewId, options = {}) {
    const { expandCards = false } = options;
    if (viewId === "forecasts" &&
        assets.length === 0 &&
        liabilities.length === 0) {
        showAlert("Add at least one asset or liability to unlock Forecasts. Set a wealth goal to enable goal-specific insights.");
        viewId = "data-entry";
    }
    if (viewId === "portfolio-analysis" && assets.length === 0) {
        showAlert("Add at least one asset to view Portfolio Insights.");
        viewId = "data-entry";
    }
    if (viewId === "snapshots" &&
        !(assets.length || liabilities.length || snapshots.length)) {
        showAlert("Add some financial data before using Snapshots.");
        viewId = "data-entry";
    }
    document
        .querySelectorAll("nav button")
        .forEach((b) => b.classList.remove("active-nav-button"));
    const navButton = document.querySelector(`nav button[data-target="${viewId}"]`);
    if (navButton)
        navButton.classList.add("active-nav-button");
    document
        .querySelectorAll(".content-section")
        .forEach((s) => s.classList.remove("active"));
    const section = $(viewId);
    if (!section)
        return;
    section.classList.add("active");
    try {
        localStorage.setItem(LS.view, viewId);
    }
    catch (_) { }
    if (expandCards) {
        expandSectionCards(section);
    }
    if (viewId === "portfolio-analysis") {
        renderAssetBreakdownChart();
    }
    if (viewId === "snapshots") {
        updateSnapshotChart();
    }
    // One-off onboarding when arriving to Financial Inputs after "Start Now"
    if (viewId === "data-entry") {
        try {
            const pending = localStorage.getItem(LS.onboardPending) === "1";
            const seen = localStorage.getItem(LS.onboardSeen) === "1";
            const firstTimeHidden = isFirstTimeContentHidden();
            // Show onboarding if user explicitly asked (pending) OR hasn't seen it before
            if (!firstTimeHidden && (pending || !seen)) {
                const tpl = document.importNode($("tpl-onboard-data").content, true);
                openModalNode(tpl);
                localStorage.setItem(LS.onboardPending, "0");
                localStorage.setItem(LS.onboardSeen, "1");
            }
            else {
                if (pending)
                    localStorage.setItem(LS.onboardPending, "0");
                if (!seen)
                    localStorage.setItem(LS.onboardSeen, "1");
            }
        }
        catch (_) { }
        // Keep empty states fresh when navigating back to Financial Inputs
        updateEmptyStates();
    }
    else if (viewId === "forecasts") {
        updateEmptyStates();
        // A chart created while this section was hidden can still have a zero-sized canvas.
        if (wealthChart?.width === 0)
            wealthChart.resize();
        try {
            const seen = localStorage.getItem(LS.forecastTip) === "1";
            if (!seen && !isFirstTimeContentHidden()) {
                const tpl = document.importNode($("tpl-onboard-forecast").content, true);
                openModalNode(tpl);
                localStorage.setItem(LS.forecastTip, "1");
            }
            else if (!seen) {
                localStorage.setItem(LS.forecastTip, "1");
            }
        }
        catch (_) { }
    }
    // Hide Start Now on welcome if user already has assets
    if (viewId === "welcome") {
        const hasAssets = assets && assets.length > 0;
        const btn = $("startNowBtn");
        if (btn)
            btn.classList.toggle("hidden", !!hasAssets);
    }
    if (viewId === "settings") {
        const sel = document.getElementById("themeSelect");
        if (sel)
            sel.value = currentThemeChoice;
    }
    // Ensure Inflation Impact card only shows on Portfolio Insights
    const inflCard = $("inflationImpactCard");
    if (inflCard)
        inflCard.style.display = viewId === "portfolio-analysis" ? "" : "none";
}
// Collapse/expand cards by clicking their headers
function setupCardCollapsing() {
    const sanitize = (s) => (s || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
    document
        .querySelectorAll("#data-entry .card, #forecasts .card, #portfolio-analysis .card, #snapshots .card, #calculators .card, #settings .card")
        .forEach((card, idx) => {
        card.classList.add("is-collapsible");
        const header = card.querySelector("h3, h4");
        if (!header)
            return;
        if (card.dataset.collapseInit === "1")
            return;
        card.dataset.collapseInit = "1";
        // Wrap body content to enable height animation
        let body = card.querySelector(".card-body");
        if (!body) {
            body = document.createElement("div");
            body.className = "card-body";
            const frag = document.createDocumentFragment();
            let node = header.nextSibling;
            while (node) {
                const next = node.nextSibling;
                frag.appendChild(node);
                node = next;
            }
            body.appendChild(frag);
            card.appendChild(body);
        }
        // Ensure a stable id to persist collapse state
        const title = header.textContent || `card-${idx + 1}`;
        const baseId = card.id ? `id:${card.id}` : `title:${sanitize(title)}`;
        const key = storageKey(`cardCollapsed:${baseId}`);
        card.dataset.collapseKey = key;
        // Inject chevron if not present
        if (!header.querySelector(".chev")) {
            const chev = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            chev.setAttribute("viewBox", "0 0 24 24");
            chev.setAttribute("width", "20");
            chev.setAttribute("height", "20");
            chev.classList.add("chev");
            const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
            path.setAttribute("d", "M8 10l4 4 4-4");
            path.setAttribute("fill", "none");
            path.setAttribute("stroke", "currentColor");
            path.setAttribute("stroke-width", "2");
            path.setAttribute("stroke-linecap", "round");
            path.setAttribute("stroke-linejoin", "round");
            chev.appendChild(path);
            header.appendChild(chev);
        }
        header.setAttribute("role", "button");
        header.setAttribute("tabindex", "0");
        const setInitialState = () => {
            let storedState = null;
            try {
                storedState = localStorage.getItem(key);
            }
            catch (_) { }
            const hasStoredPreference = storedState === "0" || storedState === "1";
            const collapsed = hasStoredPreference
                ? storedState === "1"
                : COLLAPSE_CARDS_BY_DEFAULT;
            header.setAttribute("aria-expanded", collapsed ? "false" : "true");
            body.setAttribute("aria-hidden", collapsed ? "true" : "false");
            if (collapsed) {
                card.classList.add("collapsed");
                body.style.height = "0px";
                body.style.opacity = "0";
                body.style.display = "none";
            }
            else {
                card.classList.remove("collapsed");
                body.style.display = "block";
                body.style.height = "auto";
                body.style.opacity = "1";
            }
        };
        setInitialState();
        const expand = () => {
            if (body._wtCollapseListener) {
                body.removeEventListener("transitionend", body._wtCollapseListener);
                body._wtCollapseListener = null;
            }
            if (body._wtCollapseTimer) {
                clearTimeout(body._wtCollapseTimer);
                body._wtCollapseTimer = null;
            }
            card.classList.remove("collapsed");
            body.style.display = "block";
            body.setAttribute("aria-hidden", "false");
            // measure target height
            body.style.height = "auto";
            const target = body.scrollHeight;
            body.style.height = "0px";
            body.style.opacity = "0";
            // reflow
            void body.offsetHeight;
            body.style.height = `${target}px`;
            body.style.opacity = "1";
            const onEnd = (e) => {
                if (e.propertyName === "height") {
                    body.style.height = "auto";
                    body.removeEventListener("transitionend", onEnd);
                }
            };
            body.addEventListener("transitionend", onEnd);
        };
        const collapse = () => {
            if (body._wtCollapseListener) {
                body.removeEventListener("transitionend", body._wtCollapseListener);
                body._wtCollapseListener = null;
            }
            if (body._wtCollapseTimer) {
                clearTimeout(body._wtCollapseTimer);
                body._wtCollapseTimer = null;
            }
            body.style.display = "block";
            if (getComputedStyle(body).height === "auto" ||
                body.style.height === "" ||
                body.style.height === "auto") {
                body.style.height = `${body.scrollHeight}px`;
                void body.offsetHeight;
            }
            body.style.height = "0px";
            body.style.opacity = "0";
            body.setAttribute("aria-hidden", "true");
            const finish = (e) => {
                if (e.propertyName === "height") {
                    body.style.display = "none";
                    body.removeEventListener("transitionend", finish);
                    body._wtCollapseListener = null;
                    if (body._wtCollapseTimer) {
                        clearTimeout(body._wtCollapseTimer);
                        body._wtCollapseTimer = null;
                    }
                }
            };
            body._wtCollapseListener = finish;
            body.addEventListener("transitionend", finish);
            body._wtCollapseTimer = setTimeout(() => {
                body.style.display = "none";
                if (body._wtCollapseListener) {
                    body.removeEventListener("transitionend", body._wtCollapseListener);
                    body._wtCollapseListener = null;
                }
                body._wtCollapseTimer = null;
            }, 350);
            card.classList.add("collapsed");
        };
        const toggle = () => {
            const nowCollapsed = !card.classList.contains("collapsed");
            if (nowCollapsed) {
                collapse();
                localStorage.setItem(key, "1");
                header.setAttribute("aria-expanded", "false");
            }
            else {
                expand();
                localStorage.setItem(key, "0");
                header.setAttribute("aria-expanded", "true");
            }
        };
        card._wtExpandWithoutPersist = () => {
            if (!card.classList.contains("collapsed"))
                return;
            expand();
            header.setAttribute("aria-expanded", "true");
        };
        header.addEventListener("click", toggle);
        header.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggle();
            }
        });
    });
}
function expandSectionCards(section) {
    if (!section)
        return;
    section.querySelectorAll(".card.is-collapsible").forEach((card) => {
        if (!card.classList.contains("collapsed"))
            return;
        const key = card.dataset.collapseKey;
        let hasStoredPreference = false;
        if (key) {
            try {
                const stored = localStorage.getItem(key);
                hasStoredPreference = stored === "0" || stored === "1";
            }
            catch (_) { }
        }
        if (hasStoredPreference)
            return;
        if (typeof card._wtExpandWithoutPersist === "function") {
            card._wtExpandWithoutPersist();
            return;
        }
        const header = card.querySelector("h3, h4");
        if (header) {
            header.dispatchEvent(new Event("click", { bubbles: true }));
        }
    });
}
// Resize sidebar brand logo to match title width (desktop)
function sizeBrandLogo() {
    const logo = $("brandLogo");
    const title = $("brandTitle");
    if (!logo || !title)
        return;
    try {
        const rect = title.getBoundingClientRect();
        const measuredWidth = rect && Number.isFinite(rect.width) ? rect.width : 0;
        const w = measuredWidth ||
            title.offsetWidth ||
            title.scrollWidth ||
            logo.offsetWidth ||
            0;
        logo.style.height = "auto";
        if (w > 0) {
            logo.style.width = w + "px";
        }
        else {
            logo.style.removeProperty("width");
        }
        logo.style.marginBottom = "4px";
    }
    catch (_) { }
}
let controllerAppVersionCache = null;
let controllerAppVersionRequest = null;

// Generated from src/ts/services/updates.ts. Do not edit here.
"use strict";
function updateControllerAppVersionCache(value) {
    const normalized = normalizeAppVersion(value);
    if (!normalized)
        return null;
    controllerAppVersionCache = normalized;
    return controllerAppVersionCache;
}
async function requestControllerAppVersion(timeoutMs = 3000) {
    if (!("serviceWorker" in navigator))
        return null;
    const controller = navigator.serviceWorker.controller;
    if (!controller)
        return null;
    try {
        return await new Promise((resolve) => {
            const channel = new MessageChannel();
            let settled = false;
            const finalize = (value) => {
                if (settled)
                    return;
                settled = true;
                try {
                    channel.port1.onmessage = null;
                }
                catch (_) {
                    /* ignore */
                }
                try {
                    channel.port1.close();
                }
                catch (_) {
                    /* ignore */
                }
                try {
                    channel.port2.close();
                }
                catch (_) {
                    /* ignore */
                }
                const cached = updateControllerAppVersionCache(value);
                resolve(cached || null);
            };
            const timeoutId = setTimeout(() => finalize(null), Math.max(0, timeoutMs || 0));
            channel.port1.onmessage = (event) => {
                clearTimeout(timeoutId);
                const { data } = event || {};
                if (data &&
                    data.type === "VERSION" &&
                    typeof data.version === "string") {
                    finalize(data.version);
                }
                else {
                    finalize(null);
                }
            };
            try {
                if (typeof channel.port1.start === "function") {
                    channel.port1.start();
                }
            }
            catch (_) {
                /* ignore */
            }
            try {
                controller.postMessage({ type: "GET_VERSION" }, [channel.port2]);
            }
            catch (_) {
                clearTimeout(timeoutId);
                finalize(null);
            }
        });
    }
    catch (_) {
        return null;
    }
}
function getControllerVersionFromServiceWorker({ refresh = false } = {}) {
    if (!("serviceWorker" in navigator))
        return Promise.resolve(null);
    if (!refresh) {
        if (controllerAppVersionCache)
            return Promise.resolve(controllerAppVersionCache);
        if (controllerAppVersionRequest)
            return controllerAppVersionRequest;
    }
    controllerAppVersionRequest = requestControllerAppVersion().then((version) => {
        controllerAppVersionRequest = null;
        return version ?? controllerAppVersionCache;
    });
    return controllerAppVersionRequest;
}
if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
        navigator.serviceWorker.addEventListener("message", (event) => {
            const { data } = event || {};
            if (data && data.type === "VERSION" && typeof data.version === "string") {
                updateControllerAppVersionCache(data.version);
            }
        });
    }
    catch (_) {
        /* ignore */
    }
}
async function fetchChangelogEntries() {
    let response;
    try {
        response = await fetch("assets/changelog.json", {
            cache: "no-store",
        });
    }
    catch (error) {
        console.error("Failed to request changelog entries", error);
        throw error;
    }
    if (!response || !response.ok) {
        throw new Error(`Unexpected changelog response status: ${response ? response.status : "no-response"}`);
    }
    const contentType = (response.headers?.get("content-type") || "").toLowerCase();
    if (!contentType.includes("json")) {
        throw new Error(`Changelog response was not JSON (content-type: ${contentType || "unknown"})`);
    }
    let data;
    try {
        data = await response.json();
    }
    catch (error) {
        console.error("Failed to parse changelog entries", error);
        throw error;
    }
    if (!Array.isArray(data))
        return [];
    return data
        .map((entry) => {
        if (!entry || typeof entry.version !== "string")
            return null;
        const version = normalizeAppVersion(entry.version);
        if (!version)
            return null;
        const changes = Array.isArray(entry.changes)
            ? entry.changes
                .map((item) => (typeof item === "string" ? item.trim() : ""))
                .filter(Boolean)
            : [];
        if (!changes.length)
            return null;
        const date = typeof entry.date === "string" && entry.date.trim().length
            ? entry.date.trim()
            : null;
        return { version, changes, date };
    })
        .filter(Boolean);
}
function filterChangelogForUpdate(entries, previousVersion, latestVersion) {
    if (!Array.isArray(entries) || !latestVersion)
        return [];
    return entries
        .filter((entry) => {
        if (!entry || !entry.version)
            return false;
        if (compareAppVersions(entry.version, latestVersion) === 1)
            return false;
        if (previousVersion &&
            compareAppVersions(entry.version, previousVersion) <= 0)
            return false;
        return Array.isArray(entry.changes) && entry.changes.length > 0;
    })
        .sort((a, b) => compareAppVersions(b.version, a.version));
}

// Generated from src/ts/ui/header.ts. Do not edit here.
"use strict";
function updateMobileHeaderOffset() {
    const body = document.body;
    if (!body)
        return;
    const header = document.getElementById("mobileHeader");
    const rect = header ? header.getBoundingClientRect() : null;
    const height = Math.max(0, rect?.height || header?.offsetHeight || 0);
    // The measured header already includes its safe-area padding.
    body.style.setProperty("--mobile-header-height", `${height}px`);
    const offset = isMobileNavSticky ? height : 0;
    body.style.setProperty("--mobile-header-offset", `${offset}px`);
}
function setupMobileHeaderOffsetWatcher() {
    updateMobileHeaderOffset();
    const header = document.getElementById("mobileHeader");
    if (!header || typeof ResizeObserver !== "function")
        return;
    try {
        if (mobileHeaderResizeObserver)
            mobileHeaderResizeObserver.disconnect();
        mobileHeaderResizeObserver = new ResizeObserver(() => {
            updateMobileHeaderOffset();
        });
        mobileHeaderResizeObserver.observe(header);
    }
    catch (_) { }
}

// Generated from src/ts/ui/forms.ts. Do not edit here.
"use strict";
// --- Events and init ---
function handleFormSubmit(e) {
    e.preventDefault();
    let form = e.currentTarget;
    if (!(form instanceof HTMLFormElement)) {
        if (e.target instanceof HTMLFormElement)
            form = e.target;
        else if (e.target?.closest)
            form = e.target.closest("form");
        else
            form = null;
    }
    if (!form)
        return;
    switch (form.id) {
        case "assetForm": {
            const newAsset = {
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
            newAsset.annualFeeRate = toNonNegativeNumber(form.assetAnnualFeeRate?.value, 0);
            newAsset.annualFeeCap = toNonNegativeNumber(form.assetAnnualFeeCap?.value, 0);
            newAsset.monthlyDeposit = monthlyFrom(newAsset.frequency, newAsset.originalDeposit);
            const explicitAssetStart = toTimestamp(form.assetStartDate?.value);
            newAsset.explicitStartDate = explicitAssetStart;
            newAsset.startDate = explicitAssetStart ?? startOfToday();
            newAsset.includeInPassive = form.includePassive
                ? !!form.includePassive.checked
                : true;
            newAsset.excludeNetCashflow = form.excludeNetCashflow
                ? !!form.excludeNetCashflow.checked
                : false;
            newAsset.taxTreatment = normalizeTaxTreatment(form.assetTaxTreatment?.value);
            assets.push(newAsset);
            invalidateTaxCache();
            renderAssets();
            updateWealthChart();
            updateEmptyStates();
            form.reset();
            break;
        }
        case "incomeForm": {
            const newIncome = {
                name: form.incomeName.value,
                amount: parseFloat(form.incomeAmount.value) || 0,
                frequency: form.incomeFrequency.value,
                dateAdded: Date.now(),
            };
            const explicitIncomeStart = toTimestamp(form.incomeStartDate?.value);
            newIncome.explicitStartDate = explicitIncomeStart;
            newIncome.startDate = explicitIncomeStart ?? startOfToday();
            newIncome.monthlyAmount = monthlyFrom(newIncome.frequency, newIncome.amount);
            incomes.push(newIncome);
            renderIncomes();
            updateWealthChart();
            updateEmptyStates();
            form.reset();
            if (form.incomeFrequency)
                form.incomeFrequency.value = "monthly";
            break;
        }
        case "expenseForm": {
            const newExpense = {
                name: form.expenseName.value,
                amount: parseFloat(form.expenseAmount.value) || 0,
                frequency: form.expenseFrequency.value,
                dateAdded: Date.now(),
            };
            const explicitExpenseStart = toTimestamp(form.expenseStartDate?.value);
            newExpense.explicitStartDate = explicitExpenseStart;
            newExpense.startDate = explicitExpenseStart ?? startOfToday();
            newExpense.monthlyAmount = monthlyFrom(newExpense.frequency, newExpense.amount);
            expenses.push(newExpense);
            renderExpenses();
            updateWealthChart();
            updateEmptyStates();
            form.reset();
            if (form.expenseFrequency)
                form.expenseFrequency.value = "monthly";
            break;
        }
        case "liabilityForm": {
            const newLiab = {
                name: form.liabilityName.value,
                value: parseFloat(form.liabilityValue.value) || 0,
                interest: parseFloat(form.liabilityInterest.value) || 0,
                originalPayment: parseFloat(form.liabilityPaymentAmount.value) || 0,
                frequency: form.liabilityPaymentFrequency.value,
                dateAdded: Date.now(),
            };
            newLiab.monthlyPayment = monthlyFrom(newLiab.frequency, newLiab.originalPayment);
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
            const ev = {
                name: form.eventName.value,
                amount: direction === "loss" ? -normalizedAmount : normalizedAmount,
                isPercent: form.eventType.value === "percent",
                date: toTimestamp(form.eventDate.value),
            };
            const assetId = form.eventAsset.value;
            if (assetId)
                ev.assetId = Number(assetId);
            if (!ev.name || !Number.isFinite(ev.amount) || !ev.date)
                return;
            simEvents.push(ev);
            simEvents.sort((a, b) => a.date - b.date);
            renderEvents();
            updateEmptyStates();
            form.reset();
            if (form.eventDirection)
                form.eventDirection.value = "gain";
            break;
        }
        case "fireForm": {
            const amount = parseFloat(form.fireLivingExpenses.value);
            const frequency = form.fireExpensesFrequency.value === "monthly" ? "monthly" : "annual";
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
            const frequency = form.fireForecastFrequency.value === "monthly" ? "monthly" : "annual";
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
                    if (Number.isFinite(year) &&
                        Number.isFinite(month) &&
                        Number.isFinite(day)) {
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
            const runsInput = document.getElementById("stressRuns");
            const scenarioSelect = document.getElementById("stressScenario");
            let runs = Number.parseInt(runsInput?.value ?? "", 10);
            if (!Number.isFinite(runs) || runs <= 0)
                runs = 100;
            if (runs > 1000)
                runs = 1000;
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
            const fmt = (d) => {
                if (d)
                    return d.toLocaleString("default", {
                        month: "short",
                        year: "numeric",
                    });
                const y = getGoalTargetYear();
                return y ? `Not met by ${y}` : "Not met in 30 years";
            };
            const cls = (d) => (d ? "text-green-500" : "text-red-600");
            const horizonText = (() => {
                const y = getGoalTargetYear();
                return y ? `by ${y}` : "within 30 years";
            })();
            let html = `<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="md:col-span-3 text-left text-sm text-gray-600 dark:text-gray-300">
        <strong>${res.pct.toFixed(0)}% of simulations reached the goal ${horizonText}</strong>
      </div>
      <div class="p-3 rounded-lg bg-gray-100 dark:bg-gray-700 text-center stat-box">
        <h5 class="font-bold text-gray-900 dark:text-gray-100">Earliest</h5>
        <p class="${cls(res.earliest)}">${fmt(res.earliest)}</p>
      </div>
      <div class="p-3 rounded-lg bg-gray-100 dark:bg-gray-700 text-center stat-box">
        <h5 class="font-bold text-gray-900 dark:text-gray-100">Median</h5>
        <p class="${cls(res.median)}">${fmt(res.median)}</p>
      </div>
      <div class="p-3 rounded-lg bg-gray-100 dark:bg-gray-700 text-center stat-box">
        <h5 class="font-bold text-gray-900 dark:text-gray-100">Latest</h5>
        <p class="${cls(res.latest)}">${fmt(res.latest)}</p>
      </div>
    </div>`;
            stressSampleEvents = res.sample.events;
            stressSort = { key: "date", dir: "asc" };
            html += `<div id="stressEventsCard" class="card is-collapsible collapsed mt-4">
      <h4 class="text-md font-medium text-gray-900 dark:text-gray-100">Sample events</h4>
      <div class="card-body">
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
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
            if (!resultEl)
                break;
            const scenario = form.taxScenario.value || "base";
            const scenarioText = scenario === "low"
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
                const scenarioDetail = (detail && detail[scenario]) || detail?.base || detail?.expected;
                const grossRate = scenarioDetail?.grossRate ?? getGrossRate(asset, "base");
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
                    if (!meta?.allowanceKey || !totals)
                        return meta?.info || "";
                    const covered = totals.allowanceCovered || 0;
                    const taxable = totals.taxable || 0;
                    return `Across all assets taxed as ${meta.allowanceLabel}, projected returns total ${fmtCurrency(totals.total)}. Your allowance covers ${fmtCurrency(covered)}, leaving ${fmtCurrency(taxable)} taxable at ${formatPercent(totals.taxRate)}.`;
                })();
                resultEl.innerHTML = `
        <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-4 text-gray-700 dark:text-gray-200">
          <h4 class="text-lg font-semibold mb-1">Estimated tax due: ${fmtCurrency(Math.max(0, annualTax))}</h4>
          <p class="text-sm">${scenarioText} using ${formatPercent(grossRate)} growth on ${fmtCurrency(value)}.</p>
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm text-left">
              <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                <tr><th class="px-4 py-2 font-medium">Gross return</th><td class="px-4 py-2">${fmtCurrency(annualGross)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Allowance used</th><td class="px-4 py-2">${fmtCurrency(Math.max(0, allowanceCovered))}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Taxable amount</th><td class="px-4 py-2">${fmtCurrency(Math.max(0, taxableAmount))}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Tax rate</th><td class="px-4 py-2">${formatPercent(scenarioDetail?.taxRateApplied ?? band.incomeRate)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Tax due</th><td class="px-4 py-2 font-semibold">${fmtCurrency(Math.max(0, annualTax))}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Platform fee</th><td class="px-4 py-2">${fmtCurrency(fee)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Net return</th><td class="px-4 py-2">${fmtCurrency(netAmount)} (${formatPercent(netRate)} net)</td></tr>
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
            const taxableAmount = meta?.rateKey && grossAmount > 0
                ? Math.max(0, grossAmount - allowance)
                : 0;
            const allowanceCovered = meta.allowanceKey ? Math.max(0, grossAmount - taxableAmount) : 0;
            const taxRate = meta?.rateKey ? band[meta.rateKey] || 0 : 0;
            const annualTax = taxableAmount * (taxRate / 100);
            const netAmount = grossAmount - annualTax;
            const netRate = rawValue > 0 ? (netAmount / rawValue) * 100 : grossRate;
            const manualNote = meta?.allowanceKey
                ? `Assumes your full ${meta.allowanceLabel} of ${fmtCurrency(allowance)} is available for this asset and taxed at ${formatPercent(taxRate)} after the allowance.`
                : meta?.info || "No UK tax applies to this treatment.";
            resultEl.innerHTML = `
        <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-4 text-gray-700 dark:text-gray-200">
          <h4 class="text-lg font-semibold mb-1">Estimated tax due: ${fmtCurrency(Math.max(0, annualTax))}</h4>
          <p class="text-sm">${scenarioText} using ${formatPercent(grossRate)} growth on ${fmtCurrency(rawValue)}.</p>
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm text-left">
              <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                <tr><th class="px-4 py-2 font-medium">Gross return</th><td class="px-4 py-2">${fmtCurrency(grossAmount)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Allowance used</th><td class="px-4 py-2">${fmtCurrency(Math.max(0, allowanceCovered))}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Taxable amount</th><td class="px-4 py-2">${fmtCurrency(Math.max(0, taxableAmount))}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Tax rate</th><td class="px-4 py-2">${formatPercent(taxRate)}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Tax due</th><td class="px-4 py-2 font-semibold">${fmtCurrency(Math.max(0, annualTax))}</td></tr>
                <tr><th class="px-4 py-2 font-medium">Net return</th><td class="px-4 py-2">${fmtCurrency(netAmount)} (${formatPercent(netRate)} net)</td></tr>
              </tbody>
            </table>
          </div>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-3">${manualNote}</p>
        </div>`;
            break;
        }
        case "takeHomePayForm": {
            const resultEl = $("takeHomeResult");
            if (!resultEl)
                break;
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
            const frequency = freqInput?.value === "monthly" || freqInput?.value === "annual"
                ? freqInput.value
                : "annual";
            const annualIncome = frequency === "monthly" ? incomeValue * 12 : incomeValue;
            const bonusValue = Number.parseFloat(bonusInput?.value);
            const bonus = Number.isFinite(bonusValue) && bonusValue > 0 ? bonusValue : 0;
            const sacrificeRaw = Number.parseFloat(sacrificeInput?.value);
            const sacrificeType = sacrificeTypeInput?.value === "percent" ? "percent" : "amount";
            const contributionMethod = pensionMethodInput?.value === "relief" ? "relief" : "sacrifice";
            if (sacrificeRaw > (sacrificeType === "percent" ? 100 : annualIncome)) {
                resultEl.textContent = "Pension contributions cannot exceed regular gross pay in this estimate.";
                break;
            }
            const pensionGrossContribution = (() => {
                const normalized = Number.isFinite(sacrificeRaw) && sacrificeRaw > 0 ? sacrificeRaw : 0;
                if (!normalized)
                    return 0;
                const base = sacrificeType === "percent"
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
            <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm text-left">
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
            const P = +$("si-principal").value, R = +$("si-rate").value, T = +$("si-years").value;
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
            const frequency = ($("passive-income-frequency")?.value || "monthly").toLowerCase();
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
            if (!Number.isFinite(income) ||
                income <= 0 ||
                !Number.isFinite(returnRate) ||
                returnRate <= 0) {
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
            const price = +$("stock-price").value, tax = +$("sdrt-tax").value, target = +$("target-return").value;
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
            const price = +$("stock-price-profit").value, tax = +$("sdrt-tax-profit").value, shares = +$("stock-shares-profit").value, profit = +$("target-profit").value;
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
            const p = +$("ci-principal").value, r = +$("ci-rate").value, t = +$("ci-years").value, c = +$("ci-contribution").value;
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

// Generated from src/ts/bootstrap.ts. Do not edit here.
"use strict";
window.addEventListener("load", () => {
    const versionTargets = document.querySelectorAll("[data-app-version]");
    if (versionTargets.length) {
        const fallbackVersion = "0.0.0-dev";
        const applyVersion = (value) => {
            const normalized = normalizeAppVersion(value) || fallbackVersion;
            versionTargets.forEach((el) => {
                el.textContent = normalized;
            });
            return normalized;
        };
        const getDisplayedVersion = () => {
            const first = versionTargets[0];
            if (!first || typeof first.textContent !== "string")
                return null;
            return normalizeAppVersion(first.textContent);
        };
        applyVersion(fallbackVersion);
        let appliedControllerVersion = false;
        getControllerVersionFromServiceWorker()
            .then((version) => {
            if (version) {
                applyVersion(version);
                appliedControllerVersion = true;
            }
        })
            .catch(() => {
            /* ignore */
        });
        fetch("assets/version.json", { cache: "no-store" })
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => {
            if (!data || typeof data.version !== "string")
                return;
            const normalized = normalizeAppVersion(data.version);
            if (!normalized)
                return;
            if (!appliedControllerVersion) {
                applyVersion(normalized);
                return;
            }
            const current = getDisplayedVersion();
            if (!current || compareAppVersions(normalized, current) === 1) {
                versionTargets.forEach((el) => {
                    el.setAttribute("data-latest-version", normalized);
                });
            }
        })
            .catch(() => {
            /* ignore */
        });
    }
    // Generate light/dark favicons from the inline #app-logo symbol
    (function generateFavicons() {
        const sym = document.getElementById("app-logo");
        if (!sym)
            return;
        const vb = sym.getAttribute("viewBox") || "0 0 1024 1024";
        const content = sym.innerHTML;
        const makeSvg = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" fill="${fill}">${content}</svg>`;
        const makeLink = (media, svgStr) => {
            const blob = new Blob([svgStr], { type: "image/svg+xml" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("link");
            link.rel = "icon";
            link.type = "image/svg+xml";
            if (media)
                link.media = media;
            link.href = url;
            document.head.appendChild(link);
        };
        // Dark mode: white icon; Light mode: near-black icon
        makeLink("(prefers-color-scheme: dark)", makeSvg("#ffffff"));
        makeLink("(prefers-color-scheme: light)", makeSvg("#111827"));
    })();
    setupMobileHeaderOffsetWatcher();
    $("goalValue").value = goalValue || "";
    $("goalYear").value = goalTargetDate
        ? new Date(goalTargetDate).getFullYear()
        : "";
    updateGoalButton();
    setupIconPicker($("assetIcon"), $("assetName"));
    Chart.register(ChartZoom);
    Chart.register(ChartPixelScale);
    document.querySelectorAll(".chart-container canvas").forEach((canvas) => {
        on(canvas, "contextrestored", () => Chart.getChart(canvas)?.draw());
    });
    Chart.register(LegendPad);
    Chart.register(HtmlLegend);
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    if (fontSelect) {
        on(fontSelect, "change", () => {
            document.documentElement.dataset.font = fontSelect.value;
            try {
                localStorage.setItem(fontKey, fontSelect.value);
            }
            catch (_) { }
            Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
            const refresh = () => {
                sizeBrandLogo();
                updateMobileHeaderOffset();
                updateChartTheme();
            };
            if (document.fonts)
                document.fonts.ready.then(refresh);
            else
                refresh();
        });
    }
    if ($("themeToggle"))
        $("themeToggle").checked = isDarkMode;
    if (typeof Chart !== "undefined")
        Chart.defaults.color = isDarkMode ? "#ffffff" : "#374151";
    updateChartContainers();
    updateCurrencySymbols();
    updateTaxSettingsUI();
    const today = startOfToday();
    if (!Number.isFinite(passiveIncomeAsOf) || passiveIncomeAsOf < today)
        passiveIncomeAsOf = today;
    const passiveDateInput = $("passiveIncomeDate");
    if (passiveDateInput) {
        const todayValue = toDateInputValue(today);
        passiveDateInput.min = todayValue;
        passiveDateInput.value = toDateInputValue(passiveIncomeAsOf);
        on(passiveDateInput, "change", (e) => {
            const raw = e.target.value;
            const fallback = startOfToday();
            const parsed = raw ? parseDateInput(raw, fallback) : fallback;
            const clamped = Math.max(parsed, fallback);
            passiveIncomeAsOf = clamped;
            e.target.value = toDateInputValue(clamped);
            updatePassiveIncome();
        });
    }
    setupProfilePickers();
    setupPassiveIncomeAssetPicker();
    const scenarioToggle = $("scenarioEventsToggle");
    if (scenarioToggle) {
        scenarioToggle.checked = !!scenarioEventsEnabled;
        on(scenarioToggle, "change", (e) => applyScenarioEventsEnabled(e.target.checked));
    }
    updateScenarioEventsUI();
    const bandSelect = $("taxBandSelect");
    if (bandSelect)
        on(bandSelect, "change", (e) => {
            const band = e.target.value;
            const cfg = getTaxBandConfig(band);
            taxSettings = {
                ...taxSettings,
                band,
                incomeAllowance: cfg.defaultAllowances.income,
                dividendAllowance: cfg.defaultAllowances.dividend,
                capitalAllowance: cfg.defaultAllowances.capital,
            };
            applyTaxSettingsChanges({ refreshUI: true, clearCalculator: true });
        });
    [
        { id: "taxIncomeAllowance", key: "incomeAllowance" },
        { id: "taxDividendAllowance", key: "dividendAllowance" },
        { id: "taxCapitalAllowance", key: "capitalAllowance" },
    ].forEach(({ id, key }) => {
        const input = $(id);
        if (!input)
            return;
        on(input, "change", () => {
            const val = toNonNegativeNumber(input.value, taxSettings[key]);
            taxSettings = { ...taxSettings, [key]: val };
            input.value = Number(val.toFixed(2)).toString();
            applyTaxSettingsChanges({ clearCalculator: true });
        });
    });
    const taxAssetSelect = $("taxAssetSelect");
    if (taxAssetSelect)
        on(taxAssetSelect, "change", () => {
            updateTaxCalculatorInputs();
            clearTaxCalculatorResult();
        });
    const taxScenarioSelect = $("taxScenario");
    if (taxScenarioSelect)
        on(taxScenarioSelect, "change", () => clearTaxCalculatorResult());
    buildAssetHeader();
    renderAssets();
    renderIncomes();
    renderExpenses();
    renderLiabilities();
    renderEvents();
    renderSnapshots();
    updateEmptyStates();
    renderProfileOptions();
    updateFireFormInputs();
    refreshFireProjection();
    on($("profileSelect"), "change", (e) => switchProfile(e.target.value, { showFeedback: true }));
    const inflEl = $("inflationRate");
    if (inflEl)
        inflEl.value = inflationRate;
    const inflForm = $("inflationForm");
    if (inflForm)
        on(inflForm, "submit", (e) => {
            e.preventDefault();
            const val = parseFloat($("inflationRate").value);
            inflationRate = isFinite(val) ? val : 2.5;
            saveCurrentProfile();
            persist();
            updateInflationImpactCard();
        });
    const addProfileHandler = () => {
        showPrompt("New profile name", "", (name) => addProfile(name || `Profile ${profiles.length + 1}`));
    };
    const renameProfileHandler = () => {
        showPrompt("Edit profile name", activeProfile?.name || "", (name) => renameActiveProfile(name));
    };
    const deleteProfileHandler = () => {
        if (profiles.length <= 1) {
            showAlert("At least one profile is required.");
            return;
        }
        showConfirm(`Delete profile "${activeProfile?.name || ""}"?`, () => deleteActiveProfile());
    };
    ["addProfileBtn", "addProfileBtnMobile"].forEach((id) => {
        const el = $(id);
        if (el)
            on(el, "click", addProfileHandler);
    });
    ["renameProfileBtn", "renameProfileBtnMobile"].forEach((id) => {
        const el = $(id);
        if (el)
            on(el, "click", renameProfileHandler);
    });
    ["deleteProfileBtn", "deleteProfileBtnMobile"].forEach((id) => {
        const el = $(id);
        if (el)
            on(el, "click", deleteProfileHandler);
    });
    // Hide Start Now if returning user (has at least one asset)
    const startBtn = $("startNowBtn");
    if (startBtn)
        startBtn.classList.toggle("hidden", assets.length > 0 || liabilities.length > 0);
    updatePassiveIncome();
    // Mobile menu
    const sidebar = $("sidebar"), overlay = $("overlay");
    const scheduleBrandLogoResize = () => {
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => requestAnimationFrame(sizeBrandLogo));
        }
        else {
            setTimeout(sizeBrandLogo, 50);
        }
    };
    const setMenuState = (open) => {
        if (!sidebar || !overlay)
            return;
        $("menu-toggle")?.setAttribute("aria-expanded", String(open));
        const hideSidebar = !open;
        sidebar.classList.toggle("-translate-x-full", hideSidebar);
        const hideOverlay = hideSidebar || window.innerWidth >= 768;
        overlay.classList.toggle("hidden", hideOverlay);
        const body = document.body;
        const lockScroll = open && window.innerWidth < 768;
        if (body) {
            body.classList.toggle("mobile-nav-open", lockScroll);
            if (lockScroll) {
                body.style.overflow = "hidden";
                body.style.touchAction = "none";
            }
            else {
                body.style.overflow = "";
                body.style.touchAction = "";
            }
        }
        if (!hideSidebar || window.innerWidth >= 768) {
            scheduleBrandLogoResize();
        }
    };
    const toggleMenu = () => {
        if (!sidebar)
            return;
        const isHidden = sidebar.classList.contains("-translate-x-full");
        setMenuState(isHidden);
    };
    on($("menu-toggle"), "click", toggleMenu);
    on(overlay, "click", () => setMenuState(false));
    on(window, "resize", () => {
        if (window.innerWidth >= 768)
            setMenuState(false);
        updateMobileHeaderOffset();
        updateChartContainers();
    });
    if ($("newSnapshot"))
        on($("newSnapshot"), "click", () => {
            const card = $("saveSnapshotCard");
            if (card.classList.contains("collapsed"))
                card.querySelector("h3").click();
            $("snapshotName").focus();
            card.scrollIntoView({ block: "center" });
        });
    const resetBtn = $("wealthChartReset");
    if (resetBtn)
        on(resetBtn, "click", () => {
            if (!wealthChart)
                return;
            try {
                if (typeof wealthChart.resetZoom === "function") {
                    wealthChart.resetZoom();
                }
            }
            catch (_) { }
            $("forecastOverview")?.querySelector("button:last-child")?.click();
        });
    const brandHome = $("brandHome");
    if (brandHome)
        on(brandHome, "click", () => {
            const seen = localStorage.getItem(LS.welcome) === "1";
            const disabled = isFirstTimeContentHidden();
            if (!seen && !disabled) {
                navigateTo("welcome");
                try {
                    localStorage.setItem(LS.welcome, "1");
                }
                catch (_) { }
            }
            else {
                navigateTo("data-entry");
            }
            if (window.innerWidth < 768)
                toggleMenu();
        });
    let longPressTimer = null;
    let longPressTarget = null;
    const clearLongPress = () => {
        if (longPressTimer)
            clearTimeout(longPressTimer);
        longPressTimer = null;
        longPressTarget = null;
    };
    const triggerRowLongPressEdit = (eventTarget) => {
        const row = eventTarget?.closest?.("tr[data-long-press-action][data-index]");
        if (!row)
            return;
        const interactive = eventTarget?.closest?.("button, a, input, select, textarea, label, [role='button'], [data-action]");
        if (interactive)
            return;
        const { longPressAction, index } = row.dataset;
        longPressTarget = row;
        longPressTimer = setTimeout(() => {
            if (longPressTarget !== row)
                return;
            showFinancialRowEditor(longPressAction, index);
            clearLongPress();
        }, TABLE_ROW_LONG_PRESS_MS);
    };
    on(document, "pointerdown", (e) => {
        if (!e.isPrimary || e.pointerType !== "touch")
            return;
        clearLongPress();
        triggerRowLongPressEdit(e.target);
    });
    on(document, "pointerup", clearLongPress);
    on(document, "pointercancel", clearLongPress);
    on(document, "pointerleave", clearLongPress);
    on(document, "contextmenu", (e) => {
        if (!e.target?.closest?.("tr[data-long-press-action][data-index]"))
            return;
        e.preventDefault();
    });
    on(document, "selectstart", (e) => {
        if (!e.target?.closest?.("tr[data-long-press-action][data-index]"))
            return;
        e.preventDefault();
    });
    // Global click handlers (nav, tabs, actions, modal close)
    on(document, "click", (e) => {
        // Sortable asset table headers
        const sortTh = e.target.closest("#assetTableHeader th[data-sort]");
        if (sortTh) {
            const key = sortTh.dataset.sort;
            if (assetSort.key === key)
                assetSort.dir = assetSort.dir === "asc" ? "desc" : "asc";
            else {
                assetSort.key = key;
                assetSort.dir = "asc";
            }
            buildAssetHeader();
            renderAssets();
            return;
        }
        const stressTh = e.target.closest("#stressEventsTableHeader th[data-sort]");
        if (stressTh) {
            const key = stressTh.dataset.sort;
            if (stressSort.key === key)
                stressSort.dir = stressSort.dir === "asc" ? "desc" : "asc";
            else {
                stressSort.key = key;
                stressSort.dir = "asc";
            }
            buildStressHeader();
            renderStressEvents();
            return;
        }
        const navBtn = e.target.closest("nav button[data-target]");
        if (navBtn) {
            navigateTo(navBtn.dataset.target);
            if (window.innerWidth < 768)
                toggleMenu();
        }
        const tabBtn = e.target.closest(".tab-btn[data-tab-target]");
        if (tabBtn) {
            document
                .querySelectorAll(".tab-btn")
                .forEach((b) => b.classList.remove("tab-btn-active"));
            document
                .querySelectorAll(".tab-content")
                .forEach((c) => c.classList.add("hidden"));
            tabBtn.classList.add("tab-btn-active");
            $(tabBtn.dataset.tabTarget).classList.remove("hidden");
        }
        if (e.target.closest('[data-action="close-modal"]'))
            closeModal();
        if (!e.target.closest("[data-snapshot-menu]") &&
            !e.target.closest('[data-action="toggle-snapshot-actions"]')) {
            closeSnapshotActionMenus();
        }
        const action = e.target.closest("[data-action]");
        if (action) {
            const { action: act, index } = action.dataset;
            switch (act) {
                case "create-profile":
                    {
                        showPrompt("New profile name", "", (name) => addProfile(name || `Profile ${profiles.length + 1}`));
                    }
                    break;
                case "edit-asset":
                case "edit-income":
                case "edit-expense":
                case "edit-liability":
                    showFinancialRowEditor(act, index);
                    break;
                case "delete-asset":
                    showConfirm("Are you sure you want to delete this asset?", () => {
                        assets.splice(+index, 1);
                        invalidateTaxCache();
                        renderAssets();
                        renderEvents();
                        updateWealthChart();
                        updateEmptyStates();
                    });
                    break;
                case "delete-income":
                    showConfirm("Are you sure you want to delete this income source?", () => {
                        incomes.splice(+index, 1);
                        renderIncomes();
                        updateWealthChart();
                        updateEmptyStates();
                    });
                    break;
                case "delete-expense":
                    showConfirm("Are you sure you want to delete this expense?", () => {
                        expenses.splice(+index, 1);
                        renderExpenses();
                        updateWealthChart();
                        updateEmptyStates();
                    });
                    break;
                case "delete-liability":
                    showConfirm("Are you sure you want to delete this liability?", () => {
                        liabilities.splice(+index, 1);
                        renderLiabilities();
                        updateWealthChart();
                        updateEmptyStates();
                    });
                    break;
                case "view-snapshot":
                    {
                        closeSnapshotActionMenus();
                        const s = snapshots[+index];
                        if (s)
                            showSnapshotDetails(s);
                    }
                    break;
                case "rename-snapshot":
                    {
                        closeSnapshotActionMenus();
                        const snap = snapshots[+index];
                        if (!snap)
                            break;
                        showPrompt("Rename snapshot", snap.name, (name) => {
                            const newName = name || snap.name;
                            if (!newName)
                                return;
                            snap.name = newName;
                            persist();
                            renderSnapshots();
                        });
                    }
                    break;
                case "delete-snapshot":
                    closeSnapshotActionMenus();
                    showConfirm("Are you sure you want to delete this snapshot?", () => {
                        snapshots.splice(+index, 1);
                        if (snapshots.length <= SNAPSHOT_DISPLAY_LIMIT) {
                            showAllSnapshots = false;
                        }
                        persist();
                        renderSnapshots();
                        updateEmptyStates();
                    });
                    break;
                case "toggle-snapshot-actions":
                    {
                        const menu = document.querySelector(`[data-snapshot-menu="${index}"]`);
                        if (!menu)
                            break;
                        const shouldOpen = menu.classList.contains("hidden");
                        closeSnapshotActionMenus();
                        if (shouldOpen) {
                            menu.classList.remove("hidden");
                            action.setAttribute("aria-expanded", "true");
                        }
                    }
                    break;
                case "toggle-snapshot-list":
                    showAllSnapshots = !showAllSnapshots;
                    renderSnapshots();
                    break;
                case "edit-event":
                    showEditEvent(+index);
                    break;
                case "delete-event":
                    showConfirm("Are you sure you want to delete this event?", () => {
                        simEvents.splice(+index, 1);
                        renderEvents();
                        updateEmptyStates();
                    });
                    break;
                case "take-snapshot":
                    {
                        const input = $("snapshotName");
                        if (!input.checkValidity()) {
                            input.reportValidity();
                            return;
                        }
                        if (assets.length === 0) {
                            showAlert("Add at least one asset before saving a snapshot.");
                            return;
                        }
                        const name = input.value.trim();
                        const detailed = assets.map((a) => ({
                            name: a.name,
                            value: calculateCurrentValue(a),
                        }));
                        const total = detailed.reduce((sum, a) => sum + a.value, 0);
                        // A tab may have been open across one or more month boundaries.
                        const scenarios = buildForecastScenarios(null, { includeBreakdown: true });
                        snapshots.push({
                            name,
                            date: new Date().toISOString(),
                            value: total,
                            netWorth: calculateNetWorth(),
                            assets: detailed,
                            forecast: getSnapshotForecastSeries(scenarios),
                            goalAchievementDates: getGoalAchievementDatesFromScenarios(scenarios),
                        });
                        showAllSnapshots = false;
                        persist();
                        renderSnapshots();
                        updateEmptyStates();
                        input.value = "";
                        showAlert("Snapshot taken successfully");
                    }
                    break;
                case "export-data":
                    {
                        persist();
                        const selectedIds = profilePickers.export
                            ? getProfilePickerSelection("export")
                            : profiles.map((p) => String(p.id));
                        const selectedProfilesRaw = profiles.filter((p) => selectedIds.includes(String(p.id)));
                        if (selectedProfilesRaw.length === 0) {
                            showAlert("Select at least one profile to export.");
                            return;
                        }
                        const hasAny = selectedProfilesRaw.some((p) => (p.assets?.length || 0) > 0 ||
                            (p.incomes?.length || 0) > 0 ||
                            (p.expenses?.length || 0) > 0 ||
                            (p.liabilities?.length || 0) > 0 ||
                            (p.snapshots?.length || 0) > 0 ||
                            (p.simEvents?.length || 0) > 0);
                        if (!hasAny) {
                            showAlert("No data to export yet. Add assets, liabilities, events, or snapshots first.");
                            return;
                        }
                        const passwordInput = getLatestById("exportPassword");
                        const password = passwordInput ? passwordInput.value : "";
                        const activeId = selectedProfilesRaw.find((p) => p.id == activeProfile?.id)?.id ||
                            selectedProfilesRaw[0]?.id ||
                            null;
                        const exportProfiles = selectedProfilesRaw.map((profile) => ({
                            ...profile,
                            taxSettings: normalizeTaxSettings(profile.taxSettings),
                            mobileNavSticky: sanitizeMobileNavSticky(Object.prototype.hasOwnProperty.call(profile, "mobileNavSticky")
                                ? profile.mobileNavSticky
                                : readStoredMobileNavSticky()),
                            firstTimeContentHidden: isFirstTimeContentHidden(profile),
                            assets: ensureArray(profile.assets).map((asset) => {
                                if (!asset || typeof asset !== "object")
                                    return asset;
                                return {
                                    ...asset,
                                    depositDay: DEFAULT_DEPOSIT_DAY,
                                };
                            }),
                            incomes: ensureArray(profile.incomes),
                            expenses: ensureArray(profile.expenses),
                        }));
                        const dataToExport = {
                            profiles: exportProfiles,
                            activeProfileId: activeId,
                        };
                        let payload = JSON.stringify(dataToExport);
                        if (password)
                            payload = CryptoJS.AES.encrypt(payload, password).toString();
                        const blob = new Blob([payload], {
                            type: "application/json",
                        });
                        const url = URL.createObjectURL(blob);
                        const now = new Date();
                        const pad = (n) => String(n).padStart(2, "0");
                        const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `wealthtrack-data-${dateStr}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        closeAllProfilePickers();
                        showAlert("Data exported successfully");
                    }
                    break;
                case "import-data":
                    {
                        const fi = $("importFile");
                        if (!fi || fi.files.length === 0) {
                            showAlert("Please select a file to import first.");
                            return;
                        }
                        const file = fi.files[0];
                        const passwordInput = getLatestById("importPassword");
                        const password = passwordInput ? passwordInput.value : "";
                        const pickerState = profilePickers.import;
                        const selectedIds = pickerState && pickerState.optionIds.size > 0
                            ? getProfilePickerSelection("import")
                            : null;
                        const importToken = getImportFileToken(file);
                        const executeImport = (raw) => {
                            try {
                                const parsed = parseImportPayload(raw, password);
                                const idSet = selectedIds
                                    ? new Set(selectedIds.map((id) => String(id)))
                                    : null;
                                const filteredProfiles = idSet
                                    ? parsed.profiles.filter((p) => idSet.has(String(p.id)))
                                    : parsed.profiles;
                                const hasPickerSelection = pickerState && pickerState.optionIds.size > 0;
                                if (hasPickerSelection && (!idSet || idSet.size === 0)) {
                                    showAlert("Select at least one profile to import.");
                                    return;
                                }
                                if (filteredProfiles.length === 0) {
                                    showAlert("Select at least one profile to import.");
                                    return;
                                }
                                const nextActiveId = idSet && !idSet.has(String(parsed.activeProfileId))
                                    ? filteredProfiles[0]?.id
                                    : parsed.activeProfileId;
                                profiles = filteredProfiles.map((profile) => ({ ...profile }));
                                profiles.forEach((profile) => {
                                    if (!profile || typeof profile !== "object")
                                        return;
                                    if (Object.prototype.hasOwnProperty.call(profile, "firstTimeContentHidden")) {
                                        profile.firstTimeContentHidden =
                                            !!profile.firstTimeContentHidden;
                                    }
                                    else {
                                        profile.firstTimeContentHidden = getStoredFirstTimeHidden();
                                    }
                                    if (Object.prototype.hasOwnProperty.call(profile, "mobileNavSticky")) {
                                        profile.mobileNavSticky = sanitizeMobileNavSticky(profile.mobileNavSticky, readStoredMobileNavSticky());
                                    }
                                    else {
                                        profile.mobileNavSticky = readStoredMobileNavSticky();
                                    }
                                });
                                activeProfile =
                                    profiles.find((p) => p.id == nextActiveId) || profiles[0];
                                assets = activeProfile.assets || [];
                                incomes = activeProfile.incomes || [];
                                expenses = activeProfile.expenses || [];
                                liabilities = activeProfile.liabilities || [];
                                snapshots = activeProfile.snapshots || [];
                                simEvents = activeProfile.simEvents || [];
                                goalValue = activeProfile.goalValue || 0;
                                goalTargetDate = activeProfile.goalTargetDate || null;
                                inflationRate =
                                    activeProfile.inflationRate != null
                                        ? activeProfile.inflationRate
                                        : 2.5;
                                fireExpenses =
                                    activeProfile.fireExpenses != null
                                        ? activeProfile.fireExpenses
                                        : 0;
                                fireExpensesFrequency =
                                    activeProfile.fireExpensesFrequency === "monthly"
                                        ? "monthly"
                                        : "annual";
                                fireWithdrawalRate =
                                    activeProfile.fireWithdrawalRate > 0
                                        ? activeProfile.fireWithdrawalRate
                                        : 4;
                                fireProjectionYears =
                                    activeProfile.fireProjectionYears &&
                                        activeProfile.fireProjectionYears > 0
                                        ? activeProfile.fireProjectionYears
                                        : 30;
                                fireLastInputs =
                                    fireExpenses > 0 && fireWithdrawalRate > 0
                                        ? {
                                            annualExpenses: fireExpenses,
                                            withdrawalRate: fireWithdrawalRate,
                                        }
                                        : null;
                                fireForecastCosts =
                                    activeProfile.fireForecastCosts != null
                                        ? activeProfile.fireForecastCosts
                                        : 0;
                                fireForecastFrequency =
                                    activeProfile.fireForecastFrequency === "monthly"
                                        ? "monthly"
                                        : "annual";
                                fireForecastInflation =
                                    activeProfile.fireForecastInflation >= 0
                                        ? activeProfile.fireForecastInflation
                                        : 2.5;
                                fireForecastRetireDate =
                                    activeProfile.fireForecastRetireDate &&
                                        isFinite(activeProfile.fireForecastRetireDate)
                                        ? activeProfile.fireForecastRetireDate
                                        : null;
                                activeProfile.fireForecastCosts = fireForecastCosts;
                                activeProfile.fireForecastFrequency = fireForecastFrequency;
                                activeProfile.fireForecastInflation = fireForecastInflation;
                                activeProfile.fireForecastRetireDate = fireForecastRetireDate;
                                taxSettings = normalizeTaxSettings(activeProfile.taxSettings);
                                activeProfile.taxSettings = taxSettings;
                                invalidateTaxCache();
                                updateTaxSettingsUI();
                                applyProfilePreferences(activeProfile);
                                applyFirstTimeContentHidden(isFirstTimeContentHidden(activeProfile), { persistProfile: false });
                                const inflEl = $("inflationRate");
                                if (inflEl)
                                    inflEl.value = inflationRate;
                                $("goalValue").value = goalValue || "";
                                $("goalYear").value = goalTargetDate
                                    ? new Date(goalTargetDate).getFullYear()
                                    : "";
                                updateFireFormInputs();
                                updateFireForecastInputs();
                                updateGoalButton();
                                normalizeData();
                                renderAssets();
                                renderIncomes();
                                renderExpenses();
                                renderLiabilities();
                                renderEvents();
                                renderSnapshots();
                                updateWealthChart();
                                updateSnapshotChart();
                                renderAssetBreakdownChart();
                                updatePassiveIncome();
                                updateEmptyStates();
                                refreshFireProjection();
                                updateFireForecastCard();
                                persist();
                                renderProfileOptions();
                                fi.value = "";
                                document
                                    .querySelectorAll("[data-import-filename]")
                                    .forEach((el) => (el.textContent = "No file chosen"));
                                resetProfilePicker("import");
                                importFileContent = null;
                                importFileToken = null;
                                closeAllProfilePickers();
                                showAlert("Data imported successfully", () => {
                                    navigateTo("data-entry");
                                    updateEmptyStates();
                                });
                            }
                            catch (err) {
                                console.error(err);
                                showAlert("Error importing file. Check password or file format.");
                            }
                        };
                        if (importFileToken === importToken &&
                            typeof importFileContent === "string") {
                            executeImport(importFileContent);
                        }
                        else {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                                importFileContent = ev.target.result;
                                importFileToken = importToken;
                                executeImport(importFileContent);
                            };
                            reader.onerror = () => {
                                showAlert("Error importing file. Check password or file format.");
                            };
                            reader.readAsText(file);
                        }
                    }
                    break;
                case "clear-data":
                    showConfirm("This will erase all locally stored data. Continue?", () => {
                        localStorage.clear();
                        location.reload();
                    });
                    break;
            }
        }
    });
    on($("themeToggle"), "change", (e) => applyDarkMode(e.target.checked, { withTransition: true }));
    on($("goalBtn"), "click", () => {
        const prevGoalValue = goalValue;
        const prevGoalTargetDate = goalTargetDate;
        const nextGoalValue = parseFloat($("goalValue").value) || 0;
        const yr = parseInt($("goalYear").value);
        const nextGoalTargetDate = yr ? new Date(yr, 11, 31).getTime() : null;
        goalValue = nextGoalValue;
        goalTargetDate = nextGoalTargetDate;
        persist();
        updateWealthChart();
        updateEmptyStates();
        updateGoalButton();
        const goalChanged = prevGoalValue !== goalValue || prevGoalTargetDate !== goalTargetDate;
        if (!goalChanged)
            return;
        if (goalValue > 0) {
            const messageParts = ["Your wealth goal has been updated."].filter(Boolean);
            showAlert(messageParts.join(" "));
        }
        else {
            showAlert("Your wealth goal has been cleared.");
        }
    });
    const importInput = $("importFile");
    if (importInput)
        on(importInput, "change", (e) => {
            const file = e.target.files[0] || null;
            const name = file?.name || "No file chosen";
            document
                .querySelectorAll("[data-import-filename]")
                .forEach((el) => (el.textContent = name));
            if (!file) {
                importFileContent = null;
                importFileToken = null;
                resetProfilePicker("import");
                return;
            }
            importFileToken = getImportFileToken(file);
            const reader = new FileReader();
            reader.onload = (ev) => {
                importFileContent = ev.target.result;
                attemptImportPreview();
            };
            reader.onerror = () => {
                importFileContent = null;
                importFileToken = null;
                resetProfilePicker("import", "Unable to read the selected file", {
                    hint: "Please choose a different file to continue.",
                });
            };
            reader.readAsText(file);
        });
    document.querySelectorAll('[id="importPassword"]').forEach((el) => on(el, "input", () => {
        if (importFileContent != null)
            attemptImportPreview();
    }));
    // Theme choice handlers
    const themeSel = document.getElementById("themeSelect");
    if (themeSel)
        on(themeSel, "change", (e) => applyThemeChoice(e.target.value));
    const navStickyToggle = document.getElementById("mobileNavStickyToggle");
    if (navStickyToggle) {
        navStickyToggle.checked = isMobileNavSticky;
        on(navStickyToggle, "change", (e) => applyMobileNavSticky(e.target.checked));
    }
    // First-time content toggle
    const welcomeToggle = $("welcomeToggle");
    updateFirstTimeContentVisibility(isFirstTimeContentHidden());
    if (welcomeToggle) {
        on(welcomeToggle, "change", (e) => {
            const show = e.target.checked;
            const hide = !show;
            applyFirstTimeContentHidden(hide);
            if (hide && $("welcome").classList.contains("active"))
                navigateTo("data-entry");
        });
    }
    // Enable collapsible cards
    setupCardCollapsing();
    // Remove stray leading whitespace from card headings for consistent layout
    normalizeCardHeadings();
    renderChangelogCard();
    // Brand logo sizing
    sizeBrandLogo();
    on(window, "resize", sizeBrandLogo);
    // Form submissions
    document
        .querySelectorAll("form")
        .forEach((f) => on(f, "submit", handleFormSubmit));
    const stressToggle = $("stressAssetsToggle");
    const stressMenu = $("stressAssetsMenu");
    if (stressToggle && stressMenu) {
        on(stressToggle, "click", () => stressMenu.classList.toggle("hidden"));
        on(stressMenu, "change", (e) => {
            const cb = e.target;
            if (cb && cb.type === "checkbox") {
                const id = Number(cb.dataset.id);
                if (cb.checked)
                    stressAssetIds.add(id);
                else
                    stressAssetIds.delete(id);
                updateStressAssetsButtonLabel();
            }
        });
        on(document, "click", (e) => {
            if (!stressMenu.contains(e.target) &&
                e.target !== stressToggle &&
                !stressToggle.contains(e.target)) {
                stressMenu.classList.add("hidden");
            }
        });
    }
    const fpDate = $("futurePortfolioDate");
    if (fpDate) {
        fpDate.min = toDateInputValue(Date.now());
        on(fpDate, "change", () => updateFuturePortfolioCard());
    }
    const fpScenario = $("futurePortfolioScenario");
    if (fpScenario)
        on(fpScenario, "change", () => updateFuturePortfolioCard());
    // First-run welcome routing
    const seen = localStorage.getItem(LS.welcome) === "1";
    const storedViewId = (() => {
        try {
            return localStorage.getItem(LS.view);
        }
        catch (_) {
            return null;
        }
    })();
    const storedSection = storedViewId
        ? document.getElementById(storedViewId)
        : null;
    const hasStoredSection = storedSection && storedSection.classList.contains("content-section");
    if (!seen && !isFirstTimeContentHidden()) {
        navigateTo("welcome");
        localStorage.setItem(LS.welcome, "1");
    }
    else if (hasStoredSection) {
        navigateTo(storedViewId);
    }
    else {
        navigateTo("data-entry");
    }
    updateFuturePortfolioCard();
    async function renderChangelogCard() {
        const card = document.getElementById("changelogCard");
        if (!card)
            return;
        const list = card.querySelector("[data-changelog-list]");
        if (!list)
            return;
        const emptyState = card.querySelector("[data-changelog-empty]");
        const errorState = card.querySelector("[data-changelog-error]");
        list.innerHTML = "";
        if (emptyState)
            emptyState.classList.add("hidden");
        if (errorState)
            errorState.classList.add("hidden");
        try {
            const entries = await fetchChangelogEntries();
            if (!entries.length) {
                if (emptyState)
                    emptyState.classList.remove("hidden");
                return;
            }
            const recentEntries = entries
                .slice()
                .sort((a, b) => compareAppVersions(b.version, a.version))
                .slice(0, 5);
            recentEntries.forEach((entry) => {
                const section = document.createElement("div");
                section.className = "space-y-2";
                const heading = document.createElement("p");
                heading.className = "font-semibold text-gray-900 dark:text-gray-100";
                const formattedDate = formatChangelogDate(entry.date);
                heading.textContent = formattedDate
                    ? `Version ${entry.version}: ${formattedDate}`
                    : `Version ${entry.version}`;
                section.appendChild(heading);
                const listEl = document.createElement("ul");
                listEl.className =
                    "list-disc pl-5 space-y-1 text-sm text-gray-700 dark:text-gray-300";
                entry.changes.forEach((change) => {
                    const item = document.createElement("li");
                    item.textContent = change;
                    listEl.appendChild(item);
                });
                section.appendChild(listEl);
                list.appendChild(section);
            });
        }
        catch (_) {
            if (errorState)
                errorState.classList.remove("hidden");
        }
    }
    async function handleAppUpdateRequest(button) {
        if (!button)
            return;
        const originalLabel = button.getAttribute("data-default-label") || button.textContent.trim();
        button.setAttribute("data-default-label", originalLabel);
        const renderBusyContent = (label) => `<span class="flex items-center justify-center gap-2">
        <span
          class="inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
          aria-hidden="true"
        ></span>
        <span>${label}</span>
      </span>`;
        const setBusyState = (label) => {
            button.innerHTML = renderBusyContent(label);
            button.disabled = true;
            button.setAttribute("aria-busy", "true");
        };
        const resetButtonState = () => {
            button.textContent = originalLabel;
            button.disabled = false;
            button.removeAttribute("aria-busy");
        };
        let updateResolved = false;
        let timeoutId = null;
        const cancelTimeout = () => {
            if (timeoutId === null)
                return;
            clearTimeout(timeoutId);
            timeoutId = null;
        };
        const markResolved = () => {
            if (updateResolved)
                return false;
            updateResolved = true;
            cancelTimeout();
            return true;
        };
        const finishWithAlert = (message) => {
            if (!markResolved())
                return;
            resetButtonState();
            showAlert(message);
        };
        const controllerVersionPromise = getControllerVersionFromServiceWorker({
            refresh: true,
        });
        const fetchLatestAppVersion = async () => {
            try {
                const response = await fetch("assets/version.json", {
                    cache: "no-store",
                });
                if (!response || !response.ok)
                    return null;
                const data = await response.json();
                if (!data || typeof data.version !== "string")
                    return null;
                return normalizeAppVersion(data.version);
            }
            catch (_) {
                return null;
            }
        };
        const getDisplayedAppVersion = () => {
            const el = document.querySelector("[data-app-version]");
            if (!el || typeof el.textContent !== "string")
                return null;
            return normalizeAppVersion(el.textContent);
        };
        const initialDisplayedVersion = getDisplayedAppVersion();
        const buildUpdateSummaryContent = (summary, changesByVersion) => {
            const wrapper = document.createElement("div");
            wrapper.className = "space-y-4 text-left";
            const summaryParagraph = document.createElement("p");
            summaryParagraph.className = "text-base text-gray-700 dark:text-gray-200";
            summaryParagraph.textContent = summary;
            wrapper.appendChild(summaryParagraph);
            changesByVersion.forEach((entry) => {
                const section = document.createElement("div");
                section.className = "space-y-2";
                const heading = document.createElement("p");
                heading.className = "font-semibold text-gray-900 dark:text-gray-100";
                const formattedDate = formatChangelogDate(entry.date);
                heading.textContent = formattedDate
                    ? `Version ${entry.version}: ${formattedDate}`
                    : `Version ${entry.version}`;
                section.appendChild(heading);
                const list = document.createElement("ul");
                list.className =
                    "list-disc pl-5 space-y-1 text-sm text-gray-700 dark:text-gray-300";
                entry.changes.forEach((change) => {
                    const item = document.createElement("li");
                    item.textContent = change;
                    list.appendChild(item);
                });
                section.appendChild(list);
                wrapper.appendChild(section);
            });
            const reloadNote = document.createElement("p");
            reloadNote.className = "text-xs text-gray-500 dark:text-gray-400";
            reloadNote.textContent =
                "WealthTrack will reload to finish applying the update.";
            wrapper.appendChild(reloadNote);
            return wrapper;
        };
        const notifyUpdateComplete = async () => {
            const controllerVersion = await controllerVersionPromise;
            if (!markResolved())
                return;
            const latestVersion = await fetchLatestAppVersion();
            let previousVersion = controllerVersion ||
                initialDisplayedVersion ||
                getDisplayedAppVersion();
            if (latestVersion &&
                previousVersion &&
                compareAppVersions(previousVersion, latestVersion) >= 0 &&
                initialDisplayedVersion &&
                compareAppVersions(initialDisplayedVersion, latestVersion) === -1) {
                previousVersion = initialDisplayedVersion;
            }
            if (latestVersion) {
                document.querySelectorAll("[data-app-version]").forEach((el) => {
                    el.textContent = latestVersion;
                });
            }
            resetButtonState();
            try {
                button.focus({ preventScroll: true });
            }
            catch (_) {
                button.focus();
            }
            const hasVersion = typeof latestVersion === "string" && latestVersion;
            const versionAdvanced = hasVersion &&
                (!previousVersion ||
                    compareAppVersions(previousVersion, latestVersion) === -1);
            if (versionAdvanced) {
                const changelogEntries = await fetchChangelogEntries();
                const relevantChanges = filterChangelogForUpdate(changelogEntries, previousVersion, latestVersion);
                if (relevantChanges.length) {
                    const summaryMessage = previousVersion
                        ? `WealthTrack has been updated to version ${latestVersion}. Here's what's new since version ${previousVersion}.`
                        : `WealthTrack has been updated to version ${latestVersion}. Here's what's new.`;
                    const content = buildUpdateSummaryContent(summaryMessage, relevantChanges);
                    showAlert(content, () => window.location.reload());
                    return;
                }
            }
            const message = hasVersion
                ? previousVersion &&
                    hasVersion &&
                    compareAppVersions(previousVersion, latestVersion) === 0
                    ? `You're already using the latest version of WealthTrack (version ${latestVersion}).`
                    : `WealthTrack has been updated to version ${latestVersion}.`
                : "WealthTrack has been updated to the latest version.";
            showAlert(message, () => window.location.reload());
        };
        if (!("serviceWorker" in navigator)) {
            finishWithAlert("Automatic updates aren't supported in this browser. Please refresh manually to get the latest version.");
            return;
        }
        const waitForInstalled = (worker) => new Promise((resolve, reject) => {
            if (!worker) {
                resolve();
                return;
            }
            if (worker.state === "installed" || worker.state === "activated") {
                resolve();
                return;
            }
            if (worker.state === "redundant") {
                reject(new Error("Service worker install failed"));
                return;
            }
            const onStateChange = () => {
                if (worker.state === "installed" || worker.state === "activated") {
                    worker.removeEventListener("statechange", onStateChange);
                    resolve();
                }
                else if (worker.state === "redundant") {
                    worker.removeEventListener("statechange", onStateChange);
                    reject(new Error("Service worker install failed"));
                }
            };
            worker.addEventListener("statechange", onStateChange);
        });
        const waitForActivation = (worker) => new Promise((resolve, reject) => {
            if (!worker) {
                resolve();
                return;
            }
            if (worker.state === "activated") {
                resolve();
                return;
            }
            if (worker.state === "redundant") {
                reject(new Error("Service worker became redundant"));
                return;
            }
            const onStateChange = () => {
                if (worker.state === "activated") {
                    worker.removeEventListener("statechange", onStateChange);
                    resolve();
                }
                else if (worker.state === "redundant") {
                    worker.removeEventListener("statechange", onStateChange);
                    reject(new Error("Service worker became redundant"));
                }
            };
            worker.addEventListener("statechange", onStateChange);
        });
        const waitForControllerChange = () => new Promise((resolve) => {
            let resolved = false;
            const finish = () => {
                if (resolved)
                    return;
                resolved = true;
                navigator.serviceWorker.removeEventListener("controllerchange", finish);
                resolve();
            };
            navigator.serviceWorker.addEventListener("controllerchange", finish);
            setTimeout(finish, 5000);
        });
        const waitForRegistration = async () => {
            try {
                const reg = await navigator.serviceWorker.getRegistration();
                if (reg)
                    return reg;
            }
            catch (_) {
                /* ignore */
            }
            try {
                return await navigator.serviceWorker.ready;
            }
            catch (_) {
                return null;
            }
        };
        const waitForNewWorker = (registration) => new Promise((resolve) => {
            if (registration.installing) {
                resolve(registration.installing);
                return;
            }
            const handleUpdateFound = () => {
                const worker = registration.installing || registration.waiting;
                if (!worker)
                    return;
                registration.removeEventListener("updatefound", handleUpdateFound);
                resolve(worker);
            };
            registration.addEventListener("updatefound", handleUpdateFound);
            setTimeout(() => {
                registration.removeEventListener("updatefound", handleUpdateFound);
                resolve(registration.installing || registration.waiting || null);
            }, 10000);
        });
        const activateWorker = async (worker) => {
            if (updateResolved)
                return true;
            if (!worker)
                return false;
            try {
                setBusyState("Downloading update…");
                await waitForInstalled(worker);
                if (updateResolved)
                    return true;
            }
            catch (err) {
                console.error("Update install failed", err);
                finishWithAlert("We couldn't finish installing the update. Please try again later.");
                return true;
            }
            setBusyState("Installing update…");
            const controllerChange = waitForControllerChange();
            try {
                worker.postMessage({ type: "SKIP_WAITING" });
            }
            catch (err) {
                console.error("Failed to notify service worker", err);
            }
            try {
                await waitForActivation(worker);
                if (updateResolved)
                    return true;
            }
            catch (err) {
                console.error("Update activation failed", err);
                finishWithAlert("We couldn't activate the update. Please try again later.");
                return true;
            }
            setBusyState("Finalizing update…");
            await controllerChange;
            if (updateResolved)
                return true;
            await notifyUpdateComplete();
            return true;
        };
        setBusyState("Checking…");
        cancelTimeout();
        timeoutId = setTimeout(() => {
            console.warn("Update request timed out after 30 seconds");
            finishWithAlert("Checking for updates failed. Please try again later.");
        }, 30000);
        try {
            const registration = await waitForRegistration();
            if (updateResolved)
                return;
            if (!registration) {
                finishWithAlert("We couldn't reach the update service. Please refresh manually to check for updates.");
                return;
            }
            if (registration.waiting) {
                await activateWorker(registration.waiting);
                return;
            }
            if (registration.installing) {
                const applied = await activateWorker(registration.installing);
                if (applied)
                    return;
            }
            const newWorkerPromise = waitForNewWorker(registration);
            try {
                await registration.update();
            }
            catch (err) {
                console.error("Service worker update failed", err);
            }
            if (updateResolved)
                return;
            const newWorker = await newWorkerPromise;
            if (updateResolved)
                return;
            if (newWorker) {
                await activateWorker(newWorker);
                return;
            }
            finishWithAlert("You're already using the latest version of WealthTrack.");
        }
        catch (error) {
            console.error("Update check failed", error);
            finishWithAlert("We couldn't complete the update check. Please try again later.");
        }
    }
    // Welcome buttons
    document.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn)
            return;
        switch (btn.dataset.action) {
            case "start-now":
                localStorage.setItem(LS.onboardPending, "1");
                navigateTo("data-entry", { expandCards: true });
                break;
            case "focus-asset-form":
                {
                    closeModal();
                    navigateTo("data-entry", { expandCards: true });
                    const el = $("assetName");
                    if (el) {
                        try {
                            el.scrollIntoView({ behavior: "smooth", block: "center" });
                            el.focus({ preventScroll: true });
                        }
                        catch (_) {
                            el.focus();
                        }
                    }
                }
                break;
            case "focus-goal":
                {
                    closeModal();
                    navigateTo("data-entry", { expandCards: true });
                    const el = $("goalValue");
                    if (el) {
                        try {
                            el.scrollIntoView({ behavior: "smooth", block: "center" });
                            el.focus({ preventScroll: true });
                        }
                        catch (_) {
                            el.focus();
                        }
                    }
                }
                break;
            case "go-assets":
                closeModal();
                navigateTo("data-entry", { expandCards: true });
                break;
            case "go-forecasts":
                closeModal();
                navigateTo("forecasts", { expandCards: true });
                break;
            case "go-insights":
                closeModal();
                navigateTo("portfolio-analysis", { expandCards: true });
                break;
            case "go-settings":
                closeModal();
                navigateTo("settings", { expandCards: true });
                break;
            case "open-tour":
                {
                    const tpl = document.importNode($("tpl-quick-tour").content, true);
                    openModalNode(tpl);
                }
                break;
            case "load-demo":
                loadDemoData();
                break;
            case "close-modal":
                closeModal();
                break;
            case "update-app":
                handleAppUpdateRequest(btn);
                break;
        }
    });
});
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("service-worker.js").catch((error) => {
            console.error("Service worker registration failed:", error);
        });
    });
}
/* c8 ignore stop */

// Generated from src/ts/testing.ts. Do not edit here.
"use strict";
if (typeof module !== "undefined") {
    module.exports = {
        goalWindow, resolvePortfolioIcon, snapshotTimeline, snapshotYear,
        // Functions
        normalizeData,
        generateRandomEvents,
        calculateNetWorth,
        calculatePassiveWorth,
        buildForecastScenarios,
        updateTotals,
        updateTaxSettingsUI,
        computeAssetTaxDetails,
        applyPassiveGrowth,
        annualIncomeAtBalance,
        applyEventToValue,
        calculateCurrentValue,
        calculateCurrentLiability,
        calculatePassiveAssetValueAt,
        getImportFileToken,
        storageKey,
        save,
        load,
        getLocalStorageItem,
        migrateStorageKeys,
        getStoredFirstTimeHidden,
        setStoredFirstTimeHidden,
        isFirstTimeContentHidden,
        applyFirstTimeContentHidden,
        normalizeCardHeadings,
        setImportProfileHint,
        closeProfilePicker,
        closeAllProfilePickers,
        updateProfilePickerSummary,
        populateProfilePickerOptions,
        resetProfilePicker,
        getProfilePickerSelection,
        getPassiveEligibleAssets,
        sanitizeThemeChoice,
        sanitizeMobileNavSticky,
        readStoredMobileNavSticky,
        applyMobileNavSticky,
        applyThemeChoice,
        applyDarkMode,
        applyProfilePreferences,
        ensureArray,
        sanitizePassiveSelection,
        loadPassiveAssetSelection,
        normalizeImportedProfile,
        prepareImportedProfiles,
        parseImportPayload,
        saveCurrentProfile,
        persist,
        clampDepositDay,
        daysInMonth,
        buildDepositDate,
        addMonthsForDeposit,
        firstDepositOnOrAfter,
        createDepositIterator,
        startOfToday,
        toTimestamp,
        parseDateInput,
        toDateInputValue,
        getStartDate,
        liabilityBalanceAfterMonths,
        getGoalTargetYear,
        getGoalHorizonYears,
        updateForecastRecommendationsCard,
        minimumSalePrice,
        getSnapshotForecastSeries,
        getGoalAchievementDatesFromScenarios,
        getCurrentGoalAchievementDates,
        describeGoalDateImpact,
        getPassiveIncomeTargetDate,
        updatePassiveIncome,
        updateFireForecastCard,
        refreshFireProjection,
        runStressTest,
        forecastGoalDate,
        updateGoalButton,
        applyTaxSettingsChanges,
        clearTaxCalculatorResult,
        // State (for testing)
        getAssets: () => assets,
        setAssets: (val) => {
            assets = val;
        },
        getIncomes: () => incomes,
        setIncomes: (val) => {
            incomes = val;
        },
        getExpenses: () => expenses,
        setExpenses: (val) => {
            expenses = val;
        },
        getLiabilities: () => liabilities,
        setLiabilities: (val) => {
            liabilities = val;
        },
        getSimEvents: () => simEvents,
        setSimEvents: (val) => {
            simEvents = val;
        },
        getScenarioEventsEnabled: () => scenarioEventsEnabled,
        setScenarioEventsEnabled: (val) => {
            scenarioEventsEnabled = !!val;
        },
        setGoalTargetDate: (value) => { goalTargetDate = value; },
        getGoalValue: () => goalValue,
        setGoalValue: (val) => {
            goalValue = val;
        },
        getInflationRate: () => inflationRate,
        setInflationRate: (val) => {
            inflationRate = val;
        },
        getTaxSettings: () => taxSettings,
        setTaxSettings: (val) => {
            taxSettings = val;
        },
        invalidateTaxCache: () => {
            taxComputationCache = null;
        },
    };
}
