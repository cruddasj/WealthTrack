function portfolioColour(index: number) {
  const palette = ["#31d5a2", "#719fff", "#62cedf", "#f2ba6f", "#fa889c", "#99c879"];
  return palette[index] || `hsl(${index * 137.5 % 360} 65% 65%)`;
}

function renderAssetBreakdownChart() {
  const has = assets.length > 0;
  $("assetBreakdownChart").hidden = !has;
  $("noAssetMessage").hidden = has;
  const tableContainer = $("assetBreakdownTableContainer");
  const centre = $("allocationCentre");
  const legend = $("assetBreakdownLegend");
  if (centre) centre.hidden = !has;
  if (tableContainer) tableContainer.hidden = !has;
  if (!has) {
    assetBreakdownChart?.destroy();
    assetBreakdownChart = null;
    legend?.replaceChildren();
    return;
  }
  const rows = assets.map(asset => ({
    name: asset.name,
    icon: resolvePortfolioIcon(asset.name, asset.portfolioIcon)[1],
    value: calculateCurrentValue(asset),
  })).sort((a, b) => b.value - a.value);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const colours = rows.map((_, i) => portfolioColour(i));
  if (centre) {
    centre.innerHTML = `Total<strong>${fmtCurrency(total)}</strong>${rows.length} ${rows.length === 1 ? "asset" : "assets"}`;
  }

  if (legend) {
    legend.replaceChildren();
    rows.forEach((row, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.style.setProperty("--slice", colours[i]);
      button.innerHTML = `<i class="fa-solid fa-${row.icon}" aria-hidden="true"></i>
        <span></span><strong>${fmtCurrency(row.value)}
        <small>${total ? +(100 * row.value / total).toFixed(2) : 0}%</small></strong>`;
      button.querySelector("span").textContent = row.name;
      const highlight = (active: boolean) => {
        if (window.innerWidth < 768 || !assetBreakdownChart) return;
        const visible = active && assetBreakdownChart.getDataVisibility(i);
        assetBreakdownChart.setActiveElements(visible ? [{ datasetIndex: 0, index: i }] : []);
        assetBreakdownChart.draw();
      };
      button.onmouseenter = button.onfocus = () => highlight(true);
      button.onmouseleave = button.onblur = () => highlight(false);
      button.onclick = () => {
        highlight(false);
        assetBreakdownChart.toggleDataVisibility(i);
        assetBreakdownChart.update();
      };
      legend.appendChild(button);
    });
  }

  const cfg = {
    type: "doughnut",
    plugins: [{
      id: "allocationCentre",
      afterDraw(chart) {
        // Allow the canvas tooltip to occupy the centre of the ring.
        if (centre) centre.hidden = !!chart.tooltip?.opacity;
      },
    }],
    data: {
      labels: rows.map(row => row.name),
      datasets: [{ data: rows.map(row => row.value), backgroundColor: colours, borderWidth: 0, spacing: 3, hoverOffset: 8 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "80%",
      plugins: {
        // A hidden legend must not push the ring below its centred text.
        legendPad: false,
        htmlLegend: { containerID: "assetBreakdownLegend" },
        legend: { display: false },
        tooltip: { callbacks: { label: pieTooltip } },
      },
    },
  };
  // Visibility is indexed by slice. Do not transfer a hidden slice to another account.
  assetBreakdownChart?.data.datasets[0]?.data.forEach((_, i) => {
    if (!assetBreakdownChart.getDataVisibility(i)) assetBreakdownChart.toggleDataVisibility(i);
  });
  assetBreakdownChart = ensureChart(assetBreakdownChart, $("assetBreakdownChart").getContext("2d"), cfg);
  updateChartTheme();
}

function updateFuturePortfolioCard() {
  const card = $("futurePortfolioCard");
  if (!card) return;
  const messageEl = $("futurePortfolioMessage");
  const resultEl = $("futurePortfolioResult");
  const totalEl = $("futurePortfolioTotal");
  const noteEl = $("futurePortfolioScenarioNote");
  const tableBody = $("futurePortfolioTableBody");
  const tableContainer = $("futurePortfolioTableContainer");
  const scenarioSelect = $("futurePortfolioScenario");
  const dateInput = $("futurePortfolioDate");
  const eventsActive = !!scenarioEventsEnabled;

  const resetOutputs = (message) => {
    if (futurePortfolioChart) {
      futurePortfolioChart.destroy();
      futurePortfolioChart = null;
    }
    const futureLegendContainer = $("futurePortfolioLegend");
    if (futureLegendContainer) futureLegendContainer.innerHTML = "";
    if (tableBody) tableBody.innerHTML = "";
    if (tableContainer) tableContainer.classList.add("hidden");
    if (resultEl) resultEl.classList.add("hidden");
    if (messageEl) {
      if (message) messageEl.textContent = message;
      messageEl.classList.remove("hidden");
    }
  };

  if (!assets.length) {
    resetOutputs(
      "Add an asset to unlock future portfolio projections using your growth scenarios.",
    );
    return;
  }

  const scenarioKey = scenarioSelect?.value || "";
  const dateStr = dateInput?.value;
  if (!scenarioKey || !dateStr) {
    resetOutputs(
      "Select a growth scenario and future date to see the projected breakdown.",
    );
    return;
  }

  const targetDate = new Date(toTimestamp(dateStr) ?? NaN);
  if (Number.isNaN(targetDate.getTime())) {
    resetOutputs("Enter a valid future date to view projected values.");
    return;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  targetDate.setHours(0, 0, 0, 0);
  if (targetDate <= today) {
    resetOutputs("Choose a future date to view projected values.");
    return;
  }

  let scenarios = lastForecastScenarios;
  if (!scenarios || !Array.isArray(scenarios.labels)) {
    scenarios = buildForecastScenarios(null, { includeBreakdown: true });
  } else if (!scenarios.assetDetails) {
    scenarios = buildForecastScenarios(null, { includeBreakdown: true });
  }

  const labels = scenarios?.labels || [];
  const assetDetails = scenarios?.assetDetails || [];
  if (!labels.length || !assetDetails.length) {
    resetOutputs(
      "Add growth assumptions to your assets to unlock projected values.",
    );
    return;
  }

  // Use the last completed forecast point. The final label can be a
  // December closing balance, which is unavailable earlier in December.
  const cutoff = new Date(targetDate).setHours(23, 59, 59, 999);
  const index = targetDate > labels.at(-1) ? -1 : labels.findLastIndex(date => date <= cutoff);
  if (index < 0) {
    resetOutputs(
      "Extend your forecast horizon (for example by updating your goal target year) to cover this date.",
    );
    return;
  }

  const rawRows = assetDetails.map((detail) => {
    const values = detail[scenarioKey] || detail.base || [];
    return {
      name: detail.name || "Asset",
      value: values[index] ?? 0,
    };
  });

  const rows = rawRows.filter(row => Math.abs(row.value) >= 0.005);
  const sortedRows = rows.sort((a, b) => b.value - a.value);
  const total = scenarios[scenarioKey][index];
  const chartRows = sortedRows.filter((row) => row.value > 0);
  const positiveTotal = chartRows.reduce((sum, row) => sum + row.value, 0);

  if (tableBody) {
    tableBody.innerHTML = sortedRows
      .map((row) => {
        const share =
          positiveTotal > 0 && row.value > 0
            ? ((row.value / positiveTotal) * 100).toFixed(2)
            : "—";
        return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
      <td class="px-6 py-3 whitespace-nowrap">${row.name}</td>
      <td class="px-6 py-3 whitespace-nowrap font-semibold">${fmtCurrency(row.value)}</td>
      <td class="px-6 py-3 whitespace-nowrap">${share}${share === "—" ? "" : "%"}</td>
    </tr>`;
      })
      .join("");
  }

  if (tableContainer)
    tableContainer.classList.toggle("hidden", !sortedRows.length);

  if (!chartRows.length) {
    futurePortfolioChart?.destroy();
    futurePortfolioChart = null;
    const legend = $("futurePortfolioLegend");
    if (legend) legend.innerHTML = "";
  }
  $("futurePortfolioChart").parentElement.hidden = !chartRows.length;
  if (chartRows.length) {
    const data = {
      labels: chartRows.map((row) => row.name),
      datasets: [
        {
          data: chartRows.map((row) => row.value),
          backgroundColor: chartRows.map((_, i) => portfolioColour(i)),
        },
      ],
    };
    const cfg = {
      type: "doughnut",
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "70%",
        layout: {
          padding: {
            bottom: 36,
          },
        },
        plugins: {
          htmlLegend: { containerID: "futurePortfolioLegend" },
          legend: { display: false },
          tooltip: { callbacks: { label: pieTooltip } },
        },
      },
    };
    const canvas = $("futurePortfolioChart");
    if (canvas) {
      futurePortfolioChart = ensureChart(
        futurePortfolioChart,
        canvas.getContext("2d"),
        cfg,
      );
      updateChartTheme();
    }
  }

  const formattedDate = labels[index].toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const scenarioLabel = SCENARIO_LABELS[scenarioKey] || SCENARIO_LABELS.base;
  if (messageEl) messageEl.classList.add("hidden");
  if (resultEl) resultEl.classList.remove("hidden");
  if (totalEl) totalEl.textContent = fmtCurrency(total);
  if (noteEl) {
    const baseText = `Net worth at the forecast point on ${formattedDate} using your ${scenarioLabel} growth scenario. Percentages show shares of positive balances only.`;
    noteEl.textContent = eventsActive
      ? baseText
      : `${baseText} Scenario Modelling events are currently paused, so one-off adjustments are not included.`;
  }
}
