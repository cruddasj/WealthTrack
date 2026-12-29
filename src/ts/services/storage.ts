/* c8 ignore start */
function normalizeSchedule(item: ScheduledItem) {
  const added = toTimestamp(item.dateAdded) ?? Date.now();
  item.dateAdded = added;
  const existingExplicit = calendarTime(item.explicitStartDate);
  const start = calendarTime(item.startDate);
  const inferredExplicit =
    existingExplicit != null
      ? existingExplicit
      : start != null && start !== added
        ? start
        : null;
  item.explicitStartDate = inferredExplicit;
  item.startDate = start ?? added;
}

function normalizeData() {
  assets.forEach((a) => {
    if (!a || typeof a !== "object") return;
    normalizeSchedule(a);
    if (a.originalDeposit == null) a.originalDeposit = 0;
    if (!a.frequency) a.frequency = "none";
    if (a.monthlyDeposit == null)
      a.monthlyDeposit = monthlyFrom(a.frequency, a.originalDeposit);
    a.depositDay = DEFAULT_DEPOSIT_DAY;
    a.depositLimit = normalizeDepositLimit(a.depositLimit);
    const ret = parseFloat(String(a.return)) || 0;
    if (a.lowGrowth == null) a.lowGrowth = ret;
    if (a.highGrowth == null) a.highGrowth = ret;
    a.annualFeeRate = toNonNegativeNumber(a.annualFeeRate, 0);
    a.annualFeeCap = toNonNegativeNumber(a.annualFeeCap, 0);
    if (a.includeInPassive === undefined) a.includeInPassive = true;
    if (a.excludeNetCashflow === undefined) a.excludeNetCashflow = false;
    a.taxTreatment = normalizeTaxTreatment(a.taxTreatment);
  });
  function normalizeCashFlow(item: CashFlow) {
    if (!item || typeof item !== "object") return;
    normalizeSchedule(item);
    item.frequency ||= "monthly";
    item.amount ??= 0;
    item.monthlyAmount ??= monthlyFrom(item.frequency, item.amount);
  }
  incomes.forEach(normalizeCashFlow);
  expenses.forEach(normalizeCashFlow);
  liabilities.forEach((l) => {
    if (!l || typeof l !== "object") return;
    normalizeSchedule(l);
    if (l.originalPayment == null) l.originalPayment = 0;
    if (!l.frequency) l.frequency = "none";
    if (l.monthlyPayment == null)
      l.monthlyPayment = monthlyFrom(l.frequency, l.originalPayment);
    if (l.value == null) l.value = 0;
    if (l.interest == null) l.interest = 0;
  });
  simEvents.forEach((ev) => {
    if (!ev) return;
    if (ev.assetId != null) ev.assetId = Number(ev.assetId);
    ev.isPercent = !!ev.isPercent;
    ev.date = calendarTime(ev.date) ?? ev.date;
  });
  simEvents.sort((a, b) => a.date - b.date);
  invalidateTaxCache();
}

function initProfiles() {
  const raw = localStorage.getItem(LS.profiles);
  const stored = raw && JSON.parse(raw);
  const id = localStorage.getItem(LS.activeProfile);
  try {
    localStorage.removeItem(storageKey("currency"));
    localStorage.removeItem("currency");
  } catch (_) {}
  profiles = Array.isArray(stored) && stored.length
    ? stored.map(migrateStoredProfile)
    : [loadLegacyProfile()];
  const selected = profiles.find(p => p.id == id) ?? profiles[0];
  activateProfile(selected);
  // Avoid rewriting large snapshot histories on every startup.
  const migrated = JSON.stringify(profiles);
  if (migrated !== raw) localStorage.setItem(LS.profiles, migrated);
  localStorage.setItem(LS.activeProfile, String(selected.id));
}
initProfiles();
