function moneyDifference(current: number, previous: number) {
  return (Math.round(current * 100) - Math.round(previous * 100)) / 100;
}

function signedMoney(value) {
  return (value > 0 ? "+" : "") + fmtCurrency(value);
}

function summarizeSnapshotAssets(assetList) {
  const aggregate = new Map();
  if (Array.isArray(assetList)) {
    assetList.forEach((item) => {
      const name = (item?.name || "").trim();
      if (!name) return;
      const rawValue = Number(item?.value);
      const value = Number.isFinite(rawValue) ? rawValue : 0;
      aggregate.set(name, (aggregate.get(name) || 0) + value);
    });
  }
  const entries = Array.from(aggregate.entries()).map(([name, value]) => ({
    name,
    value,
  }));
  const total = entries.reduce((sum, entry) => sum + entry.value, 0);
  return { total, entries, map: aggregate };
}

function getSnapshotsAfter(dateValue) {
  if (!dateValue) return [];
  const baseTime = Date.parse(dateValue);
  if (!Number.isFinite(baseTime)) return [];
  return snapshots
    .filter((s) => Date.parse(s.date) > baseTime)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

function updateSnapshotComparisonCard() {
  const card = $("snapshotComparisonCard");
  if (!card) return;
  const empty = $("snapshotComparisonEmpty");
  const controls = $("snapshotComparisonControls");
  const baseSelect = $("snapshotComparisonBase");
  const targetGroup = $("snapshotComparisonTargetGroup");
  const targetSelect = $("snapshotComparisonTarget");
  const modeSelect = $("snapshotComparisonMode");

  if (!snapshots.length) {
    if (empty) empty.classList.remove("hidden");
    if (controls) controls.classList.add("hidden");
    if (targetGroup) targetGroup.classList.add("hidden");
    snapshotComparisonState = {
      baseDate: null,
      mode: "current",
      targetDate: null,
    };
    if (modeSelect) {
      modeSelect.value = "current";
      modeSelect.disabled = true;
      const snapshotOption = modeSelect.querySelector(
        'option[value="snapshot"]',
      );
      if (snapshotOption) snapshotOption.disabled = true;
      modeSelect.onchange = null;
    }
    if (baseSelect) baseSelect.onchange = null;
    if (targetSelect) targetSelect.onchange = null;
    const result = $("snapshotComparisonResult");
    if (result) result.innerHTML = "";
    return;
  }

  if (empty) empty.classList.add("hidden");
  if (controls) controls.classList.remove("hidden");

  if (baseSelect) {
    baseSelect.innerHTML = snapshots
      .map(
        (s) =>
          `<option value="${s.date}">${s.name} (${fmtDate(new Date(s.date))})</option>`,
      )
      .join("");
  }

  if (
    !snapshotComparisonState.baseDate ||
    !snapshots.some((s) => s.date === snapshotComparisonState.baseDate)
  ) {
    snapshotComparisonState.baseDate = snapshots[snapshots.length - 1].date;
  }

  const baseSnapshot = snapshots.find(
    (s) => s.date === snapshotComparisonState.baseDate,
  );
  if (baseSelect) baseSelect.value = snapshotComparisonState.baseDate;

  const laterSnapshots = getSnapshotsAfter(baseSnapshot?.date);

  if (snapshotComparisonState.mode === "snapshot" && !laterSnapshots.length) {
    snapshotComparisonState.mode = "current";
    snapshotComparisonState.targetDate = null;
  }

  if (modeSelect) {
    modeSelect.disabled = false;
    const snapshotOption = modeSelect.querySelector('option[value="snapshot"]');
    if (snapshotOption) snapshotOption.disabled = !laterSnapshots.length;
    if (
      snapshotComparisonState.mode === "snapshot" &&
      snapshotOption &&
      snapshotOption.disabled
    ) {
      snapshotComparisonState.mode = "current";
    }
    modeSelect.value = snapshotComparisonState.mode;
    modeSelect.onchange = (ev) => {
      const nextMode = ev.target.value === "snapshot" ? "snapshot" : "current";
      snapshotComparisonState.mode = nextMode;
      if (nextMode === "snapshot" && !laterSnapshots.length) {
        snapshotComparisonState.mode = "current";
      }
      if (snapshotComparisonState.mode !== "snapshot") {
        snapshotComparisonState.targetDate = null;
      }
      updateSnapshotComparisonCard();
      renderSnapshotComparisonResult();
    };
  }

  if (
    snapshotComparisonState.mode === "snapshot" &&
    !laterSnapshots.some((s) => s.date === snapshotComparisonState.targetDate)
  ) {
    snapshotComparisonState.targetDate = laterSnapshots[0]?.date || null;
  }

  if (targetSelect) {
    targetSelect.innerHTML = laterSnapshots
      .map(
        (s) =>
          `<option value="${s.date}">${s.name} (${fmtDate(new Date(s.date))})</option>`,
      )
      .join("");
    if (snapshotComparisonState.targetDate) {
      targetSelect.value = snapshotComparisonState.targetDate;
    } else if (laterSnapshots.length) {
      targetSelect.value = laterSnapshots[0].date;
      snapshotComparisonState.targetDate = laterSnapshots[0].date;
    } else {
      targetSelect.value = "";
    }
    targetSelect.onchange = (ev) => {
      snapshotComparisonState.targetDate = ev.target.value || null;
      renderSnapshotComparisonResult();
    };
  }

  if (targetGroup) {
    targetGroup.classList.toggle(
      "hidden",
      snapshotComparisonState.mode !== "snapshot" || !laterSnapshots.length,
    );
  }

  if (baseSelect) {
    baseSelect.onchange = (ev) => {
      snapshotComparisonState.baseDate = ev.target.value;
      updateSnapshotComparisonCard();
      renderSnapshotComparisonResult();
    };
  }

  renderSnapshotComparisonResult();
}

function renderSnapshotComparisonResult(result = $("snapshotComparisonResult"), selection = snapshotComparisonState) {
  if (!result) return;

  if (!snapshots.length) {
    result.innerHTML = "";
    return;
  }

  const baseSnapshot =
    snapshots.find((s) => s.date === selection.baseDate) ||
    snapshots[snapshots.length - 1];

  if (!baseSnapshot) {
    result.innerHTML =
      '<p class="text-sm text-gray-500 dark:text-gray-400">Select a snapshot to begin comparing.</p>';
    return;
  }

  let comparisonAssets: SnapshotBalance[];
  let comparisonLabel;
  let comparisonDateLabel;
  let comparisonSource = selection.mode;

  if (selection.mode === "snapshot") {
    const targetSnapshot = snapshots.find(
      (s) => s.date === selection.targetDate,
    );
    if (targetSnapshot) {
      comparisonAssets = targetSnapshot.assets || [];
      comparisonLabel = targetSnapshot.name;
      comparisonDateLabel = fmtDate(new Date(targetSnapshot.date));
    } else {
      comparisonSource = "current";
    }
  }

  if (!comparisonAssets) {
    comparisonAssets = currentSnapshotAssets();
    comparisonLabel = "Current portfolio";
    comparisonDateLabel = fmtDate(new Date());
    comparisonSource = "current";
  }

  const { baseTotal, comparisonTotal, changes } = compareBalances(baseSnapshot.assets, comparisonAssets);
  const baseDateLabel = fmtDate(new Date(baseSnapshot.date));
  const totalChange = moneyDifference(comparisonTotal, baseTotal);
  const changeClass =
    totalChange > 1
      ? "text-green-600 dark:text-green-400"
      : totalChange < -1
        ? "text-red-600 dark:text-red-400"
        : "text-blue-600 dark:text-blue-400";
  const changeLabel = signedMoney(totalChange);
  const pctChange =
    baseTotal > 0 ? (totalChange / baseTotal) * 100 : null;
  const pctLabel =
    pctChange == null ? "—" : fmtPercent(pctChange, { signed: true });

  const rows = changes
    .map(({ name, baseValue, compareValue, baseShare, compareShare, shareDiff, valueDiff }) => {
      if (Math.abs(baseValue) < 0.01 && Math.abs(compareValue) < 0.01)
        return null;
      const shareDiffClass =
        shareDiff > 0.1
          ? "text-green-600 dark:text-green-400"
          : shareDiff < -0.1
            ? "text-red-600 dark:text-red-400"
            : "text-gray-600 dark:text-gray-300";
      const valueDiffClass =
        valueDiff > 1
          ? "text-green-600 dark:text-green-400"
          : valueDiff < -1
            ? "text-red-600 dark:text-red-400"
            : "text-gray-600 dark:text-gray-300";
      const shareChangeLabel = fmtPercent(shareDiff, { signed: true }).replace("%", " pp");
      const valueChangeLabel = signedMoney(valueDiff);
      return {
        name,
        baseValue,
        compareValue,
        baseValueLabel: fmtCurrency(baseValue),
        compareValueLabel: fmtCurrency(compareValue),
        baseShare,
        compareShare,
        shareDiff,
        shareDiffClass,
        shareChangeLabel,
        valueDiffClass,
        valueChangeLabel,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      const shareDelta = Math.abs(b.shareDiff) - Math.abs(a.shareDiff);
      if (Math.abs(shareDelta) > 0.0001) return shareDelta;
      const valueDelta =
        Math.abs(b.compareValue - b.baseValue) -
        Math.abs(a.compareValue - a.baseValue);
      if (Math.abs(valueDelta) > 0.0001) return valueDelta;
      return a.name.localeCompare(b.name);
    });

  const tableSection = rows.length
    ? `<div class="grid gap-2 md:grid-cols-2">
        <input type="search" class="input-field" aria-label="Search compared assets" placeholder="Search assets">
        <select class="input-field" aria-label="Sort compared assets">
          <option value="allocation">Largest allocation shift</option>
          <option value="name">Name A–Z</option>
          <option value="value">Highest compared value</option>
          <option value="gain">Largest gain first</option>
          <option value="loss">Largest loss first</option>
        </select><small role="status"></small>
      </div><div class="overflow-x-auto">
        <table data-summary-column="6" class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
          <thead class="bg-gray-200 dark:bg-gray-700">
            <tr>
              <th class="table-header">Asset</th>
              <th class="table-header">Base Portfolio %</th>
              <th class="table-header">Compared Portfolio %</th>
              <th class="table-header">Base Value</th>
              <th class="table-header">Compared Value</th>
              <th class="table-header">Allocation change (percentage points)</th>
              <th class="table-header">Value Change</th>
            </tr>
          </thead>
          <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700 text-sm text-gray-700 dark:text-gray-300">
            ${rows
              .map(
                (row) => `
              <tr>
                <td class="px-6 py-3 whitespace-nowrap">${row.name}</td>
                <td class="px-6 py-3 whitespace-nowrap">${fmtPercent(row.baseShare)}</td>
                <td class="px-6 py-3 whitespace-nowrap">${fmtPercent(row.compareShare)}</td>
                <td class="px-6 py-3 whitespace-nowrap">${row.baseValueLabel}</td>
                <td class="px-6 py-3 whitespace-nowrap">${row.compareValueLabel}</td>
                <td class="px-6 py-3 whitespace-nowrap font-semibold ${row.shareDiffClass}">${row.shareChangeLabel}</td>
                <td class="px-6 py-3 whitespace-nowrap font-semibold ${row.valueDiffClass}">${row.valueChangeLabel}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>
      </div>`
    : '<p class="text-sm text-gray-500 dark:text-gray-400">Asset allocation details for this comparison are not available.</p>';

  const scenarioLabels = [
    { key: "low", label: "Low growth" },
    { key: "base", label: "Expected growth" },
    { key: "high", label: "High growth" },
  ];
  const baseGoalDates =
    baseSnapshot.goalAchievementDates &&
    typeof baseSnapshot.goalAchievementDates === "object"
      ? baseSnapshot.goalAchievementDates
      : {};
  const comparedGoalDates =
    comparisonSource === "snapshot"
      ? snapshots.find((s) => s.date === selection.targetDate)
          ?.goalAchievementDates || {}
      : getCurrentGoalAchievementDates();

  const formatGoalDateLabel = (dateIso) => {
    if (!dateIso) {
      const targetYear = getGoalTargetYear();
      return targetYear ? `Not met by ${targetYear}` : "Not met in 30 years";
    }
    const parsed = new Date(dateIso);
    if (Number.isNaN(parsed.getTime())) return "Unavailable";
    return parsed.toLocaleString("default", { month: "short", year: "numeric" });
  };

  const goalDateImpactRows = scenarioLabels
    .map((scenario) => {
      const baseGoalDate = baseGoalDates[scenario.key] || null;
      const comparedGoalDate = comparedGoalDates[scenario.key] || null;
      const impact = describeGoalDateImpact(baseGoalDate, comparedGoalDate);
      return `
        <tr>
          <td class="px-6 py-3 whitespace-nowrap">${scenario.label}</td>
          <td class="px-6 py-3 whitespace-nowrap">${formatGoalDateLabel(baseGoalDate)}</td>
          <td class="px-6 py-3 whitespace-nowrap">${formatGoalDateLabel(comparedGoalDate)}</td>
          <td class="px-6 py-3 whitespace-nowrap font-semibold ${impact.impactClass}">${impact.impactLabel}</td>
        </tr>
      `;
    })
    .join("");

  const goalDateSection = goalValue > 0
    ? `<div class="space-y-2">
        <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Goal date impact</h5>
        <p class="text-xs text-gray-500 dark:text-gray-400">Shows how projected goal achievement timelines changed versus the selected snapshot baseline.</p>
        <div class="overflow-x-auto">
          <table data-summary-column="3" class="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-left">
            <thead class="bg-gray-200 dark:bg-gray-700">
              <tr>
                <th class="table-header">Scenario</th>
                <th class="table-header">Snapshot date</th>
                <th class="table-header">Compared date</th>
                <th class="table-header">Impact</th>
              </tr>
            </thead>
            <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700 text-sm text-gray-700 dark:text-gray-300">
              ${goalDateImpactRows}
            </tbody>
          </table>
        </div>
      </div>`
    : "";

  const comparisonNote =
    comparisonSource === "current"
      ? "Comparing against your latest asset values."
      : "Comparing two saved snapshots.";

  result.innerHTML = `
    <div class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Snapshot</p>
          <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(
            baseTotal,
          )}</p>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${baseSnapshot.name} - ${baseDateLabel}</p>
        </div>
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Compared</p>
          <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(
            comparisonTotal,
          )}</p>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${comparisonLabel} - ${comparisonDateLabel}</p>
        </div>
        <div class="rounded-lg bg-gray-100 p-3 dark:bg-gray-700">
          <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Change</p>
          <p class="text-lg font-semibold ${changeClass}">${changeLabel}</p>
          <p class="text-xs ${changeClass} mt-1">${pctLabel} change</p>
        </div>
      </div>
      ${tableSection}
      ${goalDateSection}
      <p class="text-xs text-gray-500 dark:text-gray-400">${comparisonNote}</p>
    </div>
  `;
  if (!rows.length) return;
  const search = result.querySelector("input[type=search]");
  const sort = result.querySelector("select");
  const body = result.querySelector("tbody");
  const entries = rows.map((row, i) => ({ ...row, node: body.rows[i], rank: i }));
  const refresh = () => {
    const query = search.value.trim().toLowerCase();
    const sorted = [...entries].sort((a, b) => {
      if (sort.value === "name") return a.name.localeCompare(b.name);
      if (sort.value === "value") return b.compareValue - a.compareValue;
      if (sort.value === "allocation") return a.rank - b.rank;
      const delta = (b.compareValue - b.baseValue) - (a.compareValue - a.baseValue);
      return sort.value === "loss" ? -delta : delta;
    });
    let matches = 0;
    for (const row of sorted) {
      const visible = row.name.toLowerCase().includes(query);
      row.node.classList.toggle("comparison-hidden", !visible);
      if (visible) matches++;
      body.append(row.node);
    }
    result.querySelector("[role=status]").textContent = matches ? "" : "No matching assets.";
  };
  search.oninput = sort.onchange = refresh;
}
