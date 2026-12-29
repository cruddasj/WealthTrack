function drawForecast(data: ForecastResult, end: number, hits: number[]) {
  const { labels, base, low, high, currentBaseline, assetDetails } = data;
  // The breakdown starts with one row per asset. Keep events, loans and cash
  // at the end without changing the shared forecast data.
  // The first projected point can already include hypothetical events.
  // Use actual balances for assets, signed opening debts and zero for future flows.
  const balances = assetDetails.map((row, i) => ({
    ...row, get name() { return row.name; }, today: i < assets.length ? calculateCurrentValue(assets[i]) : row.isLiability ? row.base[0] : 0,
  }));
  const tooltipRows = () => balances.slice(0, assets.length).sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" }),
  ).concat(balances.slice(assets.length));

  const series = [low, base, high];
  const datasets: ChartSeries[] = series.map((values, i) => ({
    label: ["Low Growth", "Expected Growth", "High Growth"][i],
    data: values.map((y, j) => ({ x: labels[j], y })),
    goalIndex: hits[i],
    borderColor: growthColours[i],
    backgroundColor: "rgba(49,213,162,0.15)",
    fill: i === 2 ? 0 : false,
    borderWidth: i === 1 ? 3 : 1.5,
    pointBackgroundColor: growthColours[i],
    pointRadius: 0,
    pointHoverRadius: 6,
    pointHitRadius: 14,
    tension: 0,
  }));

  if (currentBaseline !== 0) {
    datasets.push({
      label: "Current (Baseline)",
      hidden: true,
      data: labels.map((d) => ({ x: d, y: currentBaseline })),
      borderColor: "#6b7280",
      pointRadius: 0,
      borderDash: [2, 2],
      fill: false,
    });
  }

  if (goalValue > 0) {
    datasets.push({
      label: "Wealth Goal",
      data: labels.map((d) => ({ x: d, y: goalValue })),
      borderColor: portfolioColour(3),
      borderDash: [5, 4],
      borderWidth: 1.5,
      pointRadius: 0,
      fill: false,
    });
  }

  const config = {
    type: "line",
    data: { datasets },
    plugins: [GoalMarkers],
    options: {
      ...baseLineOpts,
      onClick(event, _active, chart) {
        if ($("forecastSheet").open) return;
        const hits = chart.getElementsAtEventForMode(event, "nearest", { intersect: true }, true);
        const hit = hits.find(item => item.datasetIndex === 1) || hits.find(item => item.datasetIndex < 3);
        if (hit) showForecastSheet(chart, hit, tooltipRows(), currentBaseline);
      },
      layout: { padding: { top: 10, right: 8 } },
      scales: {
        x: { ...baseLineOpts.scales.x, min: +labels[0], max: +labels[end],
          time: { ...baseLineOpts.scales.x.time, displayFormats: { month: "MMM yy", quarter: "MMM yy" } },
          grid: { display: false }, ticks: { maxTicksLimit: 4, maxRotation: 0 } },
        // Chart.js fits the visible series within the active time window,
        // including falling balances and the goal when it is switched on.
        y: { ticks: { callback: forecastTick, maxTicksLimit: 8 } },
      },
      plugins: {
        ...baseLineOpts.plugins,
        legend: { display: false },
        legendPad: false,
        filler: { propagate: false },
        zoom: {
          ...baseLineOpts.plugins.zoom,
          // Prevent zooming/panning outside data bounds and beyond full range
          limits: {
            x: {
              min: labels[0].getTime(),
              max: labels[labels.length - 1].getTime(),
              maxRange:
                labels[labels.length - 1].getTime() - labels[0].getTime(),
            },
          },
          pan: {
            ...baseLineOpts.plugins.zoom.pan,
            onPan: onForecastGesture,
            onPanComplete: ({ chart }) => adaptChartToZoom(chart),
          },
          zoom: {
            ...baseLineOpts.plugins.zoom.zoom,
            onZoom: onForecastGesture,
            onZoomComplete: ({ chart }) => adaptChartToZoom(chart),
          },
        },

        tooltip: {
          bodyFont: { size: 11 },
          titleFont: { size: 12 },
          callbacks: {
            label: (c) => `${c.dataset.label}: ${fmtCurrency(c.raw.y)}`,
            afterLabel: (c) => {
              if (c.dataIndex !== c.dataset.goalIndex) return "";
              return [
                `Wealth goal: ${fmtCurrency(goalValue)}`,
                `Above goal: ${fmtCurrency(moneyDifference(c.raw.y, goalValue))}`,
              ];
            },
            footer: (items) => {
              if (items.length > 1) return "";
              const [item] = items;
              const { dataIndex, dataset } = item;
              if (
                dataset.label.includes("Goal") ||
                dataset.label.includes("Baseline")
              )
                return "";
              const scenario = dataset.label.includes("Low")
                ? "low"
                : dataset.label.includes("High")
                  ? "high"
                  : "base";
              const lines = tooltipRows()
                .filter(row => dataIndex < (row.cashFrom ?? Infinity) &&
                  (!row.isMaturedCash || row[scenario][dataIndex] !== 0))
                .map(row => `  ${row.name}: ${fmtCurrency(row[scenario][dataIndex])}`);
              return lines.length ? ["\nForecast breakdown:", ...lines] : [];
            },
          },
        },
      },
    },
  };

  wealthChart = ensureChart(
    wealthChart,
    $("wealthChart").getContext("2d"),
    config,
  );
  const explore = $("forecastBrowse")?.querySelector("button");
  if (explore) explore.disabled = visibleForecastSeries() == null;
  if (explore) explore.onclick = () => {
    const chart = wealthChart;
    const datasetIndex = visibleForecastSeries();
    if (datasetIndex == null) return;
    const { min, max } = chart.scales.x;
    const index = chart.data.datasets[datasetIndex].data.findIndex(p => +p.x >= min && +p.x <= max);
    if (index >= 0) showForecastSheet(chart, { datasetIndex, index }, tooltipRows(), currentBaseline);
  };
  adaptChartToZoom(wealthChart);
  updateChartTheme();
  attachMobileTooltipDismiss(wealthChart, $("wealthChart"));
}

function renderForecastRange(result: ForecastResult, years: number) {
  const visibility = wealthChart.data.datasets.map((_, i) => wealthChart.isDatasetVisible(i));
  const { hits, end } = goalWindow([result.low, result.base, result.high]);
  drawForecast(result, years ? years * 12 : end, hits);
  visibility.forEach((visible, i) => wealthChart.setDatasetVisibility(i, visible));
  wealthChart.update("none");
}

function clearWealthChart() {
  $("forecastGoalLabel").hidden = true;
  $("forecastOverview")?.replaceChildren();
  $("forecastGoalsDates")?.replaceChildren();
  $("forecastExtras")?.replaceChildren();
  wealthChart?.destroy();
  wealthChart = null;
}
