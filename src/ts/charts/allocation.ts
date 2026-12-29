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
  const tooltip = $("allocationTooltip");
  if (tooltip) tooltip.hidden = true;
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

  renderBalanceLegend(legend, rows.map((row, i) => ({ ...row, colour: colours[i] })), () => assetBreakdownChart);

  const cfg = {
    type: "doughnut",
    plugins: [{
      id: "allocationCentre",
      beforeTooltipDraw() {
        // The desktop label is positioned outside the centre text.
        if (tooltip && window.innerWidth >= 768) return false;
      },
      afterDraw(chart) {
        const desktop = tooltip && window.innerWidth >= 768;
        const point = chart.tooltip?.opacity && chart.tooltip.dataPoints?.[0];
        if (centre) centre.hidden = !desktop && !!point;
        if (tooltip) {
          tooltip.hidden = !desktop || !point;
          if (!tooltip.hidden) tooltip.textContent = pieTooltip(point);
        }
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

function updateFuturePortfolioCard(projection = lastForecastScenarios) {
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

  const scenarios = projection?.assetDetails ? projection : refreshGoalForecast();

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
  const index = targetDate > labels.at(-1) ? -1 : labels.findLastIndex(date => date.getTime() <= cutoff);
  if (index < 0) {
    resetOutputs(
      "Extend your forecast horizon (for example by updating your goal target year) to cover this date.",
    );
    return;
  }

  const ranks = allocationRanks();
  let extra = ranks.size;
  const rawRows = assetDetails.map((detail, i) => {
    const asset = assets[i];
    const icon = asset ? resolvePortfolioIcon(asset.name, asset.portfolioIcon)[1]
      : detail.isGlobalEvent ? "calendar-days" : "wallet";
    const values = detail[scenarioKey] || detail.base || [];
    return {
      name: detail.name || "Asset",
      icon, colour: portfolioColour(ranks.get(asset) ?? extra++),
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
    renderBalanceLegend($("futurePortfolioLegend"), chartRows, () => futurePortfolioChart);
    // Hidden slice indices must not transfer to another projected holding.
    futurePortfolioChart?.data.datasets[0]?.data.forEach((_, i) => {
      if (!futurePortfolioChart.getDataVisibility(i)) futurePortfolioChart.toggleDataVisibility(i);
    });
    const data = {
      labels: chartRows.map((row) => row.name),
      datasets: [
        {
          data: chartRows.map((row) => row.value),
          backgroundColor: chartRows.map(row => row.colour),
          spacing: 3, borderWidth: 0, hoverOffset: 8,
        },
      ],
    };
    const cfg = {
      type: "doughnut",
      data,
      plugins: [{
        id: "futureCentre",
        afterDraw(chart) {
          $("futureCentre").hidden = !!chart.tooltip?.opacity;
        },
      }],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "80%",
        plugins: {
          legendPad: false,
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
    const baseText = `Projection for ${formattedDate} using your ${scenarioLabel} growth scenario. The chart shows selected positive balances. Net worth includes all balances and debts.`;
    noteEl.textContent = eventsActive
      ? baseText
      : `${baseText} Scenario Modelling events are currently paused, so one-off adjustments are not included.`;
  }
}
