let sheetPoint: { datasetIndex: number; index: number; step: (offset: number) => void } | null = null;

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
  const moved = new Map<number | undefined, number>();
  for (const row of rows) {
    if (index < (row.cashFrom ?? Infinity)) continue;
    const target = row.destination?.dateAdded;
    moved.set(target, (moved.get(target) || 0) + row.today);
  }
  const movedToday = moved.get(undefined) || 0;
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
    value.textContent = index >= (row.cashFrom ?? Infinity) ? "Moved to " + (row.destination?.name || "cash") : fmtCurrency(row[key][index]);
    if (index < (row.cashFrom ?? Infinity)) {
      const transferred = row.id == null ? 0 : moved.get(row.id) || 0;
      const diff = moneyDifference(row[key][index], row.isMaturedCash ? movedToday : row.today + transferred);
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
