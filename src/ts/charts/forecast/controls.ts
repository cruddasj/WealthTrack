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
