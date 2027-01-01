// Compare gross receipts against calendar accruals. Keep the estimate with
// the first payment so later valuations cannot rewrite a recorded month.
function incomeStatement(month: string): IncomeMonth {
  const saved = activeProfile.incomeMonths?.find(entry => entry.month === month);
  if (saved) return saved;
  const period = passivePeriod(0, parseDateInput(month + "-01"));
  const holdings = getPassiveEligibleAssets();
  const transfers = new Map<number, ScenarioEvent[]>();
  addPassiveTransfers(holdings, transfers, period.dates.at(-1));
  const estimates = holdings.filter(asset =>
    (asset.explicitStartDate == null && getStartDate(asset) <= Date.now()) || getStartDate(asset) <= period.dates.at(-1)
  ).map(asset => {
    const { guaranteed, deferred, projected } = passiveIncomeBreakdown([asset], period, transfers, true);
    return {
      name: asset.name, key: asset.assetKey,
      pence: Math.round((guaranteed + deferred + projected) * 100 / period.monthlyDivisor),
    };
  });
  return { month, estimates, payments: [] };
}

function incomeTotals(statement: IncomeMonth) {
  const estimated = statement.estimates.reduce((sum, row) => sum + row.pence, 0);
  const received = statement.payments.reduce((sum, row) => sum + row.pence, 0);
  return { estimated, received, difference: received - estimated };
}

function recordIncomePayment() {
  if (!$("receiptMonth").reportValidity() || !$("receiptForm").reportValidity()) return;
  const month = $("receiptMonth").value;
  const statement = incomeStatement(month);
  const key = $("receiptAccount").value;
  const date = $("receiptDate").value;
  const pence = Math.round($("receiptAmount").valueAsNumber * 100);
  if (!statement.estimates.some(item => item.key === key) || !date.startsWith(month + "-") ||
      date > toDateInputValue(startOfToday()) || !(pence > 0)) return;
  if (!statement.payments.length) (activeProfile.incomeMonths ??= []).push(statement);
  statement.payments.push({ key, date, kind: $("receiptKind").value, pence });
  persist();
  renderIncomeHistory();
  $("receiptAccount").value = key;
  $("receiptEntry").open = false;
}

function renderIncomeHistory() {
  $("receiptsCard").hidden = !getPassiveEligibleAssets().length && !activeProfile.incomeMonths?.length;
  const today = toDateInputValue(startOfToday());
  const picker = $("receiptMonth");
  picker.max = today.slice(0, 7);
  picker.min = "1901-01";
  if (!picker.value || !picker.validity.valid || !validCalendarDate(picker.value + "-01")) picker.value = picker.max;
  const month = picker.value;
  const statement = incomeStatement(month);
  const { estimated, received, difference } = incomeTotals(statement);
  const recorded = statement.payments.length > 0;
  const amount = (n: number) => fmtCurrency(n / 100);
  const variance = estimated > 0 ? " (" + fmtPercent(100 * difference / estimated, { signed: true }) + ")" : "";
  const summary = $("receiptSummary");
  summary.replaceChildren(
    reviewText("p", "Gross estimate · " + amount(estimated)),
    reviewText("strong", recorded ? "Received · " + amount(received) : "No payments recorded", "text-xl block my-1"),
  );
  if (recorded) summary.append(reviewText("p", "Difference · " + (difference > 0 ? "+" : "") +
    amount(difference) + variance));
  $("receiptNote").textContent = "All passive accounts, before tax and fees. Compares full-month earnings with payments received. Payment dates may differ. " +
    (recorded ? "Estimates and accounts saved with the first payment." :
      "Estimated from recorded balances, excluding new deposits and scenario events.");
  const account = $("receiptAccount");
  account.replaceChildren(...statement.estimates.map(row => new Option(row.name, row.key)));
  $("receiptEntry").hidden = !statement.estimates.length;
  $("receiptAmount").value = "";
  const date = $("receiptDate");
  date.min = month + "-01";
  date.max = month === picker.max ? today : toDateInputValue(addMonthsForDeposit(parseDateInput(date.min), 0, 31));
  date.value = date.max;
  const breakdown = $("receiptBreakdown");
  breakdown.replaceChildren();
  if (!statement.estimates.length) breakdown.append(reviewText("p", "No eligible accounts for this month."));
  for (const row of statement.estimates) {
    const payments = statement.payments.filter(item => item.key === row.key);
    const total = payments.reduce((sum, item) => sum + item.pence, 0);
    const section = reviewText("div", "");
    section.append(reviewText("strong", row.name),
      reviewText("p", "Estimated " + amount(row.pence) + " · Received " + (payments.length ? amount(total) : "—"), "text-sm"));
    for (const item of payments) {
      const line = reviewText("p", fmtDate(new Date(parseDateInput(item.date))) + " · " + item.kind + " " + amount(item.pence), "text-sm");
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.className = "underline ml-2 py-2";
      remove.onclick = () => showConfirm("Remove this payment?", () => {
        statement.payments = statement.payments.filter(payment => payment !== item);
        if (!statement.payments.length) {
          activeProfile.incomeMonths = activeProfile.incomeMonths.filter(entry => entry !== statement);
        }
        persist();
        renderIncomeHistory();
      });
      line.append(remove);
      section.append(line);
    }
    breakdown.append(section);
  }

  const history = Array.from({ length: 6 }, (_, i) => {
    const time = addMonthsForDeposit(parseDateInput(date.min), i - 5, 1);
    const key = toDateInputValue(time).slice(0, 7);
    const entry = key === month ? statement : incomeStatement(key);
    return { time, ...incomeTotals(entry) };
  });
  const peak = Math.max(1, ...history.flatMap(row => [Math.abs(row.estimated), row.received]));
  $("receiptChart").replaceChildren(...history.map(row => {
    const label = new Date(row.time).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
    const line = reviewText("div", label + " · " + amount(row.estimated) + " / " +
      (row.received ? amount(row.received) : "—"), "text-sm");
    for (const [value, style] of [[row.estimated, ""], [row.received, "received"]] as const) {
      const bar = reviewText("div", "", "review-bar " + style);
      bar.style.width = Math.max(0, value) * 100 / peak + "%";
      line.append(bar);
    }
    return line;
  }));
}
