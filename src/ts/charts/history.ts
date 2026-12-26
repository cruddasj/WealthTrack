function updateSnapshotChart() {
  const snapshotHistory = selectedSnapshotHistory().map(row => row.record);
  const has = snapshotHistory.length > 0;
  $("snapshotChart").hidden = !has;
  $("noSnapshotMessage").hidden = has;
  if (!has) {
    snapshotChart?.destroy();
    snapshotChart = null;
    const legendContainer = $("snapshotHistoryLegend");
    if (legendContainer) legendContainer.innerHTML = "";
    return;
  }

  const labels = snapshotHistory.map((s) => fmtDate(new Date(s.date)));
  const summaries = snapshotHistory.map(s => {
    const summary = summarizeSnapshotAssets(s.assets);
    if (summary.entries.length || !Number.isFinite(s.value)) return summary;
    return summarizeSnapshotAssets([{ name: "Total assets", value: s.value }]);
  });
  const totals = new Map();
  for (const { entries } of summaries) {
    for (const { name, value } of entries) totals.set(name, (totals.get(name) || 0) + value);
  }
  const names = [...totals.keys()].sort((a, b) => totals.get(b) - totals.get(a));
  const ranks = allocationRanks();
  const current = new Map(assets.map(asset => [asset.name.trim(), asset]));
  const savedIcons = new Map<string, string>();
  for (const snapshot of snapshotHistory) {
    for (const asset of snapshot.assets || []) {
      if (asset?.name && asset.portfolioIcon) savedIcons.set(asset.name.trim(), asset.portfolioIcon);
    }
  }
  let extra = ranks.size;
  const rows = names.map(name => {
    const asset = current.get(name);
    return {
      name,
      icon: resolvePortfolioIcon(name, savedIcons.get(name) ?? asset?.portfolioIcon)[1],
      value: summaries.at(-1).map.get(name) || 0,
      colour: portfolioColour(ranks.get(asset) ?? extra++),
    };
  });
  renderBalanceLegend($("snapshotHistoryLegend"), rows, () => snapshotChart,
    "Amounts and shares at the latest snapshot shown (" + labels.at(-1) + ")");
  const datasets = rows.map(({ name, colour }) => ({
    label: name,
    data: summaries.map(summary => summary.map.get(name) || 0),
    backgroundColor: colour,
  }));

  const cfg = {
    type: "bar",
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      borderRadius: 4,
      layout: {
        padding: {
          bottom: 36,
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          stacked: true,
          grid: { drawBorder: false },
          ticks: { callback: currencyTick },
        },
        x: {
          stacked: true,
          grid: { display: false },
        },
      },
      plugins: {
        htmlLegend: { containerID: "snapshotHistoryLegend" },
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => `${c.dataset.label}: ${fmtCurrency(c.raw)}`,
          },
        },
      },
    },
  };
  snapshotChart = ensureChart(
    snapshotChart,
    $("snapshotChart").getContext("2d"),
    cfg,
  );
  updateChartTheme();
}
