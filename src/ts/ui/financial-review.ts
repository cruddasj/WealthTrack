function reviewText(tag: string, text: string, style = "") {
  const node = document.createElement(tag);
  node.className = style;
  node.textContent = text;
  return node;
}

function calendarDays(from: number, to: number) {
  const day = (time: number) => {
    const d = new Date(time);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return (day(to) - day(from)) / 86400000;
}

function upcomingEvents(profile: Pick<Profile, "assets" | "liabilities" | "simEvents" | "scenarioEventsEnabled">,
  today: number, windowDays: number) {
  const rows: { name: string; time: number; days: number; description: string }[] = [];
  function add(name: string, time: number, description: string) {
    const days = calendarDays(today, time);
    if (days >= 0 && days <= windowDays) rows.push({ name, time, days, description });
  }
  for (const asset of profile.assets) {
    const term = asset.guarantee;
    const expiry = term?.until || (!term && Number.isFinite(cashCutoff(asset))
      ? toDateInputValue(cashCutoff(asset)) : null);
    if (expiry) {
      const payout = asset.payoutAtMaturity === expiry;
      let note = term ? fmtPercent(term.rate) + " guarantee ends" : "Deposit term ends";
      if (payout) note += " · Return due";
      const target = maturityTarget(asset, term?.balanceTo, profile.assets);
      if (movesToCash(asset)) note += target ? " · Transfer to " + target.name : " · Move to cash";
      else note += " · Expected rate " + fmtPercent(asset.return || 0);
      if (term?.depositTo === "stop") note += " · Stop deposits";
      const redirect = maturityTarget(asset, term?.depositTo, profile.assets);
      if (redirect) note += " · Deposits to " + redirect.name;
      if (term && asset.includeInPassive !== false && asset.value > 0 && getStartDate(asset) <= Date.now() && term.rate > 0) {
        note += " · " + fmtCurrency(asset.value * term.rate / 1200) + "/month gross at the expiring rate on today's balance";
      }
      add(asset.name, parseDateInput(expiry), note);
    }
    if (asset.payoutAtMaturity && asset.payoutAtMaturity !== expiry && term?.until !== null)
      add(asset.name, parseDateInput(asset.payoutAtMaturity), "Maturity payment due");
  }
  for (const loan of profile.liabilities) {
    if (loan.rateEnd) add(loan.name, parseDateInput(loan.rateEnd), "Fixed borrowing rate ends");
  }
  if (profile.scenarioEventsEnabled) {
    for (const event of profile.simEvents) {
      const amount = event.isPercent ? fmtPercent(event.amount) : fmtCurrency(event.amount);
      add(event.name, event.date, "Scenario only · " + amount);
    }
  }
  return rows.sort((a, b) => a.days - b.days);
}

function renderUpcomingEvents() {
  const list = $("upcomingList");
  if (!list) return;
  const rows = upcomingEvents({ assets, liabilities, simEvents, scenarioEventsEnabled },
    startOfToday(), Number($("eventWindow").value));
  list.replaceChildren(...rows.map(row => {
    const item = reviewText("li", "", "review-box");
    const when = row.days === 0 ? "Today" : row.days === 1 ? "Tomorrow" : "In " + row.days + " days";
    item.append(reviewText("strong", row.name), reviewText("p", fmtDate(new Date(row.time)) + " · " + when),
      reviewText("p", row.description, "text-sm mt-1"));
    return item;
  }));
  if (!rows.length) list.append(reviewText("li", "No upcoming rate changes, maturities or enabled scenario events in this period.", "text-sm"));
}

function prepareBalanceReview() {
  const panel = $("quickBalances");
  const form = $("balanceReview");
  const today = startOfToday();
  const current = assets.filter(asset => getStartDate(asset) <= Date.now());
  panel.hidden = !current.length;
  panel.open = false;
  $("reviewSnapshot").checked = false;
  const rows = current.map(asset => {
    const label = reviewText("label", asset.name, "form-label");
    const date = asset.valuationDate;
    const stale = !date || calendarDays(parseDateInput(date), today) > 30;
    const when = date ? fmtDate(new Date(date + "T00:00:00")) : "Date unknown";
    label.append(reviewText("span", fmtCurrency(asset.value) + " · " + when +
      (stale ? " · Review due" : ""), "block text-sm mt-1 " + (stale ? "font-bold" : "font-normal")));
    const field = document.createElement("input");
    field.type = "number";
    field.step = "0.01";
    field.max = "999999999999.99";
    field.min = "-999999999999.99";
    field.inputMode = "decimal";
    field.placeholder = "New balance (£)";
    field.className = "input-field mt-1";
    label.append(field);
    return { label, field, asset };
  });
  $("balanceRows").replaceChildren(...rows.map(row => row.label));
  const entries = () => rows.filter(row => row.field.value !== "" && row.field.validity.valid);
  const preview = () => {
    const changes = entries();
    const delta = changes.reduce((sum, row) => sum + row.field.valueAsNumber - row.asset.value, 0);
    $("balancePreview").textContent = "Net worth change " + (delta > 0 ? "+" : "") + fmtCurrency(delta) +
      " · New total " + fmtCurrency(calculateNetWorth() + delta);
    form.querySelector("button[type=submit]").disabled = !changes.length || rows.some(row => !row.field.validity.valid);
  };
  form.oninput = preview;
  form.onreset = () => { panel.open = false; queueMicrotask(preview); };
  formHandlers.balanceReview = () => {
    const changes = entries();
    if (!changes.length || !form.reportValidity()) return;
    const snapshot = $("reviewSnapshot").checked;
    for (const { asset, field } of changes) {
      asset.value = field.valueAsNumber;
      asset.valuationDate = toDateInputValue(startOfToday());
      asset.dataSource = "manual";
    }
    refreshFinancialViews("asset");
    if (snapshot) captureSnapshot("Balance review · " + fmtDate(new Date()));
    showAlert(snapshot ? "Balances updated and snapshot saved." : "Balances updated.");
  };
  preview();
}

function refreshFinancialReview(change: FinancialChange) {
  if (!$("quickBalances")) return;
  renderUpcomingEvents();
  if (change === "liability") prepareBalanceReview();
  if (change !== "profile" && change !== "asset") return;
  if (change === "profile") {
    $("receiptMonth").value = "";
    $("receiptEntry").open = false;
  }
  prepareAssetMetadata(assets, "unknown");
  prepareBalanceReview();
  $("assetForm").dispatchEvent(new Event("refresh-destinations"));
  renderIncomeHistory();
}

function setupFinancialReview() {
  if (!$("quickBalances")) return;
  $("eventWindow").onchange = renderUpcomingEvents;
  $("receiptMonth").onchange = renderIncomeHistory;
  $("receiptEntry").addEventListener("toggle", () => {
    if ($("receiptEntry").open) {
      const today = toDateInputValue(startOfToday());
      if ($("receiptMonth").value === today.slice(0, 7)) $("receiptDate").max = today;
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) renderUpcomingEvents();
  });
}
