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

function validCalendarDate(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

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
      const numbers = ["originalDeposit", "lowGrowth", "return", "highGrowth", "annualFeeRate", "annualFeeCap"];
      if (numbers.some(key => asset[key] !== undefined && !Number.isFinite(asset[key])) ||
          (asset.frequency != null && !["none", "monthly", "quarterly", "yearly"].includes(asset.frequency)) ||
          (asset.depositLimit != null && (!Number.isSafeInteger(asset.depositLimit) || asset.depositLimit < 1)) ||
          ["cashAtMaturity", "excludeNetCashflow"].some(key => key in asset && typeof asset[key] !== "boolean")) {
        throw new BackupFormatError("Invalid growth, fee or contribution settings for " + asset.name + ".");
      }
      if (typeof asset.assetKey !== "string" || !assetKeyPattern.test(asset.assetKey) ||
          keys.has(asset.assetKey.toLowerCase()) || typeof asset.name !== "string" ||
          !Number.isFinite(asset.value) || !["manual", "imported", "unknown"].includes(asset.dataSource) ||
          (date !== null && !validCalendarDate(date))) {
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

function validateIncomeMonths(months: IncomeMonth[]) {
  const seen = new Set<string>();
  if (!Array.isArray(months)) throw new BackupFormatError("Invalid income history.");
  for (const entry of months) {
    if (!entry || typeof entry.month !== "string" || !validCalendarDate(entry.month + "-01") || seen.has(entry.month) ||
        !Array.isArray(entry.estimates) || !Array.isArray(entry.payments) || !entry.payments.length)
      throw new BackupFormatError("Invalid or duplicate income month.");
    seen.add(entry.month);
    const keys = new Set<string>();
    for (const row of entry.estimates) {
      if (!row || typeof row.key !== "string" || !assetKeyPattern.test(row.key) || keys.has(row.key) ||
          typeof row.name !== "string" || !Number.isSafeInteger(row.pence))
        throw new BackupFormatError("Invalid account estimate.");
      keys.add(row.key);
    }
    for (const payment of entry.payments) {
      if (!payment || !keys.has(payment.key) || !validCalendarDate(payment.date) ||
          !payment.date.startsWith(entry.month + "-") || !["Interest", "Dividend"].includes(payment.kind) ||
          !Number.isSafeInteger(payment.pence) || payment.pence <= 0)
        throw new BackupFormatError("Invalid income payment.");
    }
  }
}

function validateMaturityInstructions(holdings: Asset[]) {
  for (const asset of holdings) {
    const term = asset.guarantee;
    if (!term) continue;
    const validTarget = (key: string) => typeof key === "string" && assetKeyPattern.test(key) &&
      !!maturityTarget(asset, key, holdings);
    if ((term.balanceTo !== undefined && (!term.cash || !validTarget(term.balanceTo))) ||
        (term.depositTo !== undefined && (!term.until || (term.depositTo !== "stop" && !validTarget(term.depositTo))))) {
      throw new BackupFormatError("Include a valid ongoing destination for the maturity instructions on " + asset.name + ".");
    }
  }
}
