function setupBackupPicker() {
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
      $("importMode").value = "add";
      resetProfilePicker("import");
      importFileContent = null;
      importFileToken = getImportFileToken(file);
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (importInput.files[0] !== file) return;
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
  document.querySelectorAll('[id="importPassword"]').forEach((el) =>
    on(el, "input", () => {
      if (importFileContent != null) attemptImportPreview();
    }),
  );
}

function handleExportData() {
  saveCurrentProfile();
  const selectedIds = profilePickers.export
    ? getProfilePickerSelection("export")
    : profiles.map((p) => String(p.id));
  const selectedProfilesRaw = profiles.filter((p) =>
    selectedIds.includes(String(p.id)),
  );
  if (selectedProfilesRaw.length === 0) {
    showAlert("Select at least one profile to export.");
    return;
  }
  const passwordInput = getLatestById("exportPassword");
  const password = passwordInput ? passwordInput.value : "";
  const activeId =
    selectedProfilesRaw.find((p) => p.id == activeProfile?.id)?.id ?? selectedProfilesRaw[0].id;
  // Persist keys for inactive profiles too, so later exports match.
  for (const profile of selectedProfilesRaw) prepareAssetMetadata(ensureArray(profile.assets), "unknown");
  persist();
  const exportProfiles = selectedProfilesRaw.map((profile) => ({
    ...profile,
    taxSettings: normalizeTaxSettings(profile.taxSettings),
    mobileNavSticky: sanitizeMobileNavSticky(
      Object.prototype.hasOwnProperty.call(profile, "mobileNavSticky")
        ? profile.mobileNavSticky
        : readStoredMobileNavSticky(),
    ),
    firstTimeContentHidden: isFirstTimeContentHidden(profile),
    assets: ensureArray(profile.assets).map((asset) => {
      if (!asset || typeof asset !== "object") return asset;
      return {
        ...asset,
        depositDay: DEFAULT_DEPOSIT_DAY,
      };
    }),
    incomes: ensureArray(profile.incomes),
    expenses: ensureArray(profile.expenses),
  }));
  const dataToExport = {
    schemaVersion: BACKUP_VERSION,
    appVersion: RUNNING_VERSION,
    exportedAt: new Date().toISOString(),
    currency: "GBP",
    profiles: exportProfiles,
    font: fontSelect?.value,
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

function handleImportData() {
  const fi = $("importFile");
  if (!fi || fi.files.length === 0) {
    showAlert("Please select a file to import first.");
    return;
  }
  const file = fi.files[0];
  const passwordInput = getLatestById("importPassword");
  const password = passwordInput ? passwordInput.value : "";
  const pickerState = profilePickers.import;
  const selectedIds =
    pickerState && pickerState.optionIds.size > 0
      ? getProfilePickerSelection("import")
      : null;
  const importToken = getImportFileToken(file);
  const executeImport = (raw) => {
    try {
      const parsed = parseImportPayload(raw, password);
      const chosen = parsed.profiles.filter((_, index) =>
        !selectedIds || selectedIds.includes(String(index)));
      if (!chosen.length) return showAlert("Select at least one profile to import.");
      reviewImport(chosen, parsed.activeProfileId, parsed.font);
    } catch (err) {
      console.error(err);
      showAlert(
        err instanceof BackupFormatError ? err.message : "Error importing file. Check password or file format.",
      );
    }
  };
  if (
    importFileToken === importToken &&
    typeof importFileContent === "string"
  ) {
    executeImport(importFileContent);
  } else {
    const reader = new FileReader();
    reader.onload = (ev) => {
      importFileContent = ev.target.result;
      importFileToken = importToken;
      executeImport(importFileContent);
    };
    reader.onerror = () => {
      showAlert(
        "Error importing file. Check password or file format.",
      );
    };
    reader.readAsText(file);
  }
}

function handleClearData() {
  showConfirm(
    "This will erase all locally stored data. Continue?",
    () => {
      localStorage.clear();
      location.reload();
    },
  );
}
