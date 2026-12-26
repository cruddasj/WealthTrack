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
  // Keep every comparable capture, including multiple saves in one month.
  // The final December balance can open the year but is never a bar itself.
  const readings = rows.map(row => ({
    date: row.date, value: assetsOnly ? row.record.value : row.netWorth,
  })).filter(row => Number.isFinite(row.value));
  const first = readings.findIndex(row => row.date.getFullYear() === year);
  const series = first < 0 ? [] : readings.slice(Math.max(0, first - 1));
  const start = series[0];
  const end = series.at(-1);
  const changes = series.slice(1).map((reading, i) => ({
    from: series[i].date, to: reading.date,
    delta: moneyDifference(reading.value, series[i].value),
  }));
  const change = changes.length ? moneyDifference(end.value, start.value) : null;
  return { changes, opening: start?.value, change, assetsOnly, start, end };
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
  const { changes, opening, change, assetsOnly, start, end } = snapshotYear(timeline, year);
  const metric = assetsOnly ? "Asset change" : "Net worth change";
  $("changeTitle").textContent = metric;
  selector.setAttribute("aria-label", "Snapshot history year");
  const total = $("changeTotal");
  total.textContent = change == null ? "—" : signedMoney(change);
  const percent = change != null && opening > 0
    ? ` · ${(change / opening).toLocaleString("en-GB", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" })}` : "";
  $("changePeriod").textContent = change == null ? "Save another snapshot to compare balances."
    : `${fmtDate(start.date)} – ${fmtDate(end.date)}${percent}`;
  const bars = $("changeBars");
  bars.hidden = !changes.length;
  const max = changes.reduce((peak, item) => Math.max(peak, Math.abs(item.delta)), 0.01);
  const note = $("changeNote");
  const explanation = assetsOnly ? "Comparing assets because earlier debt balances are unavailable. " : "";
  note.textContent = explanation + (bars.hidden ? "" : "Each bar shows the change since the previous comparable snapshot. Select a bar for details.");
  bars.innerHTML = changes.map(({ from, to, delta }) => {
    const label = `${fmtDate(from)} – ${fmtDate(to)} · ${signedMoney(delta)}`;
    const state = delta < 0 ? "loss" : delta > 0 ? "gain" : "flat";
    const date = to.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return `<button type="button" class="${state}" aria-label="${label}" title="${label}"
      style="--bar:${Math.abs(delta) / max * 44}%"><span>${date}</span></button>`;
  }).join("");
  bars.scrollLeft = 0;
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
  const preview = history.slice(-SNAPSHOT_DISPLAY_LIMIT);
  const hasMore = timeline.length > preview.length;
  if (!hasMore) showAllSnapshots = false;
  const visibleSnapshots = showAllSnapshots ? timeline : preview;
  const lastIndex = timeline.indexOf(visibleSnapshots.at(-1));
  $("snapshotsHeader").textContent = showAllSnapshots
    ? "All saved snapshots · Latest first"
    : "Saved Snapshots · Latest first";

  $("snapshotUl").innerHTML = visibleSnapshots.slice().reverse()
    .map(({record: s, index: i, date, netWorth}, position) => {
      const previous = timeline[lastIndex - 1 - position];
      const hasNet = Number.isFinite(netWorth);
      const delta = hasNet && Number.isFinite(previous?.netWorth) ? moneyDifference(netWorth, previous.netWorth) : null;
      const title = document.createElement("span");
      title.textContent = s.name;
      return `
  <li class="snapshot-row">
      <strong class="wrap-anywhere">${title.innerHTML}</strong>
      <div class="snapshot-balances wrap-anywhere">
        <small>${fmtDate(date)} · ${hasNet ? "Net worth" : "Assets"}</small>
        <span>${fmtCurrency(hasNet ? netWorth : s.value)}</span>
        ${delta == null ? "" : `<span class="snapshot-delta ${delta < 0 ? "loss" : delta > 0 ? "gain" : ""}" title="Since previous snapshot">${signedMoney(delta)}</span>`}
      </div>
      <div class="snapshot-tools">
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
    snapshotSeeMore.classList.toggle("hidden", !hasMore);
    snapshotSeeMore.setAttribute("aria-expanded", String(showAllSnapshots));
    snapshotSeeMore.textContent = showAllSnapshots ? "Show less" : "See more";
  }

  closeSnapshotActionMenus();
  updateSnapshotChart();
  renderProgressCheck();
  updateSnapshotComparisonCard();
  renderMobileComparison();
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
  const scenarios = [
    ["Low growth", snapshot.lowForecast],
    ["Expected growth", forecastSeries],
    ["High growth", snapshot.highForecast],
  ] as const;
  const progress = scenarios.map(([label, forecast]) => {
    const point = forecast && Forecast.snapshotAt({ ...snapshot, forecast }, new Date());
    if (!point || point.expired) return `<p>${label} · Not saved</p>`;
    const gap = moneyDifference(currentNetWorth, point.value);
    const text = gap > 0 ? "Ahead by " : "Behind by ";
    return `<p class="sheet-row"><span>${label}</span><strong class="${gap > 0 ? "gain" : gap < 0 ? "loss" : ""}">${gap ? text + fmtCurrency(Math.abs(gap)) : "On track"}</strong></p>`;
  }).join("");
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
      ${progress}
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

function setupHistoricSnapshots() {
  const form = $("historicForm");
  const date = form.elements.pastDate;
  const balances = $("pastBalances");
  const add = () => {
    const row = document.createElement("div");
    row.className = "past-row";
    row.innerHTML = `<select class="input-field" aria-label="Balance type"><option>Asset</option><option>Debt</option></select>
      <input class="input-field" placeholder="Name" aria-label="Balance name" required maxlength="100" pattern="[^&lt;&gt;]*">
      <input class="input-field" placeholder="£0.00" aria-label="Balance amount" type="number" min="0" step="0.01" required>
      <button type="button" aria-label="Remove balance" class="btn-icon"><i class="fa-solid fa-trash"></i></button>`;
    const remove = row.querySelector("button");
    remove.hidden = !balances.childElementCount;
    remove.onclick = () => row.remove();
    balances.append(row);
  };
  add();
  $("addBalance").onclick = add;
  form.onsubmit = event => {
    event.preventDefault();
    const when = new Date(date.value + "T12:00:00");
    if (!Number.isFinite(+when) || +when >= startOfToday()) return showAlert("Choose a date before today.");
    if (snapshots.some(s => new Date(s.date).toDateString() === when.toDateString())) {
      return showAlert("A snapshot already exists for that date.");
    }
    const name = form.elements.titleText.value.trim();
    if (!name) return showAlert("Enter a snapshot name.");
    const holdings = [];
    const debts = [];
    for (const row of balances.children) {
      const [label, amount] = row.querySelectorAll("input");
      if (!label.value.trim()) return showAlert("Name each balance.");
      const entries = row.querySelector("select").value === "Asset" ? holdings : debts;
      entries.push({ name: label.value.trim(), value: amount.valueAsNumber });
    }
    const sum = entries => entries.reduce((total, item) => total + Math.round(item.value * 100), 0) / 100;
    const value = sum(holdings);
    snapshots.push({ name, date: when.toISOString(), assets: holdings, liabilities: debts,
      value, netWorth: moneyDifference(value, sum(debts)) });
    snapshots.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    persist();
    updateEmptyStates();
    showAllSnapshots = true;
    const year = String(when.getFullYear());
    $("changeYear").add(new Option(year, year, true, true));
    renderSnapshots();
    form.reset();
    balances.replaceChildren();
    add();
    showAlert("Historic snapshot saved.");
  };
}
