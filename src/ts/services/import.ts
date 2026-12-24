const fmtDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
}).format;

const ensureArray = (value) => (Array.isArray(value) ? value : []);

const sanitizePassiveSelection = (raw) => {
  if (raw == null) return null;
  const source = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.ids)
      ? raw.ids
      : null;
  if (!Array.isArray(source)) return null;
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
  const rawSelection =
    profile.passiveIncomeAssetSelection ?? profile.passiveIncomeSelection;
  const normalized = sanitizePassiveSelection(rawSelection);
  if (normalized === null) {
    passiveAssetSelection = null;
    profile.passiveIncomeAssetSelection = null;
    return;
  }
  profile.passiveIncomeAssetSelection = normalized;
  passiveAssetSelection = new Set(normalized);
}

function normalizeImportedProfile(profile, index = 0): Profile {
  const baseId =
    profile?.id != null && profile.id !== "" ? profile.id : Date.now() + index;
  return {
    id: baseId,
    name: profile?.name || `Profile ${index + 1}`,
    assets: ensureArray(profile?.assets).map((asset) => {
      if (!asset || typeof asset !== "object") return asset;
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
    fireExpensesFrequency:
      profile?.fireExpensesFrequency === "monthly" ? "monthly" : "annual",
    fireWithdrawalRate:
      profile?.fireWithdrawalRate > 0 ? profile.fireWithdrawalRate : 4,
    fireProjectionYears:
      profile?.fireProjectionYears > 0 ? profile.fireProjectionYears : 30,
    fireForecastCosts:
      profile?.fireForecastCosts != null ? profile.fireForecastCosts : 0,
    fireForecastFrequency:
      profile?.fireForecastFrequency === "monthly" ? "monthly" : "annual",
    fireForecastInflation:
      profile?.fireForecastInflation >= 0 ? profile.fireForecastInflation : 2.5,
    fireForecastRetireDate:
      profile?.fireForecastRetireDate != null &&
      isFinite(profile.fireForecastRetireDate)
        ? profile.fireForecastRetireDate
        : null,
    taxSettings: normalizeTaxSettings(profile?.taxSettings),
    themeChoice: sanitizeThemeChoice(profile?.themeChoice),
    darkMode: !!profile?.darkMode,
    passiveIncomeAssetSelection: sanitizePassiveSelection(
      profile?.passiveIncomeAssetSelection ?? profile?.passiveIncomeSelection,
    ),
    firstTimeContentHidden:
      profile &&
      Object.prototype.hasOwnProperty.call(profile, "firstTimeContentHidden")
        ? !!profile.firstTimeContentHidden
        : getStoredFirstTimeHidden(),
    mobileNavSticky: sanitizeMobileNavSticky(
      profile?.mobileNavSticky,
      readStoredMobileNavSticky(),
    ),
    scenarioEventsEnabled:
      profile?.scenarioEventsEnabled != null
        ? !!profile.scenarioEventsEnabled
        : true,
  };
}

function prepareImportedProfiles(data) {
  if (Array.isArray(data?.profiles) && data.profiles.length > 0) {
    const normalized = data.profiles.map((profile, index) =>
      normalizeImportedProfile(profile, index),
    );
    const activeCandidate = data?.activeProfileId;
    const active =
      normalized.find((p) => p.id == activeCandidate)?.id ||
      normalized[0]?.id ||
      null;
    return { profiles: normalized, activeProfileId: active };
  }
  const fallbackProfile = normalizeImportedProfile(
    {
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
    },
    0,
  );
  return { profiles: [fallbackProfile], activeProfileId: fallbackProfile.id };
}

function parseImportPayload(rawContent, password) {
  let json = rawContent;
  if (password) {
    const bytes = CryptoJS.AES.decrypt(json, password);
    json = bytes.toString(CryptoJS.enc.Utf8);
    if (!json) throw new Error("Decryption failed");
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
  } catch (_) {
    if (password) {
      resetProfilePicker(
        "import",
        "Enter the correct password to preview profiles",
        {
          hint: "Unable to decrypt with the current password. Adjust the password to preview profiles.",
        },
      );
    } else {
      resetProfilePicker("import", "Select a file to choose profiles", {
        hint: "Provide the file password if it was encrypted to preview its profiles.",
      });
    }
  }
}

function saveCurrentProfile() {
  if (!activeProfile) return;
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
  } else {
    activeProfile.passiveIncomeAssetSelection = Array.from(
      passiveAssetSelection,
    );
  }
}
function persist() {
  saveCurrentProfile();
  save(LS.profiles, profiles);
  if (activeProfile) localStorage.setItem(LS.activeProfile, String(activeProfile.id));
}

function updateGoalButton() {
  const btn = $("goalBtn");
  if (btn) btn.textContent = goalValue > 0 && goalTargetDate ? "Update" : "Set";
}
