// Before netWorth was stored separately, the opening forecast point
// included outstanding debts. Later points are projections, not balances.
function snapshotNetWorth(record: Snapshot, date: Date): number | null {
  if (Number.isFinite(record.netWorth)) return record.netWorth;
  for (const series of [record.forecast, record.expectedForecast]) {
    const opening = series?.[0];
    if (!Number.isFinite(opening?.value) || opening.date == null) continue;
    const start = new Date(opening.date);
    if (start <= date && start.getFullYear() === date.getFullYear() &&
        start.getMonth() === date.getMonth()) return opening.value;
  }
  return null;
}

// Derive display values without rewriting saved snapshots or their indices.
function snapshotTimeline(records: Snapshot[]) {
  return records.map((record, index) => {
    const date = new Date(record.date);
    return { record, index, date, netWorth: snapshotNetWorth(record, date) };
  }).sort((a, b) => +a.date - +b.date);
}

function snapshotYear(timeline: ReturnType<typeof snapshotTimeline>, year: number) {
  const rows = timeline.filter(({date}) => date.getFullYear() === year ||
    (date.getFullYear() === year - 1 && date.getMonth() === 11));
  // Only the final December reading can serve as the opening balance.
  const comparable = valid => {
    const readings = rows.filter(valid);
    return readings.length >= 2 && readings.at(-1).date.getFullYear() === year;
  };
  const assetsOnly = !comparable(row => Number.isFinite(row.netWorth)) &&
    comparable(row => Number.isFinite(row.record.value));
  const latest = new Map();
  let firstCapture;
  for (const row of rows) {
    // Never subtract an asset total from a debt-adjusted balance.
    const value = assetsOnly ? row.record.value : row.netWorth;
    if (!Number.isFinite(value)) continue;
    const month = row.date.getFullYear() === year ? row.date.getMonth() : -1;
    const reading = { value, date: row.date };
    if (month >= 0) firstCapture ??= reading;
    latest.set(month, reading);
  }
  const months = Array.from({ length: 12 }, (_, i) =>
    latest.has(i) && latest.has(i - 1) ? moneyDifference(latest.get(i).value, latest.get(i - 1).value) : null);
  const indices = [...latest.keys()];
  const first = indices[0];
  const last = indices.at(-1);
  // A single month can still have several captures. Show their actual
  // dates for the total, without inventing a previous month's bar.
  const start = first === last ? firstCapture : latest.get(first);
  const end = latest.get(last);
  const opening = start?.value;
  const change = start && start !== end ? moneyDifference(end.value, opening) : null;
  return { months, first, last, opening, change, assetsOnly, start, end };
}

function renderSnapshotChanges(timeline: ReturnType<typeof snapshotTimeline>) {
  const card = $("snapshotChanges");
  if (!card) return;
  const selector = $("changeYear");
  const years = [...new Set(timeline.filter(row => Number.isFinite(+row.date))
    .map(row => row.date.getFullYear()))].reverse();
  card.hidden = !years.length;
  if (!years.length) { selector.replaceChildren(); return; }
  const selected = Number(selector.value);
  selector.replaceChildren(...years.map(year => new Option(String(year), String(year))));
  if (years.includes(selected)) selector.value = selected;
  selector.onchange = () => {
    showAllSnapshots = false;
    renderSnapshots();
  };
  const year = Number(selector.value);
  const { months, first, last, opening, change, assetsOnly, start, end } = snapshotYear(timeline, year);
  const metric = assetsOnly ? "Asset change" : "Net worth change";
  $("changeTitle").textContent = metric;
  selector.setAttribute("aria-label", "Snapshot history year");
  const period = i => new Date(year, i, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
  const total = $("changeTotal");
  total.textContent = change == null ? "—" : signedMoney(change);
  const percent = change != null && opening > 0
    ? ` · ${(change / opening).toLocaleString("en-GB", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" })}` : "";
  const dates = change == null ? "" : first === last
    ? `${fmtDate(start.date)} – ${fmtDate(end.date)}`
    : `${period(first)} – ${period(last)}`;
  $("changePeriod").textContent = change == null ? "Save another snapshot to compare balances."
    : dates + percent;
  const bars = $("changeBars");
  bars.hidden = !months.some(v => v != null);
  const max = Math.max(0.01, ...months.map(Math.abs));
  const note = $("changeNote");
  const explanation = assetsOnly ? "Comparing assets because earlier debt balances are unavailable. " : "";
  note.textContent = explanation + (bars.hidden ? "" : "Changes compare the latest snapshots in consecutive months. Select a bar for details.");
  bars.innerHTML = months.map((v, i) => {
    const label = period(i) + (v == null ? " · No comparison" : " · " + signedMoney(v));
    const state = v == null ? "missing" : v < 0 ? "loss" : v > 0 ? "gain" : "flat";
    return `<button type="button" class="${state}" aria-label="${label}" title="${label}"
      style="--bar:${Math.abs(v) / max * 44}%"><span>${period(i)[0]}</span></button>`;
  }).join("");
  bars.onclick = event => {
    const button = event.target.closest("button");
    if (button) note.textContent = explanation + button.title;
  };
}

function selectedSnapshotHistory(timeline = snapshotTimeline(snapshots)) {
  const year = Number($("changeYear")?.value);
  return year ? timeline.filter(row => row.date.getFullYear() === year) : timeline;
}

function renderSnapshots() {
  $("snapshotsHeader").style.display = snapshots.length > 0 ? "block" : "none";
  const timeline = snapshotTimeline(snapshots);
  renderSnapshotChanges(timeline);
  const history = selectedSnapshotHistory(timeline);
  const lastIndex = timeline.indexOf(history.at(-1));
  const visibleSnapshots = showAllSnapshots ? history : history.slice(-SNAPSHOT_DISPLAY_LIMIT);

  $("snapshotUl").innerHTML = visibleSnapshots.slice().reverse()
    .map(({record: s, index: i, date, netWorth}, position) => {
      const previous = timeline[lastIndex - 1 - position];
      const hasNet = Number.isFinite(netWorth);
      const delta = hasNet && Number.isFinite(previous?.netWorth) ? moneyDifference(netWorth, previous.netWorth) : null;
      const title = document.createElement("span");
      title.textContent = s.name;
      return `
  <li class="snapshot-row">
      <div class="min-w-0 wrap-anywhere">
        <strong>${title.innerHTML}</strong>
        <small>${fmtDate(date)} · ${hasNet ? "Net worth" : "Assets"}</small>
        <span>${fmtCurrency(hasNet ? netWorth : s.value)}</span>
      </div>
      <div class="snapshot-tools">
        ${delta == null ? "" : `<span class="snapshot-delta ${delta < 0 ? "loss" : delta > 0 ? "gain" : ""}" title="Since previous snapshot">${signedMoney(delta)}</span>`}
        <button data-action="view-snapshot" data-index="${i}" class="hidden text-blue-500 hover:text-blue-700 sm:inline-block">View Details</button>
        <button data-action="rename-snapshot" data-index="${i}" class="hidden sm:inline-flex btn-icon text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200" title="Rename Snapshot">
          <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
        </button>
        <button data-action="delete-snapshot" data-index="${i}" class="hidden sm:inline-flex btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Snapshot">
          <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
        </button>
        <div class="relative ml-auto sm:hidden">
          <button
            type="button"
            class="btn btn-gray px-3 py-1.5 text-sm font-medium flex items-center gap-2"
            data-action="toggle-snapshot-actions"
            data-index="${i}"
            data-snapshot-toggle="${i}"
            aria-expanded="false"
          >
            <span class="sr-only">Actions</span>
            <i aria-hidden="true" class="fa-solid fa-ellipsis"></i>
          </button>
          <div
            class="hidden absolute right-0 mt-2 w-44 rounded-lg border border-gray-200 bg-white py-1 shadow-lg z-20 dark:border-gray-600 dark:bg-gray-700"
            data-snapshot-menu="${i}"
          >
            <button type="button" data-action="view-snapshot" data-index="${i}" class="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600">View Details</button>
            <button type="button" data-action="rename-snapshot" data-index="${i}" class="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600">Edit name</button>
            <button type="button" data-action="delete-snapshot" data-index="${i}" class="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-gray-600">Delete</button>
          </div>
        </div>
      </div>
  </li>`;
    })
    .join("");

  const snapshotSeeMore = $("snapshotSeeMore");
  if (snapshotSeeMore) {
    const hasMoreThanLimit = history.length > SNAPSHOT_DISPLAY_LIMIT;
    snapshotSeeMore.classList.toggle("hidden", !hasMoreThanLimit);
    if (hasMoreThanLimit) {
      snapshotSeeMore.textContent = showAllSnapshots ? "Show less" : "See more";
    }
  }

  closeSnapshotActionMenus();
  updateSnapshotChart();
  renderProgressCheck();
  updateSnapshotComparisonCard();
}
function closeSnapshotActionMenus() {
  document
    .querySelectorAll("[data-snapshot-menu]")
    .forEach((menu) => menu.classList.add("hidden"));
  document
    .querySelectorAll("[data-snapshot-toggle]")
    .forEach((btn) => btn.setAttribute("aria-expanded", "false"));
}

function renderProgressCheck() {
  const card = $("progressCheckCard");
  const empty = $("progressCheckEmpty");
  const controls = $("progressCheckControls");
  const select = $("progressCheckSelect");
  const result = $("progressCheckResult");
  if (!card || !select || !result) return;

  if (snapshots.length === 0) {
    if (empty) empty.classList.remove("hidden");
    if (controls) controls.classList.add("hidden");
    select.innerHTML = "";
    progressCheckSelection = null;
    result.innerHTML =
      '<p class="text-sm text-gray-500 dark:text-gray-400">Take a snapshot to unlock forecast progress comparisons.</p>';
    return;
  }

  if (empty) empty.classList.add("hidden");
  if (controls) controls.classList.remove("hidden");

  const previousSelection = progressCheckSelection;
  const options = snapshots
    .map(
      (s) =>
        `<option value="${s.date}">${s.name} (${fmtDate(new Date(s.date))})</option>`,
    )
    .join("");
  select.innerHTML = options;

  const hasPrev = previousSelection
    ? snapshots.some((s) => s.date === previousSelection)
    : false;
  const selectedValue = hasPrev
    ? previousSelection
    : snapshots[snapshots.length - 1].date;
  select.value = selectedValue;
  progressCheckSelection = selectedValue;

  select.onchange = (ev) => {
    progressCheckSelection = ev.target.value;
    updateProgressCheckResult();
  };

  updateProgressCheckResult();
}

function updateProgressCheckResult() {
  const select = $("progressCheckSelect");
  const result = $("progressCheckResult");
  if (!select || !result) return;

  if (snapshots.length === 0) {
    result.innerHTML =
      '<p class="text-sm text-gray-500 dark:text-gray-400">Take a snapshot to unlock forecast progress comparisons.</p>';
    return;
  }

  const selectedDate = select.value;
  const snapshot = snapshots.find((s) => s.date === selectedDate);
  if (!snapshot) {
    result.innerHTML =
      '<p class="text-sm text-gray-500 dark:text-gray-400">Select a snapshot to see how you compare with its saved expected projection.</p>';
    return;
  }

  const forecastSeries = snapshot.forecast || snapshot.expectedForecast;
  if (!Array.isArray(forecastSeries) || forecastSeries.length === 0) {
    result.innerHTML =
      '<p class="text-sm text-gray-500 dark:text-gray-400">This snapshot does not include saved projection data. Capture a new snapshot to compare expected progress.</p>';
    return;
  }

  const comparison = Forecast.snapshotAt(snapshot, new Date());
  if (!comparison) {
    result.textContent = "No saved forecast is available for this date.";
    return;
  }
  const { value: forecastValue, date: comparisonDate, expired, legacy } = comparison;
  if (expired) {
    result.textContent = `This forecast ended on ${fmtDate(comparisonDate)} at ${fmtCurrency(forecastValue)}. Take a new snapshot for a current projection.`;
    return;
  }

  const currentNetWorth = calculateNetWorth();
  const diff = moneyDifference(currentNetWorth, forecastValue);
  const tolerance = 1;
  const diffAbs = fmtCurrency(Math.abs(diff));
  const diffSigned = signedMoney(diff);
  const statusClass =
    diff > tolerance
      ? "text-green-600 dark:text-green-400"
      : diff < -tolerance
        ? "text-red-600 dark:text-red-400"
        : "text-blue-600 dark:text-blue-400";
  const statusText =
    diff > tolerance
      ? `You're ahead of this expected projection by ${diffAbs}.`
      : diff < -tolerance
        ? `You're behind this expected projection by ${diffAbs}.`
        : `You're tracking this expected projection closely (within ${diffAbs}).`;

  result.innerHTML = `
    <div class="space-y-3">
      <p class="text-sm text-gray-600 dark:text-gray-300">
        Saved projection from <strong>${snapshot.name}</strong> expected <span class="whitespace-nowrap">${fmtCurrency(
          forecastValue,
        )}</span> by ${fmtDate(comparisonDate)}.
      </p>
      ${legacy ? '<p class="text-sm">This older snapshot only has monthly totals. The comparison uses the last saved point.</p>' : ""}
      <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Current Net Worth</p>
          <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(
            currentNetWorth,
          )}</p>
        </div>
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">${legacy ? "Last saved projection" : "Projected by Now"}</p>
          <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(
            forecastValue,
          )}</p>
        </div>
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Difference</p>
          <p class="text-lg font-semibold ${statusClass}">${diffSigned}</p>
          <p class="text-xs mt-1 ${statusClass}">${statusText}</p>
        </div>
      </div>
    </div>
  `;
}

// Compare the same rounded balances that the user sees, independently
// of the larger thresholds used to colour small changes neutrally.
