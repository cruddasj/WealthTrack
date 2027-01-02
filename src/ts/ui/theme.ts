function applyThemeChoice(val, { persistChoice = true } = {}) {
  currentThemeChoice = sanitizeThemeChoice(val);
  const root = document.documentElement;
  ["theme-inverted", "theme-glass"].forEach((cls) =>
    root.classList.remove(cls),
  );
  if (currentThemeChoice === "inverted") root.classList.add("theme-inverted");
  if (currentThemeChoice === "glass") root.classList.add("theme-glass");
  const select = document.getElementById("themeSelect") as HTMLSelectElement;
  if (select && select.value !== currentThemeChoice)
    select.value = currentThemeChoice;
  if (activeProfile) activeProfile.themeChoice = currentThemeChoice;
  if (persistChoice) {
    try {
      localStorage.setItem(LS.themeChoice, currentThemeChoice);
    } catch (_) {}
    if (activeProfile) persist();
  }
  // Refresh charts for any spacing/colour changes
  try {
    updateChartTheme();
  } catch (_) {}
}

function applyDarkMode(
  enabled,
  { persistChoice = true, withTransition = false } = {},
) {
  isDarkMode = !!enabled;
  const root = document.documentElement;
  if (withTransition) root.classList.add("theme-transition");
  root.classList.toggle("dark", isDarkMode);
  if (withTransition) {
    setTimeout(() => root.classList.remove("theme-transition"), 500);
  } else {
    root.classList.remove("theme-transition");
  }
  if (typeof Chart !== "undefined") {
    Chart.defaults.color = isDarkMode ? "#ffffff" : "#374151";
  }
  try {
    updateChartTheme();
  } catch (_) {}
  const toggle = document.getElementById("themeToggle") as HTMLInputElement;
  if (toggle && toggle.checked !== isDarkMode) toggle.checked = isDarkMode;
  if (activeProfile) activeProfile.darkMode = isDarkMode;
  if (persistChoice) {
    try {
      localStorage.setItem(LS.theme, isDarkMode ? "1" : "0");
    } catch (_) {}
    if (activeProfile) persist();
  }
}

function normalizeCardIconColour(value?: string) {
  return ["green", "blue", "purple", "amber", "rose"].includes(value) ? value : "default";
}

function applyCardIconColour(value?: string) {
  const colour = normalizeCardIconColour(value);
  document.documentElement.dataset.cardIcons = colour;
  const picker = $("cardIconColour");
  if (picker) picker.value = colour;
}

function applyProfilePreferences(profile) {
  applyCardIconColour(profile?.cardIconColour);
  updateCurrencySymbols();

  const storedThemeChoice = localStorage.getItem(LS.themeChoice) || "default";
  const themePref =
    profile?.themeChoice != null && profile.themeChoice !== ""
      ? profile.themeChoice
      : storedThemeChoice;
  applyThemeChoice(themePref, { persistChoice: false });
  if (profile) profile.themeChoice = currentThemeChoice;

  const storedDarkRaw = localStorage.getItem(LS.theme);
  const darkPref =
    profile?.darkMode == null ? storedDarkRaw === "1" : !!profile.darkMode;
  applyDarkMode(darkPref, { persistChoice: false, withTransition: false });
  if (profile) profile.darkMode = isDarkMode;

  const storedNavPref = readStoredMobileNavSticky();
  const navPref = profile
    ? sanitizeMobileNavSticky(profile.mobileNavSticky, storedNavPref)
    : storedNavPref;
  applyMobileNavSticky(navPref, { persistChoice: false });
  if (profile) profile.mobileNavSticky = isMobileNavSticky;
}

// Passive income summary (based on expected returns)
