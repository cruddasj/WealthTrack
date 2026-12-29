function submitEventForm(form: HTMLFormElement) {
  const direction = form.eventDirection?.value === "loss" ? "loss" : "gain";
  const rawAmount = parseFloat(form.eventAmount.value);
  const normalizedAmount = Number.isFinite(rawAmount)
    ? Math.abs(rawAmount)
    : NaN;
  const ev: ScenarioEvent = {
    name: form.eventName.value,
    amount: direction === "loss" ? -normalizedAmount : normalizedAmount,
    isPercent: form.eventType.value === "percent",
    date: toTimestamp(form.eventDate.value),
  };
  const assetId = form.eventAsset.value;
  if (assetId) ev.assetId = Number(assetId);
  if (!ev.name || !Number.isFinite(ev.amount) || !ev.date) return;
  simEvents.push(ev);
  simEvents.sort((a, b) => a.date - b.date);
  renderEvents();
  updateEmptyStates();
  form.reset();
  if (form.eventDirection) form.eventDirection.value = "gain";
}

function submitStressTestForm() {
  const runsInput = document.getElementById("stressRuns") as HTMLInputElement;
  const scenarioSelect = document.getElementById("stressScenario") as HTMLSelectElement;
  const runs = runsInput.valueAsNumber;
  const scenario = scenarioSelect?.value || "base";
  if (!canRunStressTest()) {
    updateEmptyStates();
    return;
  }
  if (!stressAssetIds.size) {
    assets.forEach((a) => stressAssetIds.add(a.dateAdded));
    renderStressAssetOptions();
  }
  const selected = [...stressAssetIds];
  if (selected.length === 0) {
    const target = $("stressTestResult");
    if (target)
      target.innerHTML =
        '<p class="text-red-600">Select at least one asset for the stress test.</p>';
    return;
  }
  const res = runStressTest(runs, scenario, selected);
  runsInput.value = String(res.runs);
  const fmt = (date: Date) => date.toLocaleString("default", { month: "short", year: "numeric" });
  const year = getGoalTargetYear();
  const horizon = year ? `by ${year}` : "within 30 years";
  let html = `<p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${res.latest
    ? `Suggested goal date: ${fmt(res.latest)}`
    : "No suggested date"}</p>
    <p>${res.successes} of ${res.runs} simulations reached the goal ${horizon} (${Number(res.pct.toFixed(1))}%).</p>`;
  if (res.latest) {
    html += `<p class="mt-2 text-gray-600 dark:text-gray-300">Earliest: ${fmt(res.earliest)} · Median: ${fmt(res.median)}</p>`;
  }
  stressSampleEvents = res.sample.events;
  stressSort = { key: "date", dir: "asc" };
  html += `<div id="stressEventsCard" class="card is-collapsible collapsed mt-4">
  <h4 class="text-md font-medium text-gray-900 dark:text-gray-100">${res.latest ? "Events from the suggested run" : "Sample events"}</h4>
  <div class="card-body">
    <div class="overflow-x-auto">
      <table data-summary-column="2" class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
        <thead id="stressEventsTableHeader" class="bg-gray-200 dark:bg-gray-700"></thead>
        <tbody id="stressEventsTableBody" class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700"></tbody>
      </table>
    </div>
  </div>
</div>`;
  const resEl = $("stressTestResult");
  if (resEl) {
    resEl.className = "mt-4 text-sm";
    resEl.innerHTML = html;
  }
  buildStressHeader();
  renderStressEvents();
  setupCardCollapsing();
}
