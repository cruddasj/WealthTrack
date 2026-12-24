const fontKey = storageKey("font");
const fontSelect = $("fontSelect");
if (fontSelect) {
  fontSelect.value = getLocalStorageItem(fontKey) || "Open Sans";
  if (!fontSelect.value) fontSelect.value = "Open Sans";
  document.documentElement.dataset.font = fontSelect.value;
}

const sanitizeThemeChoice = (val) =>
  val === "inverted" || val === "glass" ? val : "default";

const sanitizeMobileNavSticky = (value, fallback = true) =>
  value == null ? fallback : !!value;

const readStoredMobileNavSticky = () =>
  getLocalStorageItem(LS.mobileNavSticky) !== "0";

let currentThemeChoice = sanitizeThemeChoice(
  getLocalStorageItem(LS.themeChoice) || "default",
);
let isDarkMode = getLocalStorageItem(LS.theme) === "1";
let isMobileNavSticky = sanitizeMobileNavSticky(
  readStoredMobileNavSticky(),
  true,
);

const updateCurrencySymbols = () => {
  document.querySelectorAll("[data-currency-symbol]").forEach((el) => {
    el.textContent = GBP_CURRENCY.symbol;
  });
  document.querySelectorAll("template").forEach((tpl) => {
    const fragment = tpl.content;
    if (!fragment) return;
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
  if (body) body.classList.toggle("mobile-header-static", !normalized);
  const toggle = document.getElementById("mobileNavStickyToggle") as HTMLInputElement;
  if (toggle && toggle.checked !== normalized) toggle.checked = normalized;
  if (activeProfile) activeProfile.mobileNavSticky = normalized;
  if (persistChoice) {
    try {
      localStorage.setItem(LS.mobileNavSticky, normalized ? "1" : "0");
    } catch (_) {}
    if (activeProfile) persist();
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
