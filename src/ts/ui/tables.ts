// Rendering
function entryIcon(category: IconCategory, entry: ScheduledItem, index: number) {
  const icon = resolvePortfolioIcon(entry.name, entry.portfolioIcon, category)[1];
  return `<i class="row-icon fa-solid fa-${icon}" aria-hidden="true" style="--slice:${portfolioColour(index)}"></i>`;
}

function renderAssets() {
  const tableBody = $("assetTableBody");
  const tableContainer = tableBody.closest(".overflow-x-auto");
  tableContainer.hidden = assets.length === 0;

  const ranks = allocationRanks();
  const sorted =
    typeof sortAssetsForView === "function"
      ? sortAssetsForView([...assets])
      : [...assets].sort((a, b) => a.name.localeCompare(b.name));

  const taxSummary = computeAssetTaxDetails();
  const taxDetails = taxSummary.projected;

  tableBody.innerHTML = sorted
    .map((asset) => {
      const originalIndex = assets.findIndex((a) => a === asset);
      const currentValue = calculateCurrentValue(asset);
      const hasDeposit =
        asset.originalDeposit > 0 && asset.frequency !== "none";
      const depositText = (() => {
        if (!hasDeposit) return "-";
        if (asset.frequency) {
          const remaining = remainingDeposits(asset);
          const status = Number.isFinite(remaining)
            ? remaining === 0 ? ", complete" : `, ${remaining} of ${normalizeDepositLimit(asset.depositLimit)} left`
            : "";
          return `${fmtCurrency(asset.originalDeposit)} (${asset.frequency}${status})`;
        }
        return fmtCurrency(asset.originalDeposit);
      })();
      const explicitStart = toTimestamp(asset.explicitStartDate);
      let startCell = "-";
      if (explicitStart != null) {
        const startLabel = fmtDate(new Date(explicitStart));
        const isUpcoming = explicitStart > Date.now();
        startCell = isUpcoming
          ? `${startLabel}<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100">Upcoming</span>`
          : startLabel;
      }
      const passiveBadge =
        asset.includeInPassive !== false
          ? '<span class="passive-badge ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100" title="Included in Current Passive Income Estimates">Passive Income</span>'
          : "";
      const detail = taxDetails.get(asset.dateAdded);
      const lowGross = getGrossRate(asset, "low");
      const baseGross = getGrossRate(asset, "base");
      const highGross = getGrossRate(asset, "high");
      const lowNet = detail?.low?.netRate ?? lowGross;
      const baseNet = detail?.base?.netRate ?? baseGross;
      const highNet = detail?.high?.netRate ?? highGross;
      const growthLines =
        '<span class="inline-flex items-center gap-4 whitespace-nowrap">' +
        `<span><span class="text-xs text-gray-500 dark:text-gray-400">Low:</span> ${formatGrossNetRate(lowGross, lowNet)}</span>` +
        `<span><span class="text-xs text-gray-500 dark:text-gray-400">Exp:</span> ${formatGrossNetRate(baseGross, baseNet)}</span>` +
        `<span><span class="text-xs text-gray-500 dark:text-gray-400">High:</span> ${formatGrossNetRate(highGross, highNet)}</span>` +
        "</span>";
      const taxInfo = describeAssetTax(asset);
      return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 select-none" data-long-press-action="edit-asset" data-index="${originalIndex}">
    <td class="px-6 py-3 whitespace-nowrap align-middle">${entryIcon("asset", asset, ranks.get(asset))}<span>${asset.name}${passiveBadge}</span></td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${startCell}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle font-semibold">${fmtCurrency(currentValue)}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${depositText}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${growthLines}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${taxInfo}</td>
    <td class="px-6 py-3 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
      <button data-action="edit-asset" data-index="${originalIndex}" class="btn-icon" title="Edit Asset">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
      </button>
      <button data-action="delete-asset" data-index="${originalIndex}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Asset">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
      </button>
    </td>
  </tr>`;
    })
    .join("");

  updateTotals();
  renderEventAssetOptions();
  renderTaxCalculatorOptions();
  renderStressAssetOptions();
  renderPassiveAssetPickerOptions();
  persist();
  updateWealthChart();
  renderAssetBreakdownChart();
  updatePassiveIncome();
  updateNetCashFlowCard();
  updateSnapshotComparisonCard();
}

function renderIncomes() {
  const tableBody = $("incomeTableBody");
  if (!tableBody) return;
  const tableContainer = tableBody.closest(".overflow-x-auto");
  if (tableContainer) tableContainer.hidden = incomes.length === 0;

  const sorted = [...incomes].sort((a, b) =>
    (a?.name || "").localeCompare(b?.name || "", undefined, {
      sensitivity: "base",
    }),
  );

  tableBody.innerHTML = sorted
    .map((inc) => {
      const idx = incomes.findIndex((i) => i === inc);
      const explicitStart = toTimestamp(inc.explicitStartDate);
      let startCell = "-";
      if (explicitStart != null) {
        const startLabel = fmtDate(new Date(explicitStart));
        const isUpcoming = explicitStart > Date.now();
        startCell = isUpcoming
          ? `${startLabel}<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100">Upcoming</span>`
          : startLabel;
      }
      const hasAmount = inc.amount > 0 && inc.frequency !== "none";
      const amountLabel = hasAmount
        ? `${fmtCurrency(inc.amount)} (${inc.frequency})`
        : fmtCurrency(inc.amount || 0);
      return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 select-none" data-long-press-action="edit-income" data-index="${idx}">
    <td class="px-6 py-3 whitespace-nowrap align-middle">${entryIcon("income", inc, idx)}<span>${inc.name}</span></td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${startCell}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle font-semibold">${amountLabel}</td>
    <td class="px-6 py-3 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
      <button data-action="edit-income" data-index="${idx}" class="btn-icon" title="Edit Income">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
      </button>
      <button data-action="delete-income" data-index="${idx}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Income">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
      </button>
    </td>
  </tr>`;
    })
    .join("");
  persist();
  updateWealthChart();
  updateEmptyStates();
  updateNetCashFlowCard();
}

function renderExpenses() {
  const tableBody = $("expenseTableBody");
  if (!tableBody) return;
  const tableContainer = tableBody.closest(".overflow-x-auto");
  if (tableContainer) tableContainer.hidden = expenses.length === 0;

  const sorted = [...expenses].sort((a, b) =>
    (a?.name || "").localeCompare(b?.name || "", undefined, {
      sensitivity: "base",
    }),
  );

  tableBody.innerHTML = sorted
    .map((exp) => {
      const idx = expenses.findIndex((e) => e === exp);
      const explicitStart = toTimestamp(exp.explicitStartDate);
      let startCell = "-";
      if (explicitStart != null) {
        const startLabel = fmtDate(new Date(explicitStart));
        const isUpcoming = explicitStart > Date.now();
        startCell = isUpcoming
          ? `${startLabel}<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100">Upcoming</span>`
          : startLabel;
      }
      const hasAmount = exp.amount > 0 && exp.frequency !== "none";
      const amountLabel = hasAmount
        ? `${fmtCurrency(exp.amount)} (${exp.frequency})`
        : fmtCurrency(exp.amount || 0);
      return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 select-none" data-long-press-action="edit-expense" data-index="${idx}">
    <td class="px-6 py-3 whitespace-nowrap align-middle">${entryIcon("expense", exp, idx)}<span>${exp.name}</span></td>
    <td class="px-6 py-3 whitespace-nowrap align-middle">${startCell}</td>
    <td class="px-6 py-3 whitespace-nowrap align-middle font-semibold">${amountLabel}</td>
    <td class="px-6 py-3 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
      <button data-action="edit-expense" data-index="${idx}" class="btn-icon" title="Edit Expense">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
      </button>
      <button data-action="delete-expense" data-index="${idx}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Expense">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
      </button>
    </td>
  </tr>`;
    })
    .join("");
  persist();
  updateWealthChart();
  updateEmptyStates();
  updateNetCashFlowCard();
}

function renderEventAssetOptions(sel = $("eventAsset")) {
  if (!sel) return;
  const current = sel.value;
  const opts = [...assets].sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", undefined, {
      sensitivity: "base",
    }),
  );
  sel.innerHTML =
    '<option value="">None</option>' +
    opts
      .map((a) => `<option value="${a.dateAdded}">${a.name}</option>`)
      .join("");
  if (current) sel.value = current;
}

function renderTaxCalculatorOptions() {
  const select = $("taxAssetSelect");
  if (!select) return;
  const current = select.value;
  const opts = [...assets].sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", undefined, {
      sensitivity: "base",
    }),
  );
  const options = ['<option value="">Manual entry</option>'];
  opts.forEach((asset) => {
    options.push(`<option value="${asset.dateAdded}">${asset.name}</option>`);
  });
  select.innerHTML = options.join("");
  if (current) select.value = current;
  if (select.selectedIndex === -1) select.value = "";
  updateTaxCalculatorInputs();
}

function updateTaxCalculatorInputs() {
  const select = $("taxAssetSelect");
  const valueInput = $("taxAssetValue");
  const rateInput = $("taxAssetReturn");
  const treatmentSelect = $("taxAssetTreatment");
  const notice = $("taxCalculatorSourceNotice");
  if (!select || !valueInput || !rateInput || !treatmentSelect) return;
  const assetId = select.value;
  if (assetId) {
    const asset = assets.find((a) => String(a.dateAdded) === assetId);
    if (!asset) {
      select.value = "";
      updateTaxCalculatorInputs();
      return;
    }
    const currentValue = calculateCurrentValue(asset);
    valueInput.value = Number(currentValue.toFixed(2)).toString();
    const grossRate = getGrossRate(asset, "base");
    rateInput.value = Number(grossRate.toFixed(2)).toString();
    treatmentSelect.value = normalizeTaxTreatment(asset.taxTreatment);
    valueInput.readOnly = true;
    rateInput.readOnly = true;
    treatmentSelect.disabled = true;
    if (notice)
      notice.textContent =
        "Using the selected asset's current value and expected return. Allowances are shared across all taxable assets.";
    return;
  }
  valueInput.readOnly = false;
  rateInput.readOnly = false;
  treatmentSelect.disabled = false;
  if (notice)
    notice.textContent =
      "Manual scenario. The allowances above are applied entirely to this asset.";
}

function updateStressAssetsButtonLabel() {
  const btn = $("stressAssetsToggle");
  if (!btn) return;
  const total = assets.length;
  const selected = stressAssetIds.size;
  btn.textContent =
    selected === total ? "All Assets" : `${selected}/${total} Selected`;
}

function renderStressAssetOptions() {
  const menu = $("stressAssetsMenu");
  if (!menu) return;
  const currentIds = new Set(assets.map((a) => a.dateAdded));
  stressAssetIds.forEach((id) => {
    if (!currentIds.has(id)) stressAssetIds.delete(id);
  });
  assets.forEach((a) => stressAssetIds.add(a.dateAdded));
  const opts = [...assets].sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", undefined, {
      sensitivity: "base",
    }),
  );
  menu.innerHTML = opts
    .map(
      (a) =>
        `<label class="flex items-center px-3 py-2"><input type="checkbox" data-id="${a.dateAdded}" class="mr-2" ${stressAssetIds.has(a.dateAdded) ? "checked" : ""}/><span>${a.name}</span></label>`,
    )
    .join("");
  updateStressAssetsButtonLabel();
}

function renderLiabilities() {
  const tableBody = $("liabilityTableBody");
  if (!tableBody) return;
  const tableContainer = tableBody.closest(".overflow-x-auto");
  tableContainer.hidden = liabilities.length === 0;

  tableBody.innerHTML = liabilities
    .map((l, i) => {
      const hasPay = l.originalPayment > 0 && l.frequency !== "none";
      const payText = hasPay
        ? `${fmtCurrency(l.originalPayment)} (${l.frequency})`
        : "-";
      const currentValue = calculateCurrentLiability(l);
      const explicitStart = toTimestamp(l.explicitStartDate);
      let startCell = "-";
      if (explicitStart != null) {
        const startLabel = fmtDate(new Date(explicitStart));
        const isUpcoming = explicitStart > Date.now();
        startCell = isUpcoming
          ? `${startLabel}<span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100">Upcoming</span>`
          : startLabel;
      }
      return `<tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 select-none" data-long-press-action="edit-liability" data-index="${i}">
    <td class="px-6 py-4 whitespace-nowrap">${entryIcon("liability", l, i)}<span>${l.name}</span></td>
    <td class="px-6 py-4 whitespace-nowrap">${startCell}</td>
    <td class="px-6 py-4 whitespace-nowrap font-semibold">${fmtCurrency(currentValue)}</td>
    <td class="px-6 py-4 whitespace-nowrap">${payText}</td>
    <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
      <button data-action="edit-liability" data-index="${i}" class="btn-icon" title="Edit Liability">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
      </button>
      <button data-action="delete-liability" data-index="${i}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Liability">
        <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
      </button>
    </td>
  </tr>`;
    })
    .join("");
  updateTotals();
  persist();
  updateWealthChart();
}

function updateTotals() {
  const totalAssets = assets.reduce(
    (sum, a) => sum + calculateCurrentValue(a),
    0,
  );
  const totalLiabs = liabilities.reduce(
    (sum, l) => sum + calculateCurrentLiability(l),
    0,
  );
  const current = fmtCurrency(totalAssets - totalLiabs);
  const elWealthOld = $("totalWealth");
  if (elWealthOld) elWealthOld.textContent = current;
}

function updateScenarioEventsUI() {
  const toggle = $("scenarioEventsToggle");
  if (toggle) toggle.checked = !!scenarioEventsEnabled;
  const status = $("scenarioEventsStatus");
  if (status) {
    const baseClass = "text-xs font-medium mt-1 ";
    if (scenarioEventsEnabled) {
      status.className = baseClass + "text-green-600 dark:text-green-400";
      status.textContent = "Scenario Modelling events are enabled.";
    } else {
      status.className = baseClass + "text-amber-600 dark:text-amber-400";
      status.textContent = "Scenario Modelling events are paused.";
    }
  }
}

function applyScenarioEventsEnabled(
  enabled,
  { persistChoice = true, refresh = true } = {},
) {
  const normalized = !!enabled;
  scenarioEventsEnabled = normalized;
  if (activeProfile) activeProfile.scenarioEventsEnabled = normalized;
  updateScenarioEventsUI();
  if (persistChoice) persist();
  if (refresh) {
    lastForecastScenarios = null;
    updateWealthChart();
    if (!(assets.length || liabilities.length)) {
      updateFuturePortfolioCard();
    }
    updatePassiveIncome();
  }
}

function renderEvents() {
  const body = $("eventTableBody");
  const container = body.closest(".overflow-x-auto");
  container.hidden = simEvents.length === 0;
  body.innerHTML = simEvents
    .map((ev, i) => {
      const assetName =
        assets.find((a) => a.dateAdded === ev.assetId)?.name || "-";
      const amt = ev.isPercent ? `${ev.amount}%` : fmtCurrency(ev.amount);
      return `
    <tr class="text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
      <td class="px-6 py-4 whitespace-nowrap">${ev.name}</td>
      <td class="px-6 py-4 whitespace-nowrap">${fmtDate(new Date(ev.date))}</td>
      <td class="px-6 py-4 whitespace-nowrap">${ev.assetId ? assetName : "-"}</td>
      <td class="px-6 py-4 whitespace-nowrap font-semibold">${amt}</td>
      <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium flex items-center gap-2">
        <button data-action="edit-event" data-index="${i}" class="btn-icon" title="Edit Event">
          <svg class="h-5 w-5" fill="currentColor"><use href="#i-edit"/></svg>
        </button>
        <button data-action="delete-event" data-index="${i}" class="btn-icon text-red-600 hover:text-red-900 dark:text-red-500 dark:hover:text-red-400" title="Delete Event">
          <svg class="h-5 w-5" fill="currentColor"><use href="#i-bin"/></svg>
        </button>
      </td>
    </tr>`;
    })
    .join("");
  updateScenarioEventsUI();
  persist();
  updateWealthChart();
  updatePassiveIncome();
}
