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
    ...(profile?.isDemo === true ? { isDemo: true } : {}),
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
  const font = fontSelect && Array.from(fontSelect.options as HTMLOptionsCollection)
    .some(option => option.value === data?.font) ? data.font : undefined;
  if (Array.isArray(data?.profiles) && data.profiles.length > 0) {
    const normalized = data.profiles.map((profile, index) =>
      normalizeImportedProfile(profile, index),
    );
    const activeCandidate = data?.activeProfileId;
    const active =
      normalized.find((p) => p.id == activeCandidate)?.id ??
      normalized[0]?.id ??
      null;
    return { font, profiles: normalized, activeProfileId: active };
  }
  const fallbackProfile = normalizeImportedProfile(
    {
      ...data,
      name: data?.name || data?.profileName || "Imported",
    },
    0,
  );
  return { font, profiles: [fallbackProfile], activeProfileId: fallbackProfile.id };
}

const BACKUP_VERSION = 1;

function createAssetKey(): string {
  // randomUUID requires a secure context, but local HTTP previews also need IDs.
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(bytes, (b, i) =>
    ([4, 6, 8, 10].includes(i) ? "-" : "") + b.toString(16).padStart(2, "0")).join("");
}

const assetKeyPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
function prepareAssetMetadata(items: Asset[], source: "unknown" | "imported") {
  const keys = new Set<string>();
  for (const asset of items) {
    if (!asset || typeof asset !== "object") continue;
    if (!assetKeyPattern.test(asset.assetKey || "") || keys.has(asset.assetKey.toLowerCase())) {
      asset.assetKey = createAssetKey();
    }
    keys.add(asset.assetKey.toLowerCase());
    asset.valuationDate ??= null;
    asset.dataSource ??= source;
  }
}

class BackupFormatError extends Error {}

function checkBackupMetadata(data) {
  if (data.schemaVersion !== BACKUP_VERSION) {
    throw new BackupFormatError("Unsupported backup version. Check for WealthTrack updates.");
  }
  if (data.currency !== "GBP") throw new BackupFormatError("WealthTrack only supports GBP backups.");
  const ids = new Set<string>();
  for (const profile of data.profiles) {
    const keys = new Set<string>();
    if (profile.id == null || profile.id === "" || ids.has(String(profile.id)) ||
        typeof profile.name !== "string" || !Array.isArray(profile.assets)) {
      throw new BackupFormatError("Invalid backup profile or duplicate profile ID.");
    }
    ids.add(String(profile.id));
    for (const asset of profile.assets) {
      const date = asset.valuationDate;
      if (typeof asset.assetKey !== "string" || !assetKeyPattern.test(asset.assetKey) ||
          keys.has(asset.assetKey.toLowerCase()) || typeof asset.name !== "string" ||
          !Number.isFinite(asset.value) || !["manual", "imported", "unknown"].includes(asset.dataSource) ||
          (date !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
            new Date(date).toISOString().slice(0, 10) !== date))) {
        throw new BackupFormatError("Invalid asset details or duplicate asset key in backup.");
      }
      keys.add(asset.assetKey.toLowerCase());
    }
  }
  if (!ids.has(String(data.activeProfileId)) || typeof data.appVersion !== "string" ||
      !data.appVersion || typeof data.exportedAt !== "string" || !Number.isFinite(Date.parse(data.exportedAt))) {
    throw new BackupFormatError("Invalid backup metadata.");
  }
}

function parseImportPayload(rawContent, password) {
  let json = rawContent;
  if (password) {
    const bytes = CryptoJS.AES.decrypt(json, password);
    json = bytes.toString(CryptoJS.enc.Utf8);
    if (!json) throw new Error("Decryption failed");
  }
  const data = JSON.parse(json);
  const entries = data?.profiles ?? [data];
  const lists = ["assets", "liabilities", "expenses", "incomes", "snapshots", "simEvents"];
  const isRecord = item => item && typeof item === "object" && !Array.isArray(item);
  const validProfile = p => {
    if (!isRecord(p) || (p.name != null && typeof p.name !== "string")) return false;
    if (p.id != null && !["number", "string"].includes(typeof p.id)) return false;
    if (!p.name && !p.profileName && p.goalValue == null && !lists.some(key => key in p)) return false;
    return lists.every(key => p[key] == null || (Array.isArray(p[key]) && p[key].every(isRecord)));
  };
  if (!Array.isArray(entries) || !entries.length || !entries.every(validProfile)) {
    throw new Error("Invalid WealthTrack profiles");
  }
  if ("schemaVersion" in data) checkBackupMetadata(data);
  const parsed = prepareImportedProfiles(data);
  for (const profile of parsed.profiles) prepareAssetMetadata(profile.assets, "imported");
  return parsed;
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
    // Legacy files have no stable IDs. Select by file position across parses.
    populateProfilePickerOptions("import", parsed.profiles.map((p, id) => ({ id, name: p.name })));
  } catch (error) {
    if (error instanceof BackupFormatError) {
      resetProfilePicker("import", "Cannot import backup", { hint: error.message });
      return;
    }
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

function uniqueProfileName(name: string, existing: Profile[]) {
  const names = new Set(existing.map(p => p.name.trim().toLowerCase()));
  let candidate = name.trim() || "Imported";
  for (let n = 2; names.has(candidate.toLowerCase()); n++) candidate = (name.trim() || "Imported") + " (" + n + ")";
  return candidate;
}

function reviewImport(incoming: Profile[], activeId: string | number, font?: string) {
  const replace = $("importMode").value === "replace";
  const next = replace ? [] : [...profiles];
  const copies = incoming.map(profile => {
    let id = profile.id;
    if (next.some(p => p.id == id)) {
      id = Date.now();
      while (next.some(p => p.id == id)) id++;
    }
    const copy = { ...profile, id, name: uniqueProfileName(profile.name, next) };
    next.push(copy);
    return copy;
  });
  const selected = copies[incoming.findIndex(p => p.id == activeId)] ?? copies[0];
  const review = document.importNode($("tpl-confirm").content, true);
  const message = review.querySelector("[data-text]");
  message.className = "import-review";
  const title = document.createElement("strong");
  title.textContent = replace ? "Replace all local profiles?" : "Add profiles from backup?";
  const count = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");
  const note = document.createElement("p");
  note.textContent = replace
    ? "This removes " + count(profiles.length, "local profile") + " and all saved snapshots. Export a backup first if you need them."
    : "Your existing profiles stay in place. Matching names are numbered.";
  message.append(title, note);
  const list = document.createElement("ul");
  for (const p of copies) {
    const item = document.createElement("li");
    const counts = document.createElement("small");
    counts.textContent = [count(p.assets.length, "asset"), count(p.liabilities.length, "debt"),
      count(p.incomes.length, "income source"), count(p.expenses.length, "expense"), count(p.snapshots.length, "snapshot")].join(" · ");
    item.append(p.name, counts);
    list.append(item);
  }
  message.append(list);
  const confirm = review.querySelector("[data-confirm]");
  confirm.className = replace ? "btn btn-red" : "btn btn-green";
  confirm.textContent = replace ? "Replace all" : "Add profiles";
  review.querySelector("[data-cancel]").onclick = closeModal;
  confirm.onclick = () => {
    const previous = profiles;
    const previousId = activeProfile?.id;
    try {
      profiles = next;
      switchProfile(selected.id);
    } catch (error) {
      // Switching renders and persists the profile. Restore the previous
      // collection if a malformed record fails during that process.
      profiles = previous;
      activeProfile = null;
      if (previousId != null) switchProfile(previousId);
      else persist();
      console.error(error);
      showAlert("Could not import these profiles. Check the file and available browser storage.");
      return;
    }
    if (replace && fontSelect && font) {
      fontSelect.value = font;
      fontSelect.dispatchEvent(new Event("change"));
    }
    $("importMode").value = "add";
    $("importFile").value = "";
    $("importPassword").value = "";
    document.querySelectorAll("[data-import-filename]").forEach(el => el.textContent = "No file chosen");
    resetProfilePicker("import");
    importFileContent = null;
    importFileToken = null;
    closeAllProfilePickers();
    showAlert("Data imported successfully", () => navigateTo("data-entry"));
  };
  openModalNode(review);
}
