function normalizeBackupProfile(profile, index = 0): Profile {
  const normalized = normalizeProfile(profile, index);
  normalized.assets = normalized.assets.map(asset => asset && typeof asset === "object"
    ? { ...asset, depositDay: DEFAULT_DEPOSIT_DAY }
    : asset);
  return normalized;
}

function prepareImportedProfiles(data) {
  const font = fontSelect && Array.from(fontSelect.options as HTMLOptionsCollection)
    .some(option => option.value === data?.font) ? data.font : undefined;
  if (Array.isArray(data?.profiles) && data.profiles.length > 0) {
    const normalized = data.profiles.map((profile, index) =>
      normalizeBackupProfile(profile, index),
    );
    const activeCandidate = data?.activeProfileId;
    const active =
      normalized.find((p) => p.id == activeCandidate)?.id ??
      normalized[0]?.id ??
      null;
    return { font, profiles: normalized, activeProfileId: active };
  }
  const fallbackProfile = normalizeBackupProfile(
    {
      ...data,
      name: data?.name || data?.profileName || "Imported",
    },
    0,
  );
  return { font, profiles: [fallbackProfile], activeProfileId: fallbackProfile.id };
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
  for (const profile of parsed.profiles) {
    if (profile.incomeMonths != null) validateIncomeMonths(profile.incomeMonths);
    for (const loan of profile.liabilities) {
      if (loan.rateEnd != null && !validCalendarDate(loan.rateEnd))
        throw new BackupFormatError("Invalid borrowing rate end date.");
    }
    for (const asset of profile.assets) {
      if (asset.payoutAtMaturity != null && !validCalendarDate(asset.payoutAtMaturity))
        throw new BackupFormatError("Invalid maturity payout date for " + asset.name + ".");
      const term = asset.guarantee;
      if (term != null && (!Number.isFinite(term.rate) || term.rate < 0 || (term.until !== null && !validCalendarDate(term.until)) ||
          (term.scheduled !== undefined && typeof term.scheduled !== "boolean") ||
          (term.cash !== undefined && typeof term.cash !== "boolean")))
        throw new BackupFormatError("Invalid guaranteed return for " + asset.name + ".");
    }
    validateMaturityInstructions(profile.assets);
    prepareAssetMetadata(profile.assets, "imported");
  }
  return { ...parsed, appVersion: data.appVersion, exportedAt: data.exportedAt, versioned: data.schemaVersion === BACKUP_VERSION };
}
