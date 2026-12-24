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
  const datasets = names.map((name, i) => ({
    label: name,
    data: summaries.map(summary => summary.map.get(name) || 0),
    backgroundColor: `hsl(${(i * 57) % 360},70%,60%)`,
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
