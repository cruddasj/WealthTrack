function goalWindow(series: number[][]) {
  const hits = series.map(values => goalValue > 0 ? values.findIndex(reachesGoal) : -1);
  const end = series[0].length - 1;
  const lastHit = Math.max(...hits);
  return { hits, end: lastHit < 0 ? end : Math.min(end, lastHit + 6) };
}

function visibleGoal(chart) {
  const index = chart.data.datasets.findIndex(dataset => dataset.label === "Wealth Goal");
  return index >= 0 && chart.isDatasetVisible(index) ? chart.data.datasets[index].data[0].y : null;
}

function forecastTick(value) {
  const target = visibleGoal(this.chart);
  // Keep the goal badge clear of nearby tick labels, even between ticks.
  if (target != null && Math.abs(value - target) * this.height < 20 * (this.max - this.min)) return "";
  return shortMoney(value);
}

let sheetPoint: { datasetIndex: number; index: number; step: (offset: number) => void } | null = null;

const GoalMarkers = {
  id: "goalMarkers",
  beforeTooltipDraw(_chart, { tooltip }) {
    if (sheetPoint) return false;
    // Keep ordinary desktop tooltips and mobile goal/baseline labels.
    if (window.innerWidth < 768 && tooltip.dataPoints?.[0]?.datasetIndex < 3) return false;
  },
  afterLayout(chart) {
    const label = $("forecastGoalLabel");
    const target = visibleGoal(chart);
    label.hidden = target == null;
    if (!label.hidden) {
      label.textContent = shortMoney(target) + " goal";
    }
  },
  afterDatasetsDraw(chart) {
    const { ctx, chartArea: area } = chart;
    // Chart.js paints its tooltip after datasets. Keep the badge on the
    // same canvas so only the part under the tooltip is covered.
    const target = visibleGoal(chart);
    if (target != null) {
      const y = chart.scales.y.getPixelForValue(target);
      // Keep the full goal description for screen readers at every width.
      const text = window.innerWidth < 768 ? shortMoney(target) : $("forecastGoalLabel").textContent;
      ctx.save();
      ctx.font = "700 12px " + Chart.defaults.font.family;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.beginPath();
      ctx.roundRect(0.5, y - 12.5, ctx.measureText(text).width + 17, 25, 7);
      ctx.fillStyle = "#302517";
      ctx.fill();
      ctx.strokeStyle = "#73532b";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#f3c670";
      ctx.fillText(text, 9, y);
      ctx.restore();
    }
    // A deposit may jump past the goal. Start each guide on the real
    // monthly point so its balance, date and tooltip all agree.
    chart.data.datasets.slice(0, 3).forEach((dataset, i) => {
      if (!(dataset.goalIndex >= 0) || !chart.isDatasetVisible(i)) return;
      const point = chart.getDatasetMeta(i).data[dataset.goalIndex];
      if (!point || point.x < area.left || point.x > area.right) return;
      ctx.save();
      ctx.strokeStyle = dataset.borderColor;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(point.x, area.bottom);
      ctx.stroke();
      ctx.restore();
    });
    // Touch browsers clear hover on release. Keep only the tapped point lit
    // until the sheet closes, without adding persistent goal markers.
    if (sheetPoint && $("forecastSheet")?.open) {
      const { datasetIndex, index } = sheetPoint;
      const point = chart.getDatasetMeta(datasetIndex).data[index];
      if (!point) return;
      ctx.save();
      ctx.fillStyle = chart.data.datasets[datasetIndex].borderColor;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 10, 0, 2 * Math.PI);
      ctx.globalAlpha = 0.25;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  },
};

function visibleForecastSeries() {
  // Prefer expected growth, then the first visible alternative.
  return [1, 0, 2].find(i => wealthChart.isDatasetVisible?.(i) ?? true);
}

function renderForecastControls(labels, hits, current, showRange: (years: number) => void) {
  const overview = $("forecastOverview");
  if (!overview) return;
  const target = goalValue > 0;
  const expected = labels[hits[1]];
  const date = (d, month = "short") => d.toLocaleDateString("en-GB", { month, year: "numeric" });
  const progress = target ? Math.max(0, Math.min(100, current / goalValue * 100)) : 0;
  const months = expected ? (expected.getFullYear() - labels[0].getFullYear()) * 12
    + expected.getMonth() - labels[0].getMonth() : 0;
  const duration = [[Math.floor(months / 12), "year"], [months % 12, "month"]]
    .filter(([n]) => n).map(([n, unit]) => `${n} ${unit}${n === 1 ? "" : "s"}`).join(", ");
  const headline = !expected ? "Not reached" : hits[1] === 0 ? "Goal reached" : date(expected, "long");
  const summary = document.createElement("div");
  summary.setAttribute("aria-live", "polite");
  overview.replaceChildren(summary);
  let goalMode = target;
  const goalSummary = `
    <p>Expected to reach ${fmtCurrency(goalValue)}</p>
    <strong class="wealth-headline">${headline}</strong>
    <span class="wealth-accent">${duration ? duration + " from now" : expected ? "At the start of the forecast" : "By " + date(labels.at(-1))}</span>
    <progress max="100" value="${progress}" aria-label="Wealth goal progress"></progress>
    <div class="progress-caption"><span>${fmtCurrency(current)} today</span><span>${+progress.toFixed(1)}% of goal</span></div>`;
  // Read the same end points as the chart. The fixed ranges can extend
  // beyond the goal horizon and must not inherit its achievement dates.
  function updateSummary() {
    const series = wealthChart.data.datasets;
    if (goalMode) {
      summary.innerHTML = goalSummary;
    } else {
      const selected = series[visibleForecastSeries()];
      const point = selected?.data.at(-1);
      if (!point) return;
      const change = moneyDifference(point.y, current);
      summary.innerHTML = `<p>${selected.label} · ${date(new Date(point.x), "long")}</p>
        <strong class="wealth-headline">${fmtCurrency(point.y)}</strong>
        <span class="${change < 0 ? "loss" : change > 0 ? "gain" : ""}">${signedMoney(change)} vs today</span>
        <p>${fmtCurrency(current)} today</p>`;
    }
    keys.querySelectorAll("strong").forEach((label, i) => {
      const hit = labels[hits[i]];
      const value = series[i].data.at(-1).y;
      label.textContent = goalMode ? (hit ? date(hit) : "Not reached") : shortMoney(value);
      label.title = goalMode ? "" : fmtCurrency(value);
    });
  }
  const tabs = document.createElement("div");
  tabs.className = "forecast-ranges";
  for (const years of [1, 3, 5, 10, 0]) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.textContent = years ? years + "Y" : target ? "Goal" : "All";
    if (!years && !target) tab.title = "Show the full forecast until a goal is set";
    tab.setAttribute("aria-pressed", String(!years));
    tab.onclick = () => {
      for (const item of tabs.children) item.setAttribute("aria-pressed", String(item === tab));
      clearChartTooltip(wealthChart);
      showRange(years);
      goalMode = !years && target;
      updateSummary();
    };
    tabs.append(tab);
  }
  overview.append(tabs);
  const keys = $("forecastGoalsDates");
  const extras = $("forecastExtras");
  keys.replaceChildren();
  extras.replaceChildren();
  wealthChart.data.datasets.forEach((dataset, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.style.setProperty("--slice", dataset.borderColor);
    const label = ["Low growth", "Expected", "High growth"][i] || dataset.label;
    const icon = ["arrow-trend-down", "chart-line", "arrow-trend-up"][i]
      || (dataset.label === "Wealth Goal" ? "bullseye" : "equals");
    button.innerHTML = `<i class="fa-solid fa-${icon}" aria-hidden="true"></i><span>${label}</span>`;
    if (i < 3) button.append(document.createElement("strong"));
    button.setAttribute("aria-pressed", String(wealthChart.isDatasetVisible?.(i) ?? true));
    button.onclick = () => {
      if (i < 3) {
        const visible = [0, 1, 2].filter(j => wealthChart.isDatasetVisible(j));
        const chosen = new Set(visible.length === 3 ? [] : visible);
        if (chosen.has(i)) chosen.delete(i);
        else chosen.add(i);
        Array.from(keys.children).forEach((key: Element, j) => {
          const show = !chosen.size || chosen.has(j);
          wealthChart.setDatasetVisibility(j, show);
          key.setAttribute("aria-pressed", String(show));
        });
      } else {
        const show = !wealthChart.isDatasetVisible(i);
        wealthChart.setDatasetVisibility(i, show);
        button.setAttribute("aria-pressed", String(show));
      }
      wealthChart.update();
      if (i < 3 && !goalMode) updateSummary();
    };
    (i < 3 ? keys : extras).append(button);
  });
  updateSummary();
}

function updateWealthChart() {
  const hasData =
    assets.length > 0 || liabilities.length > 0 || incomes.length > 0;
  $("wealthChart").hidden = !hasData;
  if ($("forecastBrowse")) $("forecastBrowse").hidden = !hasData;
  $("wealthChartMessage").hidden = hasData;
  if (!hasData) {
    $("forecastGoalLabel").hidden = true;
    $("forecastOverview")?.replaceChildren();
    $("forecastGoalsDates")?.replaceChildren();
    $("forecastExtras")?.replaceChildren();
    wealthChart?.destroy();
    wealthChart = null;
    lastForecastScenarios = null;
    updateForecastRecommendationsCard();
    refreshFireProjection();
    return;
  }

  const goal = buildForecastScenarios(null, { includeBreakdown: true });
  const { labels, base, low, high, currentBaseline } = goal;
  const { hits, end } = goalWindow([low, base, high]);
  // Fixed ranges use whole months, independent of the goal's December
  // closing point. Keep the original projection for goal-based insights.
  const showRange = (years: number) => {
    const data = years ? buildForecastScenarios(years, { includeBreakdown: true, chartOnly: true }) : goal;
    const visibility = wealthChart.data.datasets.map((_, i) => wealthChart.isDatasetVisible(i));
    drawForecast(data, years ? years * 12 : end);
    visibility.forEach((visible, i) => wealthChart.setDatasetVisibility(i, visible));
    wealthChart.update("none");
  };
  drawForecast(goal, end);
  renderForecastControls(labels, hits, currentBaseline, showRange);
  updateForecastRecommendationsCard(labels, low, base, high);
  updateFuturePortfolioCard();
  updateInflationImpactCard();
  updateProgressCheckResult();
  refreshFireProjection();
  updateFireForecastCard();
}

function setupForecastSheet() {
  const sheet = $("forecastSheet");
  const handle = $("sheetHandle");
  let closing: Animation | null = null;
  const dismiss = () => {
    if (!sheet.open || closing) return;
    if (window.innerWidth >= 768 || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !sheet.animate) {
      sheet.close();
      return;
    }
    // Keep the dialog modal until the slide has finished.
    closing = sheet.animate(
      [{ transform: getComputedStyle(sheet).transform }, { transform: "translateY(100%)" }],
      { duration: 170, easing: "ease-in", fill: "forwards" },
    );
    closing.onfinish = () => sheet.close();
  };
  on($("prevMonth"), "click", () => sheetPoint?.step(-1));
  on($("nextMonth"), "click", () => sheetPoint?.step(1));
  let origin: Touch | null = null;
  sheet.addEventListener("touchstart", e => { origin = e.touches.length === 1 ? e.touches[0] : null; }, { capture: true });
  on(sheet, "touchcancel", () => { origin = null; });
  on(sheet, "touchend", e => {
    if (!origin || closing) return;
    const dx = e.changedTouches[0].clientX - origin.clientX;
    const dy = e.changedTouches[0].clientY - origin.clientY;
    origin = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (e.cancelable) e.preventDefault();
      sheetPoint?.step(dx < 0 ? 1 : -1);
    }
  });
  on(handle, "touchend", e => {
    if (!origin) return;
    const dy = e.changedTouches[0].clientY - origin.clientY;
    if (dy > 48 && dy > Math.abs(e.changedTouches[0].clientX - origin.clientX)) dismiss();
  });
  on($("closeSheet"), "click", dismiss);
  on(sheet, "keydown", e => {
    if (window.innerWidth < 768 || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    sheetPoint?.step(e.key === "ArrowLeft" ? -1 : 1);
  });
  on(sheet, "click", e => {
    if (e.target !== sheet) return;
    const rect = sheet.getBoundingClientRect();
    if (e.clientY < rect.top || e.clientY > rect.bottom || e.clientX < rect.left || e.clientX > rect.right) dismiss();
  });
  on(sheet, "cancel", e => {
    e.preventDefault();
    dismiss();
  });
  on(sheet, "close", () => {
    closing?.cancel();
    closing = null;
    sheetPoint = null;
    wealthChart?.setActiveElements([]);
    if (wealthChart) clearChartTooltip(wealthChart);
  });
  matchMedia("(min-width: 768px)").addEventListener("change", () => {
    if (sheet.open) sheet.close();
  });
}

function showForecastSheet(chart, hit, rows, currentBaseline: number) {
  const { index, datasetIndex } = hit;
  const dataset = chart.data.datasets[datasetIndex];
  const point = dataset.data[index];
  const key = ["low", "base", "high"][datasetIndex];
  $("sheetDate").textContent = new Date(point.x).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  $("sheetScenario").textContent = dataset.label;
  $("sheetScenario").style.setProperty("--scenario", dataset.borderColor);
  $("sheetTotal").textContent = fmtCurrency(point.y);
  $("sheetGoal").textContent = dataset.goalIndex === index
    ? `Goal ${fmtCurrency(goalValue)} · Above goal ${fmtCurrency(moneyDifference(point.y, goalValue))}` : "";
  const delta = $("sheetDelta");
  const change = moneyDifference(point.y, currentBaseline);
  delta.className = change > 0 ? "gain" : change < 0 ? "loss" : "";
  delta.textContent = signedMoney(change) + " vs today";
  // Compare the transferred cash with the same accounts held today. Moving
  // their principal into cash is not itself a gain.
  const movedToday = rows.reduce((sum, row) =>
    index >= (row.cashFrom ?? Infinity) ? sum + row.today : sum, 0);
  const available = (i: number) => {
    const date = dataset.data[i]?.x;
    return date != null && +date >= chart.scales.x.min && +date <= chart.scales.x.max;
  };
  $("prevMonth").disabled = !available(index - 1);
  $("nextMonth").disabled = !available(index + 1);
  const list = $("sheetRows");
  list.replaceChildren();
  for (const row of rows) {
    if (row.isMaturedCash && !row[key][index] && !movedToday) continue;
    const line = document.createElement("div");
    line.className = "sheet-row";
    const name = document.createElement("span");
    name.textContent = row.name;
    const value = document.createElement("strong");
    value.textContent = index >= (row.cashFrom ?? Infinity) ? "Moved to cash" : fmtCurrency(row[key][index]);
    if (index < (row.cashFrom ?? Infinity)) {
      const diff = moneyDifference(row[key][index], row.isMaturedCash ? movedToday : row.today);
      const change = document.createElement("small");
      change.className = diff > 0 ? "gain" : diff < 0 ? "loss" : "";
      change.textContent = signedMoney(diff);
      value.append(change);
    }
    line.append(name, value);
    list.append(line);
  }
  const sheet = $("forecastSheet");
  const desktop = window.innerWidth >= 768;
  const opening = !sheet.open;
  if (opening) {
    if (desktop) chart.canvas.scrollIntoView({ block: "center" });
    chart.tooltip?.setActiveElements([], { x: 0, y: 0 });
    sheet.showModal();
  }
  list.scrollTop = 0;
  sheetPoint = { datasetIndex, index, step(offset) {
    const next = index + offset;
    if (sheet.open && available(next)) showForecastSheet(chart, { datasetIndex, index: next }, rows, currentBaseline);
  } };
  chart.setActiveElements([]);
  chart.draw();
  const bounds = chart.canvas.getBoundingClientRect();
  const marker = chart.getDatasetMeta(datasetIndex).data[index];
  const y = bounds.top + marker.y;
  if (desktop) {
    // Leave the point visible, including on short laptop screens.
    const x = bounds.left + marker.x;
    sheet.classList.toggle("align-left", x > window.innerWidth / 2);
    if (opening && (y < 20 || y > window.innerHeight - 20)) window.scrollBy(0, y - window.innerHeight / 2);
    return;
  }
  // Centre the first selection once. Stepping through months must not pan the page.
  if (!opening) return;
  // The animated dialog starts below the viewport. Measure its final height.
  const bottom = window.innerHeight - sheet.offsetHeight;
  const top = Math.max(0, $("mobileHeader").getBoundingClientRect().bottom);
  const centre = (top + bottom) / 2;
  window.scrollBy(0, y - centre);
}

function drawForecast(data: ReturnType<typeof buildForecastScenarios>, end: number) {
  const { labels, base, low, high, currentBaseline, assetDetails } = data;
  // The breakdown starts with one row per asset. Keep events, loans and cash
  // at the end without changing the shared forecast data.
  // The first projected point can already include hypothetical events.
  // Use actual balances for assets, signed opening debts and zero for future flows.
  const balances = assetDetails.map((row, i) => ({
    ...row, today: i < assets.length ? calculateCurrentValue(assets[i]) : row.isLiability ? row.base[0] : 0,
  }));
  const tooltipRows = balances.slice(0, assets.length).sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" }),
  ).concat(balances.slice(assets.length));

  const series = [low, base, high];
  const { hits } = goalWindow(series);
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
        if (hit) showForecastSheet(chart, hit, tooltipRows, currentBaseline);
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
              const lines = tooltipRows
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
    if (index >= 0) showForecastSheet(chart, { datasetIndex, index }, tooltipRows, currentBaseline);
  };
  adaptChartToZoom(wealthChart);
  updateChartTheme();
  attachMobileTooltipDismiss(wealthChart, $("wealthChart"));
}

function updateForecastRecommendationsCard(
  labels = null,
  lowSeries = null,
  baseSeries = null,
  highSeries = null,
) {
  const container = $("forecastRecommendationsBody");
  if (!container) return;
  const arraysValid =
    Array.isArray(labels) &&
    Array.isArray(lowSeries) &&
    Array.isArray(baseSeries) &&
    Array.isArray(highSeries) &&
    labels.length > 0 &&
    labels.length === lowSeries.length &&
    labels.length === baseSeries.length &&
    labels.length === highSeries.length;

  if (!arraysValid) {
    container.innerHTML =
      '<p class="text-sm text-gray-600 dark:text-gray-300">Update your assets and rerun the forecast to see suggested milestones.</p>';
    return;
  }

  const currentNetWorth = calculateNetWorth();
  const horizons = [
    { years: 1, label: "In 1 year" },
    { years: 3, label: "In 3 years" },
    { years: 5, label: "In 5 years" },
  ];

  const segments = horizons
    .map((horizon) => {
      // Each series starts at month zero, regardless of today's day of month.
      const index = horizon.years * 12;
      const targetDate = labels[index];
      if (!targetDate) return null;
      const valueAt = series => series[index]?.y ?? series[index];
      const lowValue = valueAt(lowSeries);
      const baseValue = valueAt(baseSeries);
      const highValue = valueAt(highSeries);
      const availableValues = [lowValue, baseValue, highValue].filter((v) =>
        Number.isFinite(v),
      );
      if (availableValues.length === 0) return null;

      const average =
        availableValues.reduce((sum, value) => sum + value, 0) /
        availableValues.length;

      const roundedDefault = Math.round(average / 10000) * 10000;
      let milestoneTarget = roundedDefault;
      let milestoneSource = "rounded";

      if (Number.isFinite(highValue) && average >= 200000) {
        const optimisticCandidate = Math.ceil(average / 100000) * 100000;
        const hasHeadroom =
          optimisticCandidate > milestoneTarget &&
          optimisticCandidate > 0 &&
          highValue >= optimisticCandidate;
        const notTooFar =
          optimisticCandidate - average <= Math.max(average * 0.12, 200000);
        const meaningfulJump = optimisticCandidate - milestoneTarget >= 50000;
        if (hasHeadroom && notTooFar && meaningfulJump) {
          milestoneTarget = optimisticCandidate;
          milestoneSource = "stretch";
        }
      }

      const optimistic = milestoneTarget > average;

      const scenarioBreakdown = [];
      if (Number.isFinite(lowValue))
        scenarioBreakdown.push({ label: "Low", value: lowValue });
      if (Number.isFinite(baseValue))
        scenarioBreakdown.push({ label: "Expected", value: baseValue });
      if (Number.isFinite(highValue))
        scenarioBreakdown.push({ label: "High", value: highValue });
      const scenarioSummary = scenarioBreakdown.length
        ? `
            <div class="space-y-0.5">
              <p class="text-xs font-medium text-gray-600 dark:text-gray-300">Scenario range:</p>
              ${scenarioBreakdown
                .map(
                  ({ label, value }) => `
                    <p class="text-xs text-gray-500 dark:text-gray-400 flex justify-between">
                      <span>${label}</span>
                      <span class="font-medium">${fmtCurrency(value)}</span>
                    </p>
                  `,
                )
                .join("")}
            </div>
          `.trim()
        : '<p class="text-xs text-gray-500 dark:text-gray-400">Scenario forecasts unavailable for this horizon.</p>';

      const averageSummary = `Average across scenarios: ${fmtCurrency(
        average,
      )}.`;

      const outlookLabel = optimistic
        ? "Optimistic stretch goal"
        : "Conservative baseline target";
      const outlookToneClass = optimistic
        ? "text-blue-700 dark:text-blue-200"
        : "text-slate-700 dark:text-slate-200";
      const outlookSummary = `Milestone outlook: <span class="font-semibold ${outlookToneClass}">${outlookLabel}</span>.`;

      let roundingSummary;
      if (milestoneSource === "stretch") {
        const highContext = Number.isFinite(highValue)
          ? ` Your high growth scenario reaches about ${fmtCurrency(
              highValue,
            )}, so this stretch remains plausible.`
          : "";
        roundingSummary = `Rounded up to the next £100,000 from ${fmtCurrency(
          average,
        )} to stay within reach of that stretch.${highContext}`;
      } else if (optimistic) {
        roundingSummary = `Rounded to the nearest £10,000 from ${fmtCurrency(
          average,
        )}, nudging the target slightly above the overall forecast average.`;
      } else {
        roundingSummary = `Rounded to the nearest £10,000 from ${fmtCurrency(
          average,
        )} to keep the target grounded.`;
      }

      const gap = milestoneTarget - currentNetWorth;
      const gapAmount = fmtCurrency(Math.abs(gap));
      const currentNetWorthFormatted = fmtCurrency(currentNetWorth);
      const statusClass =
        gap > 0
          ? "text-slate-700 dark:text-slate-200"
          : gap < 0
            ? "text-emerald-600 dark:text-emerald-300"
            : "text-blue-600 dark:text-blue-300";
      const statusText =
        gap > 0
          ? `${gapAmount} of additional growth beyond today's ${currentNetWorthFormatted} net worth keeps you aligned to this projection.`
          : gap < 0
            ? `You're about ${gapAmount} ahead of this projection with today's ${currentNetWorthFormatted} net worth.`
            : `You're right on pace at ${currentNetWorthFormatted} compared with this projection.`;

      const targetDateLabel = targetDate.toLocaleString("default", {
        month: "short",
        year: "numeric",
      });

      const badgeClass = optimistic
        ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200"
        : "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200";
      const badgeLabel = optimistic ? "Optimistic stretch" : "Conservative";
      const optimisticBadge = `<span class="ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${badgeClass}">${badgeLabel}</span>`;

      return `
        <div class="p-4 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100 stat-box text-left space-y-2">
          <div class="metric-heading">
            <i class="fa-solid fa-flag-checkered metric-icon" aria-hidden="true"></i>
            <h4 class="font-semibold">${horizon.label}</h4>
            ${optimisticBadge}
          </div>
          <p class="text-xs text-gray-600 dark:text-gray-300">${targetDateLabel}</p>
          <p class="text-2xl font-bold">${fmtCurrency(milestoneTarget)}</p>
          <details><summary>How this is calculated</summary>
          <p class="text-xs text-gray-600 dark:text-gray-300">${averageSummary}</p>
          ${scenarioSummary}
          <p class="text-xs text-gray-500 dark:text-gray-400">${outlookSummary}</p>
          <p class="text-xs text-gray-500 dark:text-gray-400">${roundingSummary}</p>
          <p class="text-sm font-medium ${statusClass}">${statusText}</p>
          </details>
        </div>
      `;
    })
    .filter(Boolean);

  if (segments.length === 0) {
    container.innerHTML =
      '<p class="text-sm text-gray-600 dark:text-gray-300">Extend your forecast horizon to cover the next few years and unlock suggested milestones.</p>';
    return;
  }

  container.innerHTML = segments.join("");
}

function updateInflationImpactCard() {
  const lowEl = $("inflLow"),
    expEl = $("inflExpected"),
    highEl = $("inflHigh");
  const lowYearEl = $("inflLowYear"),
    expYearEl = $("inflExpectedYear"),
    highYearEl = $("inflHighYear");
  const lowEqEl = $("inflLowEq"),
    expEqEl = $("inflExpectedEq"),
    highEqEl = $("inflHighEq");
  const rateInput = $("inflationRate");
  const container = $("inflationImpactCard");
  if (!lowEl || !expEl || !highEl || !container) return;
  const hasPrereq =
    goalValue > 0 && (assets.length > 0 || liabilities.length > 0);
  const rate =
    Math.max(0, parseFloat(rateInput?.value ?? inflationRate) || 0) / 100;
  const projection = lastForecastScenarios;
  const hits = projection && goalValue > 0 ? {
    low: projection.labels[projection.low.findIndex(reachesGoal)],
    base: projection.labels[projection.base.findIndex(reachesGoal)],
    high: projection.labels[projection.high.findIndex(reachesGoal)],
  } : null;
  const yearsTo = (date) => date ? projection.labels.indexOf(date) / 12 : null;
  const pv = (date) => {
    const years = yearsTo(date);
    if (years == null) return null;
    return goalValue / Math.pow(1 + rate, years);
  };
  const fv = (date) => {
    const years = yearsTo(date);
    if (years == null) return null;
    return goalValue * Math.pow(1 + rate, years);
  };
  const missText = () => {
    const y = getGoalTargetYear();
    return y ? `Not met by ${y}` : "Not met in 30 years";
  };
  const setVal = (el, yearEl, date, val) => {
    if (!el) return;
    if (!date) {
      el.textContent = missText();
      el.className = "mt-1 text-red-600";
      if (yearEl) yearEl.textContent = "";
    } else {
      el.textContent = fmtCurrency(val || 0);
      el.className = "mt-1 text-green-500";
      if (yearEl) {
        yearEl.textContent = `Year: ${new Date(date).getFullYear()}`;
        yearEl.className = "text-xs text-gray-500 dark:text-gray-400";
      }
    }
  };
  if (!hasPrereq) {
    if (lowEl) {
      lowEl.textContent = "N/A";
      lowEl.className = "mt-1";
    }
    if (expEl) {
      expEl.textContent = "N/A";
      expEl.className = "mt-1";
    }
    if (highEl) {
      highEl.textContent = "N/A";
      highEl.className = "mt-1";
    }
    if (lowYearEl) lowYearEl.textContent = "";
    if (expYearEl) expYearEl.textContent = "";
    if (highYearEl) highYearEl.textContent = "";
    if (lowEqEl) lowEqEl.textContent = "";
    if (expEqEl) expEqEl.textContent = "";
    if (highEqEl) highEqEl.textContent = "";
    return;
  }
  const lowV = pv(hits?.low);
  const baseV = pv(hits?.base);
  const highV = pv(hits?.high);
  const lowF = fv(hits?.low);
  const baseF = fv(hits?.base);
  const highF = fv(hits?.high);
  setVal(lowEl, lowYearEl, hits?.low, lowV);
  setVal(expEl, expYearEl, hits?.base, baseV);
  setVal(highEl, highYearEl, hits?.high, highV);
  if (lowEqEl)
    lowEqEl.textContent = hits?.low
      ? `Equivalent that year: ${fmtCurrency(lowF || 0)}`
      : "";
  if (expEqEl)
    expEqEl.textContent = hits?.base
      ? `Equivalent that year: ${fmtCurrency(baseF || 0)}`
      : "";
  if (highEqEl)
    highEqEl.textContent = hits?.high
      ? `Equivalent that year: ${fmtCurrency(highF || 0)}`
      : "";
}
