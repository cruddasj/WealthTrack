type SnapshotBalance = Snapshot["assets"][number];

function currentSnapshotAssets(now = Date.now()): SnapshotBalance[] {
  return assets.map(asset => ({
    name: asset.name, assetKey: asset.assetKey, portfolioIcon: asset.portfolioIcon,
    value: calculateCurrentValue(asset, now),
  }));
}

// Capture all balances once, including loans, at the same instant.
function currentSnapshotBalances(now = Date.now()) {
  const holdings = currentSnapshotAssets(now);
  const debts = liabilities.map(loan => ({
    name: loan.name, portfolioIcon: loan.portfolioIcon, value: calculateCurrentLiability(loan, now),
  }));
  const value = holdings.reduce((sum, asset) => sum + asset.value, 0);
  const netWorth = value - debts.reduce((sum, loan) => sum + loan.value, 0);
  return { assets: holdings, liabilities: debts, value, netWorth };
}

function groupBalances(items: SnapshotBalance[]) {
  const groups = new Map<string, SnapshotBalance>();
  for (const item of items || []) {
    const name = item?.name?.trim();
    if (!name) continue;
    const assetKey = typeof item.assetKey === "string" ? item.assetKey.trim().toLowerCase() : undefined;
    const id = assetKey ? "key:" + assetKey : "name:" + name;
    const value = Number(item.value);
    groups.set(id, {
      name, assetKey, portfolioIcon: item.portfolioIcon,
      value: (groups.get(id)?.value ?? 0) + (Number.isFinite(value) ? value : 0),
    });
  }
  const rows = [...groups.values()];
  const counts = new Map<string, number>();
  for (const { name } of rows) counts.set(name, (counts.get(name) || 0) + 1);
  return { groups, counts, total: rows.reduce((sum, row) => sum + row.value, 0) };
}

function compareBalances(before: SnapshotBalance[], after: SnapshotBalance[]) {
  const { groups: start, counts, total: baseTotal } = groupBalances(before);
  const { groups: end, counts: endCounts, total: comparisonTotal } = groupBalances(after);
  const pairs: [SnapshotBalance, SnapshotBalance][] = [];
  // Reserve exact matches before considering older snapshots without identifiers.
  for (const [id, row] of start) {
    if (!end.has(id)) continue;
    pairs.push([row, end.get(id)]);
    start.delete(id);
    end.delete(id);
  }
  const byName = new Map([...end].map(([id, row]) => [row.name, id]));
  for (const row of start.values()) {
    const unique = counts.get(row.name) === 1 && endCounts.get(row.name) === 1;
    const id = byName.get(row.name);
    const candidate = unique ? end.get(id) : undefined;
    const match = row.assetKey && candidate?.assetKey ? undefined : candidate;
    if (match) end.delete(id);
    pairs.push([row, match]);
  }
  for (const row of end.values()) pairs.push([undefined, row]);

  const used = new Map<string, number>();
  const names = new Map<string, number>();
  for (const [a, b] of pairs) {
    const label = (b || a).name;
    names.set(label, (names.get(label) || 0) + 1);
  }
  const changes = pairs.map(([a, b]) => {
    const label = (b || a).name;
    const number = (used.get(label) || 0) + 1;
    used.set(label, number);
    const name = names.get(label) === 1 ? label : label + " (" + number + ")";
    const baseValue = a?.value ?? 0;
    const compareValue = b?.value ?? 0;
    const baseShare = baseTotal > 0 ? baseValue / baseTotal * 100 : 0;
    const compareShare = comparisonTotal > 0 ? compareValue / comparisonTotal * 100 : 0;
    return {
      name, portfolioIcon: b?.portfolioIcon ?? a?.portfolioIcon,
      baseValue, compareValue, baseShare, compareShare,
      shareDiff: compareShare - baseShare, valueDiff: moneyDifference(compareValue, baseValue),
    };
  });
  return { baseTotal, comparisonTotal, changes };
}

function balanceChanges(before, after, category: "asset" | "liability") {
  return compareBalances(before, after).changes.map(({ name, valueDiff, portfolioIcon }) => ({
    name: category === "liability" ? name + " (debt)" : name,
    amount: category === "liability" ? -valueDiff : valueDiff,
    icon: resolvePortfolioIcon(name, portfolioIcon, category)[1],
  })).filter(change => change.amount !== 0);
}
