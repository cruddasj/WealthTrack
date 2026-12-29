// Keep mobile selections independent of the desktop comparison form.

function setupMobileComparison() {
  const tabs = $("historyTabs");
  const showComparison = (compare: boolean) => {
    $("historyPanel").hidden = compare;
    $("comparePanel").hidden = !compare;
    for (const button of tabs.children)
      button.setAttribute("aria-pressed", String(button.getAttribute("aria-controls") === (compare ? "comparePanel" : "historyPanel")));
    if (compare) renderMobileComparison();
    else updateSnapshotChart();
  };
  on(tabs, "click", e => {
    const button = e.target.closest("button");
    if (button) showComparison(button.getAttribute("aria-controls") === "comparePanel");
  });
  on(window, "resize", () => {
    if (window.innerWidth >= 768 && !$("comparePanel").hidden) showComparison(false);
  });
  on($("pairFrom"), "change", renderMobileComparison);
  on($("pairTo"), "change", renderMobileComparison);
}

function renderMobileComparison() {
  if (!$("comparePanel") || $("comparePanel").hidden) return;
  const saved = snapshotTimeline(snapshots).map(({ record, netWorth }) => ({
    id: record.date, name: record.name, netWorth, value: record.value,
    assets: record.assets, liabilities: record.liabilities,
  }));
  if (!saved.length) return;
  const currentAssets = currentSnapshotAssets();
  const choices = [...saved, {
    id: "current", name: "Current portfolio", netWorth: calculateNetWorth(),
    value: summarizeSnapshotAssets(currentAssets).total, assets: currentAssets,
    liabilities: liabilities.map(loan => ({
      name: loan.name, value: calculateCurrentLiability(loan), portfolioIcon: loan.portfolioIcon,
    })),
  }];
  const from = $("pairFrom");
  const to = $("pairTo");
  const date = item => item.id === "current" ? "Today" : fmtDate(new Date(item.id));
  // Keep the pair chronological even when the later date is selected first.
  const selected = choices.filter(item => item.id === from.value || item.id === to.value);
  const [base, target] = selected.length === 2 ? selected : choices.slice(-2);
  for (const select of [from, to]) {
    select.replaceChildren(...choices.map(item => {
      const option = new Option(item.id === "current" ? "Today" : date(item) + " · " + item.name, item.id);
      option.disabled = item === (select === from ? target : base);
      return option;
    }));
    select.value = select === from ? base.id : target.id;
  }
  const summary = $("pairSummary");
  const details = $("pairDetails");
  details.hidden = true;
  details.open = false;
  details.querySelector("div")?.remove();
  const net = base.netWorth != null && target.netWorth != null;
  const opening = net ? base.netWorth : base.value;
  const closing = net ? target.netWorth : target.value;
  const delta = moneyDifference(closing, opening);
  const colour = value => value < 0 ? "loss" : value > 0 ? "gain" : "";
  summary.textContent = net ? "Net worth change" : "Asset change before debts";
  const total = document.createElement("div");
  total.className = "text-xl font-bold " + colour(delta);
  total.textContent = signedMoney(delta) + (opening > 0 ? " · " + fmtPercent(delta / opening * 100, { signed: true }) : "");
  summary.append(total, fmtCurrency(opening) + " → " + fmtCurrency(closing));
  if ((!base.assets?.length && base.value !== 0) || (!target.assets?.length && target.value !== 0)) {
    summary.append(document.createElement("br"), "Asset breakdown unavailable for this comparison.");
    return;
  }
  const changes = balanceChanges(base.assets, target.assets, "asset");
  if (net && Array.isArray(base.liabilities) && Array.isArray(target.liabilities)) {
    changes.push(...balanceChanges(base.liabilities, target.liabilities, "liability"));
  } else if (net) {
    // Earlier files only recorded the totals, so individual debts are unknown.
    const debtChange = moneyDifference(moneyDifference(base.value, opening), moneyDifference(target.value, closing));
    if (debtChange) changes.push({ name: "Combined debts", amount: debtChange, icon: "scale-balanced" });
  }
  changes.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const peak = Math.abs(changes[0]?.amount) || 1;
  const heading = document.createElement("h5");
  heading.className = "mt-4 font-bold text-lg";
  heading.textContent = changes.length ? "What changed?" : "No balance changes";
  summary.append(heading);
  if (net && changes.length) summary.append("Paying down debt increases net worth.");
  for (const { name, amount, icon } of changes) {
    const row = document.createElement("div");
    row.className = "sheet-row";
    const glyph = document.createElement("i");
    glyph.className = "fa-solid fa-" + icon;
    glyph.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = name;
    const value = document.createElement("strong");
    value.textContent = signedMoney(amount);
    value.className = colour(amount);
    row.append(glyph, label, value);
    const track = document.createElement("div");
    track.className = "change-track";
    const bar = document.createElement("div");
    bar.className = colour(amount);
    bar.style.width = Math.abs(amount) / peak * 100 + "%";
    track.append(bar);
    summary.append(row, track);
  }
  const table = document.createElement("div");
  details.append(table);
  details.hidden = false;
  renderSnapshotComparisonResult(table, {
    baseDate: base.id, mode: target.id === "current" ? "current" : "snapshot", targetDate: target.id,
  });
}
