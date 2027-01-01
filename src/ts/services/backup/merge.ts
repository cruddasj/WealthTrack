// A review is read-only. Each selected operation runs against a fresh copy on confirmation.
interface ImportChange {
  label: string;
  detail: string;
  selected: boolean;
  incomeMonth?: boolean;
  apply?: (target: Profile) => void;
}

function importChanges(local: Profile, incoming: Profile) {
  const changes: ImportChange[] = [];
  const keys = new Map<string, number>();
  local.assets.forEach((asset, i) => {
    const id = asset.assetKey?.toLowerCase();
    if (!id) return;
    if (keys.has(id)) throw new BackupFormatError("Duplicate local asset IDs. Export a fresh backup to assign unique IDs before updating.");
    keys.set(id, i);
  });
  const named = (item: Asset) => item.name.trim().toLowerCase();
  const sameName = new Set(local.assets.map(named));
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const asset of incoming.assets) {
    if (seen.has(named(asset))) repeated.add(named(asset));
    seen.add(named(asset));
  }
  let added = 0, modified = 0, unchanged = 0;
  const matched = new Set<number>();
  for (const asset of incoming.assets) {
    const index = asset.assetKey ? keys.get(asset.assetKey.toLowerCase()) : undefined;
    if (index == null) {
      added++;
      const ambiguous = sameName.has(named(asset)) || repeated.has(named(asset));
      changes.push({
        label: asset.name + " · New asset",
        detail: fmtCurrency(asset.value) + (ambiguous ? " · Same name, different ID. Adds a separate asset." : ""),
        selected: false,
        apply(target) {
          // Older event and passive-income references use dateAdded as an identifier.
          let dateAdded = Number.isSafeInteger(asset.dateAdded) ? asset.dateAdded : Date.now();
          while (target.assets.some(a => a.dateAdded === dateAdded)) {
            dateAdded = Number.isSafeInteger(dateAdded + 1) ? dateAdded + 1 : Date.now();
          }
          target.assets.push({ ...asset, dateAdded, startDate: getStartDate(asset) });
        },
      });
      continue;
    }
    matched.add(index);
    const current = local.assets[index];
    const label = current.name === asset.name ? current.name : current.name + " (backup: " + asset.name + ")";
    const first = changes.length;
    const older = current.valuationDate && asset.valuationDate && asset.valuationDate < current.valuationDate;
    if (current.value !== asset.value || (current.valuationDate ?? null) !== asset.valuationDate) {
      const describe = (a: Asset) => fmtCurrency(a.value) + " (" + (a.valuationDate || "undated") + ")";
      changes.push({
        label: label + " · Balance",
        detail: describe(current) + " → " + describe(asset) + " · " + signedMoney(moneyDifference(asset.value, current.value)) +
          (older ? " · Older valuation" : !asset.valuationDate ? " · Check date before updating" : ""),
        selected: !!asset.valuationDate && !older && asset.valuationDate !== current.valuationDate,
        apply(target) {
          Object.assign(target.assets[index], {
            value: asset.value, valuationDate: asset.valuationDate, dataSource: asset.dataSource,
          });
        },
      });
    }
    function compareGroup(title: string, fields: Partial<Record<keyof Asset, string>>) {
      const changed = (Object.keys(fields) as (keyof Asset)[]).filter(key =>
        asset[key] !== undefined && asset[key] !== current[key]);
      if (!changed.length) return;
      const display = (a: Asset, key: keyof Asset) => {
        const value = a[key];
        if (value == null) return key === "depositLimit" ? "unlimited" : "unset";
        if (key === "originalDeposit" || key === "annualFeeCap") return fmtCurrency(Number(value));
        if (typeof value === "boolean") return value ? "yes" : "no";
        return String(value) + (typeof value === "number" && key !== "depositLimit" ? "%" : "");
      };
      changes.push({
        label: label + " · " + title,
        detail: changed.map(key => fields[key] + ": " + display(current, key) + " → " + display(asset, key)).join(" · "),
        selected: false,
        apply(target) {
          const item = target.assets[index];
          for (const key of changed) Object.assign(item, { [key]: asset[key] });
          if (changed.includes("frequency") || changed.includes("originalDeposit"))
            item.monthlyDeposit = monthlyFrom(item.frequency, item.originalDeposit);
        },
      });
    }
    const term = asset.guarantee;
    if (term !== undefined && (term?.rate !== current.guarantee?.rate || term?.until !== current.guarantee?.until || term?.cash !== current.guarantee?.cash ||
        term?.balanceTo !== current.guarantee?.balanceTo || term?.depositTo !== current.guarantee?.depositTo ||
        !!term?.scheduled !== !!current.guarantee?.scheduled)) {
      const describe = (g: Asset["guarantee"], holdings: Asset[]) => {
        const account = (key: string) => holdings.find(a => a.assetKey === key)?.name || "unavailable account";
        if (!g) return "None";
        if (g.until === null) return g.rate + "% with no end date";
        return g.rate + "% through " + g.until + (g.scheduled ? " (from deposits)" : "") +
          (g.balanceTo ? ", then " + account(g.balanceTo) : g.cash ? ", then cash" : g.cash === false ? ", then projected returns" : "") +
          (g.depositTo === "stop" ? ", stop deposits" : g.depositTo ? ", deposits to " + account(g.depositTo) : "");
      };
      changes.push({
        label: label + " · Guaranteed return",
        detail: describe(current.guarantee, local.assets) + " → " + describe(term, incoming.assets),
        selected: false,
        apply(target) { target.assets[index].guarantee = term; },
      });
    }
    if (asset.payoutAtMaturity !== undefined && asset.payoutAtMaturity !== (current.payoutAtMaturity ?? null)) {
      compareGroup("Return payments", { payoutAtMaturity: "Paid at maturity" });
    }
    compareGroup("Growth and fees", {
      lowGrowth: "Low", return: "Expected", highGrowth: "High", annualFeeRate: "Fee", annualFeeCap: "Fee cap",
    });
    compareGroup("Contributions", {
      originalDeposit: "Deposit", frequency: "Frequency", depositLimit: "Total deposits",
      cashAtMaturity: "Cash at maturity", excludeNetCashflow: "Exclude from cash flow",
    });
    if (changes.length === first) unchanged++;
    else modified++;
  }
  const absent = local.assets.filter((_, i) => !matched.has(i)).map(asset => asset.name);
  for (const entry of incoming.incomeMonths ?? []) {
    const previous = local.incomeMonths?.find(item => item.month === entry.month);
    if (previous && JSON.stringify(previous) === JSON.stringify(entry)) continue;
    changes.push({
      incomeMonth: true,
      label: "Income history · " + entry.month,
      detail: previous ? "Different records for this month. Merge keeps existing payments." : "New month of income payments",
      selected: false,
      apply: previous ? undefined : target => { target.incomeMonths = [...(target.incomeMonths ?? []), entry]; },
    });
  }
  const snapshotDates = new Map(local.snapshots.map(s => [s.date, s]));
  for (const snapshot of incoming.snapshots) {
    const previous = snapshotDates.get(snapshot.date);
    if (previous && JSON.stringify(previous) === JSON.stringify(snapshot)) continue;
    if (!snapshot.date || !Number.isFinite(Date.parse(snapshot.date)) || !Array.isArray(snapshot.assets))
      throw new BackupFormatError("Invalid snapshot date or asset list.");
    changes.push({
      label: snapshot.name + " · " + fmtDate(new Date(snapshot.date)),
      detail: previous ? "Snapshot conflict · Same date. Merge keeps the existing snapshot." : "New snapshot",
      selected: false,
      apply: previous ? undefined : target => target.snapshots.push(snapshot),
    });
    snapshotDates.set(snapshot.date, snapshot);
  }
  return { changes, added, modified, unchanged, absent };
}

function applyImportChanges(local: Profile, changes: ImportChange[]) {
  // Copy edited records and append new income months immutably.
  const result = { ...local, assets: local.assets.map(a => ({ ...a })), snapshots: [...local.snapshots] };
  for (const change of changes) if (change.selected) change.apply?.(result);
  return result;
}
