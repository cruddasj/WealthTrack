// Modal helpers (single shell)
const modalEl = $("modal"),
  modalBody = $("modal-body");
const closeModal = () => modalEl.classList.add("modal-hidden");
const openModalNode = (node) => {
  modalBody.replaceChildren(node);
  modalEl.classList.remove("modal-hidden");
};

function showAlert(message, onClose = null) {
  const tpl = document.importNode($("tpl-alert").content, true);
  const messageContainer = tpl.querySelector("[data-text]");
  const isNode =
    message !== null && typeof message === "object" && message.nodeType;
  if (isNode) {
    messageContainer.innerHTML = "";
    messageContainer.appendChild(message);
    messageContainer.classList.add("text-left", "space-y-4");
  } else {
    messageContainer.textContent =
      typeof message === "string" || typeof message === "number"
        ? String(message)
        : "";
    messageContainer.classList.remove("text-left", "space-y-4");
  }
  tpl.querySelector("[data-ok]").onclick = () => {
    closeModal();
    if (onClose) onClose();
  };
  openModalNode(tpl);
}

function showConfirm(message, onConfirm) {
  const tpl = document.importNode($("tpl-confirm").content, true);
  tpl.querySelector("[data-text]").textContent = message;
  tpl.querySelector("[data-confirm]").onclick = () => {
    onConfirm();
    closeModal();
  };
  tpl.querySelector("[data-cancel]").onclick = closeModal;
  openModalNode(tpl);
}

function showPrompt(message, defaultValue, onConfirm) {
  const tpl = document.importNode($("tpl-prompt").content, true);
  tpl.querySelector("[data-text]").textContent = message;
  const input = tpl.querySelector("[data-input]");
  input.value = defaultValue || "";
  tpl.querySelector("[data-ok]").onclick = () => {
    onConfirm(input.value.trim());
    closeModal();
  };
  tpl.querySelector("[data-cancel]").onclick = closeModal;
  openModalNode(tpl);
  input.focus();
}

function showSnapshotDetails(snapshot) {
  const tpl = document.importNode($("tpl-snapshot-details").content, true);
  tpl.querySelector("[data-date]").textContent =
    `Snapshot taken on: ${new Date(snapshot.date).toLocaleString()}`;
  const list = tpl.querySelector("[data-list]");
  list.innerHTML = `<table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
  <thead class="bg-gray-200 dark:bg-gray-700">
    <tr><th class="table-header">Asset Name</th><th class="table-header">Value</th></tr>
  </thead>
  <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
    ${[...snapshot.assets]
      .sort((a, b) => (a?.name || "").localeCompare(b?.name || ""))
      .map(
        (a) => `<tr class="text-sm text-gray-700 dark:text-gray-300">
      <td class="px-6 py-4 whitespace-nowrap">${a.name}</td>
      <td class="px-6 py-4 whitespace-nowrap">${fmtCurrency(a.value)}</td>
    </tr>`,
      )
      .join("")}
  </tbody>
</table>`;
  tpl.querySelector("[data-close]").onclick = closeModal;
  openModalNode(tpl);
}

function showEditAsset(index) {
  const asset = assets[index];
  if (!asset) return;
  const tpl = document.importNode($("tpl-edit-asset").content, true);
  tpl.querySelector("#editAssetIndex").value = index;
  tpl.querySelector("#editAssetName").value = asset.name;
  setupIconPicker("asset", tpl.querySelector("#editAssetIcon"), tpl.querySelector("#editAssetName"), asset.portfolioIcon);
  tpl.querySelector("#editAssetValue").value = asset.value;
  tpl.querySelector("#editDepositAmount").value = asset.originalDeposit;
  tpl.querySelector("#editDepositFrequency").value = asset.frequency;
  tpl.querySelector("#editDepositLimit").value = asset.depositLimit ?? "";
  tpl.querySelector("#editCashAtMaturity").checked = asset.cashAtMaturity !== false;
  const editAssetStart = tpl.querySelector("#editAssetStartDate");
  if (editAssetStart)
    editAssetStart.value = toDateInputValue(asset.explicitStartDate);
  tpl.querySelector("#editAssetReturn").value = asset.return;
  tpl.querySelector("#editLowGrowth").value = asset.lowGrowth;
  tpl.querySelector("#editHighGrowth").value = asset.highGrowth;
  setupGrowthRates(tpl.querySelector("#editAssetFormModal"));
  const editAssetFee = tpl.querySelector("#editAssetAnnualFeeRate");
  if (editAssetFee) editAssetFee.value = getAnnualAssetFeeRate(asset);
  const editAssetFeeCap = tpl.querySelector("#editAssetAnnualFeeCap");
  if (editAssetFeeCap) editAssetFeeCap.value = getAnnualAssetFeeCap(asset);
  const editTaxSelect = tpl.querySelector("#editAssetTaxTreatment");
  if (editTaxSelect)
    editTaxSelect.value = normalizeTaxTreatment(asset.taxTreatment);
  const inc = asset.includeInPassive !== false;
  const incEl = tpl.querySelector("#editIncludePassive");
  if (incEl) incEl.checked = inc;
  const excludeCbx = tpl.querySelector("#editExcludeNetCashflow");
  if (excludeCbx) excludeCbx.checked = !!asset.excludeNetCashflow;

  tpl.querySelector("[data-close]").onclick = closeModal;
  tpl.querySelector("#editAssetFormModal").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const i = +f.querySelector("#editAssetIndex").value;
    const a = assets[i];
    if (!a) return;
    a.name = f.querySelector("#editAssetName").value;
    a.portfolioIcon = f.querySelector("[name=portfolioIcon]:checked").value;
    const balance = parseFloat(f.querySelector("#editAssetValue").value);
    if (balance !== Number(a.value)) {
      a.valuationDate = formatDateForInput(new Date());
      a.dataSource = "manual";
    }
    a.value = balance;
    a.originalDeposit =
      parseFloat(f.querySelector("#editDepositAmount").value) || 0;
    a.frequency = f.querySelector("#editDepositFrequency").value;
    a.depositLimit = normalizeDepositLimit(f.querySelector("#editDepositLimit").value);
    a.cashAtMaturity = f.querySelector("#editCashAtMaturity").checked;
    const explicitInput = f.querySelector("#editAssetStartDate")?.value;
    a.explicitStartDate = toTimestamp(explicitInput);
    a.startDate = a.explicitStartDate ?? getStartDate(a);
    const ret = parseFloat(f.querySelector("#editAssetReturn").value) || 0;
    a.return = ret;
    a.lowGrowth = scenarioReturn(f.querySelector("#editLowGrowth").value, ret);
    a.highGrowth = scenarioReturn(f.querySelector("#editHighGrowth").value, ret);
    a.annualFeeRate = toNonNegativeNumber(
      f.querySelector("#editAssetAnnualFeeRate")?.value,
      0,
    );
    a.annualFeeCap = toNonNegativeNumber(
      f.querySelector("#editAssetAnnualFeeCap")?.value,
      0,
    );
    a.monthlyDeposit = monthlyFrom(a.frequency, a.originalDeposit);
    const incCbx = f.querySelector("#editIncludePassive");
    a.includeInPassive = incCbx ? !!incCbx.checked : true;
    const excludeCbx = f.querySelector("#editExcludeNetCashflow");
    a.excludeNetCashflow = excludeCbx ? !!excludeCbx.checked : false;
    const taxSelect = f.querySelector("#editAssetTaxTreatment");
    if (taxSelect) a.taxTreatment = normalizeTaxTreatment(taxSelect.value);
    invalidateTaxCache();
    closeModal();
    renderAssets();
    renderEvents();
  };
  openModalNode(tpl);
}

function showEditIncome(index) {
  const income = incomes[index];
  if (!income) return;
  const tpl = document.importNode($("tpl-edit-income").content, true);
  tpl.querySelector("#editIncomeIndex").value = index;
  tpl.querySelector("#editIncomeName").value = income.name;
  setupIconPicker("income", tpl.querySelector("#editIncomeIcon"), tpl.querySelector("#editIncomeName"), income.portfolioIcon);
  tpl.querySelector("#editIncomeAmount").value = income.amount;
  const freqSel = tpl.querySelector("#editIncomeFrequency");
  if (freqSel) freqSel.value = income.frequency || "monthly";
  const editIncomeStart = tpl.querySelector("#editIncomeStartDate");
  if (editIncomeStart)
    editIncomeStart.value = toDateInputValue(income.explicitStartDate);
  tpl.querySelector("[data-close]").onclick = closeModal;
  tpl.querySelector("#editIncomeFormModal").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const i = +f.querySelector("#editIncomeIndex").value;
    const inc = incomes[i];
    if (!inc) return;
    inc.name = f.querySelector("#editIncomeName").value;
    inc.portfolioIcon = f.querySelector("[name=portfolioIcon]:checked").value;
    inc.amount = parseFloat(f.querySelector("#editIncomeAmount").value) || 0;
    inc.frequency = f.querySelector("#editIncomeFrequency").value;
    const explicitInput = f.querySelector("#editIncomeStartDate")?.value;
    inc.explicitStartDate = toTimestamp(explicitInput);
    inc.startDate = inc.explicitStartDate ?? getStartDate(inc);
    inc.monthlyAmount = monthlyFrom(inc.frequency, inc.amount);
    closeModal();
    renderIncomes();
    updateWealthChart();
    updateEmptyStates();
  };
  openModalNode(tpl);
}

function showEditExpense(index) {
  const expense = expenses[index];
  if (!expense) return;
  const tpl = document.importNode($("tpl-edit-expense").content, true);
  tpl.querySelector("#editExpenseIndex").value = index;
  tpl.querySelector("#editExpenseName").value = expense.name;
  setupIconPicker("expense", tpl.querySelector("#editExpenseIcon"), tpl.querySelector("#editExpenseName"), expense.portfolioIcon);
  tpl.querySelector("#editExpenseAmount").value = expense.amount;
  const freqSel = tpl.querySelector("#editExpenseFrequency");
  if (freqSel) freqSel.value = expense.frequency || "monthly";
  const editExpenseStart = tpl.querySelector("#editExpenseStartDate");
  if (editExpenseStart)
    editExpenseStart.value = toDateInputValue(expense.explicitStartDate);
  tpl.querySelector("[data-close]").onclick = closeModal;
  tpl.querySelector("#editExpenseFormModal").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const i = +f.querySelector("#editExpenseIndex").value;
    const exp = expenses[i];
    if (!exp) return;
    exp.name = f.querySelector("#editExpenseName").value;
    exp.portfolioIcon = f.querySelector("[name=portfolioIcon]:checked").value;
    exp.amount = parseFloat(f.querySelector("#editExpenseAmount").value) || 0;
    exp.frequency = f.querySelector("#editExpenseFrequency").value;
    const explicitInput = f.querySelector("#editExpenseStartDate")?.value;
    exp.explicitStartDate = toTimestamp(explicitInput);
    exp.startDate = exp.explicitStartDate ?? getStartDate(exp);
    exp.monthlyAmount = monthlyFrom(exp.frequency, exp.amount);
    closeModal();
    renderExpenses();
    updateWealthChart();
    updateEmptyStates();
  };
  openModalNode(tpl);
}

function showEditLiability(index) {
  const liab = liabilities[index];
  if (!liab) return;
  const tpl = document.importNode($("tpl-edit-liability").content, true);
  tpl.querySelector("#editLiabilityIndex").value = index;
  tpl.querySelector("#editLiabilityName").value = liab.name;
  setupIconPicker("liability", tpl.querySelector("#editLiabilityIcon"), tpl.querySelector("#editLiabilityName"), liab.portfolioIcon);
  tpl.querySelector("#editLiabilityValue").value = liab.value;
  tpl.querySelector("#editLiabilityInterest").value = liab.interest || 0;
  tpl.querySelector("#editLiabilityPaymentAmount").value = liab.originalPayment;
  tpl.querySelector("#editLiabilityPaymentFrequency").value = liab.frequency;
  const editLiabilityStart = tpl.querySelector("#editLiabilityStartDate");
  if (editLiabilityStart)
    editLiabilityStart.value = toDateInputValue(liab.explicitStartDate);
  tpl.querySelector("[data-close]").onclick = closeModal;
  tpl.querySelector("#editLiabilityFormModal").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const i = +f.querySelector("#editLiabilityIndex").value;
    const l = liabilities[i];
    if (!l) return;
    l.name = f.querySelector("#editLiabilityName").value;
    l.portfolioIcon = f.querySelector("[name=portfolioIcon]:checked").value;
    l.value = parseFloat(f.querySelector("#editLiabilityValue").value) || 0;
    l.interest =
      parseFloat(f.querySelector("#editLiabilityInterest").value) || 0;
    l.originalPayment =
      parseFloat(f.querySelector("#editLiabilityPaymentAmount").value) || 0;
    l.frequency = f.querySelector("#editLiabilityPaymentFrequency").value;
    l.monthlyPayment = monthlyFrom(l.frequency, l.originalPayment);
    const explicitInput = f.querySelector("#editLiabilityStartDate")?.value;
    l.explicitStartDate = toTimestamp(explicitInput);
    l.startDate = l.explicitStartDate ?? getStartDate(l);
    closeModal();
    renderLiabilities();
  };
  openModalNode(tpl);
}

function showEditEvent(index) {
  const ev = simEvents[index];
  if (!ev) return;
  const tpl = document.importNode($("tpl-edit-event").content, true);
  tpl.querySelector("#editEventIndex").value = index;
  tpl.querySelector("#editEventName").value = ev.name;
  tpl.querySelector("#editEventDirection").value =
    ev.amount < 0 ? "loss" : "gain";
  tpl.querySelector("#editEventAmount").value = Math.abs(ev.amount);
  tpl.querySelector("#editEventType").value = ev.isPercent
    ? "percent"
    : "absolute";
  tpl.querySelector("#editEventDate").value = toDateInputValue(ev.date);
  const sel = tpl.querySelector("#editEventAsset");
  renderEventAssetOptions(sel);
  sel.value = ev.assetId || "";
  tpl.querySelector("[data-close]").onclick = closeModal;
  tpl.querySelector("#editEventForm").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const i = +f.querySelector("#editEventIndex").value;
    const evt = simEvents[i];
    if (!evt) return;
    evt.name = f.querySelector("#editEventName").value;
    const dir =
      f.querySelector("#editEventDirection").value === "loss" ? "loss" : "gain";
    const editAmountRaw = parseFloat(f.querySelector("#editEventAmount").value);
    const editAmount = Number.isFinite(editAmountRaw)
      ? Math.abs(editAmountRaw)
      : NaN;
    evt.amount = dir === "loss" ? -editAmount : editAmount;
    evt.isPercent = f.querySelector("#editEventType").value === "percent";
    evt.date = toTimestamp(f.querySelector("#editEventDate").value);
    const assetVal = f.querySelector("#editEventAsset").value;
    if (assetVal) {
      evt.assetId = Number(assetVal);
    } else {
      delete evt.assetId;
    }
    if (!evt.name || !Number.isFinite(evt.amount) || !evt.date) {
      return;
    }
    simEvents.sort((a, b) => a.date - b.date);
    closeModal();
    renderEvents();
    updateEmptyStates();
  };
  openModalNode(tpl);
}

function showFinancialRowEditor(action, index) {
  const normalizedIndex = Number(index);
  if (!Number.isFinite(normalizedIndex)) return;
  switch (action) {
    case "edit-asset":
      showEditAsset(normalizedIndex);
      break;
    case "edit-income":
      showEditIncome(normalizedIndex);
      break;
    case "edit-expense":
      showEditExpense(normalizedIndex);
      break;
    case "edit-liability":
      showEditLiability(normalizedIndex);
      break;
    default:
      break;
  }
}

// Table header generator + sorting (condensed columns)
const ASSET_COLS = [
  "Asset Name",
  "Start Date",
  "Value",
  "Deposit",
  "Growth Rates",
  "Tax Treatment",
];
const ASSET_KEYS = ["name", "start", "value", "deposit", "return", "tax"];
let assetSort = { key: "name", dir: "asc" };

function buildAssetHeader() {
  const headHtml = ASSET_COLS.map((h, idx) => {
    const key = ASSET_KEYS[idx];
    const isActive = assetSort.key === key;
    const arrow = isActive ? (assetSort.dir === "asc" ? "▲" : "▼") : "";
    const inner = `<div class="flex items-center gap-1 whitespace-nowrap"><span>${h}</span><span class="sort-arrow">${arrow}</span></div>`;
    return `<th scope="col" class="table-header cursor-pointer select-none align-middle" data-sort="${key}">${inner}</th>`;
  }).join("");
  $("assetTableHeader").innerHTML =
    `<tr>${headHtml}<th class="relative px-6 py-3"><span class="sr-only">Actions</span></th></tr>`;
}

function sortAssetsForView(list) {
  const dir = assetSort.dir === "desc" ? -1 : 1;
  const cmp = (a, b) => {
    switch (assetSort.key) {
      case "name":
        return (
          (a.name || "").localeCompare(b.name || "", undefined, {
            sensitivity: "base",
          }) * dir
        );
      case "start": {
        const aStart = getStartDate(a);
        const bStart = getStartDate(b);
        return (aStart - bStart) * dir;
      }
      case "value":
        return ((a.value || 0) - (b.value || 0)) * dir;
      case "deposit":
        return ((a.originalDeposit || 0) - (b.originalDeposit || 0)) * dir;
      case "return": {
        const al = a.lowGrowth ?? a.return ?? 0;
        const bl = b.lowGrowth ?? b.return ?? 0;
        if (al !== bl) return (al - bl) * dir; // primary: low growth

        const ae = a.return ?? 0;
        const be = b.return ?? 0;
        if (ae !== be) return (ae - be) * dir; // secondary: expected

        const ah = a.highGrowth ?? a.return ?? 0;
        const bh = b.highGrowth ?? b.return ?? 0;
        return (ah - bh) * dir; // tertiary: high growth
      }
      case "tax": {
        const at = normalizeTaxTreatment(a.taxTreatment);
        const bt = normalizeTaxTreatment(b.taxTreatment);
        if (at !== bt)
          return at.localeCompare(bt, undefined, { sensitivity: "base" }) * dir;
        const ar = getGrossRate(a, "base");
        const br = getGrossRate(b, "base");
        return (ar - br) * dir;
      }
      case "current":
        return (calculateCurrentValue(a) - calculateCurrentValue(b)) * dir; // fallback
      default:
        return 0;
    }
  };
  return list.sort(cmp);
}

const STRESS_COLS = ["Asset", "Date", "Change"];
const STRESS_KEYS = ["name", "date", "amount"];
let stressSort = { key: "date", dir: "asc" };
let stressSampleEvents = [];

function buildStressHeader() {
  if (!$("stressEventsTableHeader")) return;
  const headHtml = STRESS_COLS.map((h, idx) => {
    const key = STRESS_KEYS[idx];
    const isActive = stressSort.key === key;
    const arrow = isActive ? (stressSort.dir === "asc" ? "▲" : "▼") : "";
    const inner = `<div class="flex items-center gap-1 whitespace-nowrap"><span>${h}</span><span class="sort-arrow">${arrow}</span></div>`;
    return `<th class="table-header cursor-pointer select-none" data-sort="${key}">${inner}</th>`;
  }).join("");
  $("stressEventsTableHeader").innerHTML = `<tr>${headHtml}</tr>`;
}

function sortStressEventsForView(list) {
  const dir = stressSort.dir === "desc" ? -1 : 1;
  const cmp = (a, b) => {
    switch (stressSort.key) {
      case "name":
        return (
          (a.name || "").localeCompare(b.name || "", undefined, {
            sensitivity: "base",
          }) * dir
        );
      case "date":
        return ((a.date || 0) - (b.date || 0)) * dir;
      case "amount":
        return ((a.amount || 0) - (b.amount || 0)) * dir;
      default:
        return 0;
    }
  };
  return list.sort(cmp);
}

function renderStressEvents() {
  const body = $("stressEventsTableBody");
  if (!body) return;
  const sorted = sortStressEventsForView([...stressSampleEvents]);
  const rows =
    sorted
      .map(
        (ev) => `
      <tr>
        <td class="px-6 py-4 whitespace-nowrap">${ev.name}</td>
        <td class="px-6 py-4 whitespace-nowrap">${fmtDate(new Date(ev.date))}</td>
        <td class="px-6 py-4 whitespace-nowrap">${ev.amount.toFixed(1)}%</td>
      </tr>`,
      )
      .join("") ||
    `<tr><td colspan="3" class="px-6 py-4 text-sm text-gray-500 dark:text-gray-300">No random events</td></tr>`;
  body.innerHTML = rows;
}
