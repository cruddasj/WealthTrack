function setupGrowthRates(form: HTMLFormElement, asset?: Asset) {
  const single = form.querySelector<HTMLInputElement>("[data-single-rate]");
  const low = form.querySelector<HTMLInputElement>("#lowGrowth, #editLowGrowth");
  const expected = form.querySelector<HTMLInputElement>("#assetReturn, #editAssetReturn");
  const high = form.querySelector<HTMLInputElement>("#highGrowth, #editHighGrowth");

  const controls = document.importNode($("tpl-guarantee").content, true);
  const toggle = controls.querySelector("[data-guaranteed]");
  const deferred = controls.querySelector("[data-deferred]");
  const payoutField = controls.querySelector("[data-payout-field]");
  const payout = controls.querySelector("[data-payout-date]");
  const term = controls.querySelector("[data-term]");
  // Reuse the expected-rate input, keeping the post-term assumptions independent.
  const rate = expected.cloneNode(false) as HTMLInputElement;
  rate.value = "";
  rate.min = "0";
  rate.classList.add("mt-1");
  controls.querySelector("[data-rate-slot]").replaceWith(rate);
  const cash = form.querySelector<HTMLInputElement>("#cashAtMaturity, #editCashAtMaturity");
  const cashLabel = form.querySelector<HTMLLabelElement>('label[for="' + cash.id + '"]');
  const expiry = controls.querySelector("[data-expiry]");
  const choice = controls.querySelector("[data-choice]");
  expiry.id = asset ? "editExpiry" : "expiry";
  expiry.checked = !!asset?.guarantee && movesToCash(asset);
  const instructions = controls.querySelector("[data-instructions]");
  const balanceTo = controls.querySelector("[data-balance-to]");
  const depositTo = controls.querySelector("[data-deposit-to]");
  const guidance = controls.querySelector("[data-instruction-note]");
  // A restored tab may still have the pre-maturity template.
  function destinations() {
    if (!instructions) return;
    balanceTo.id = asset ? "editBalanceTo" : "balanceTo";
    depositTo.id = asset ? "editDepositTo" : "depositTo";
    for (const select of [balanceTo, depositTo]) {
      const selected = select.value || (select === balanceTo ? asset?.guarantee?.balanceTo : asset?.guarantee?.depositTo);
      for (const option of select.querySelectorAll("[data-target]")) option.remove();
      for (const other of assets) {
        if (other === asset || !other.assetKey || other.guarantee?.until ||
            cashCutoff(other) !== Infinity || getStartDate(other) > Date.now()) continue;
        const option = new Option(other.name, other.assetKey);
        option.dataset.target = "";
        select.add(option);
      }
      select.value = selected || "";
      if (select.selectedIndex < 0) select.selectedIndex = 0;
    }
  }
  destinations();
  const scheduled = controls.querySelector("[data-scheduled]");
  scheduled.id = asset ? "editScheduledExpiry" : "scheduledExpiry";
  const endPanel = controls.querySelector("[data-end-panel]");
  const calculated = controls.querySelector("[data-calculated]");
  const endSummary = controls.querySelector("[data-end-summary]");
  const changeDate = controls.querySelector("[data-change]");
  const restore = controls.querySelector("[data-restore]");
  const changePayout = controls.querySelector("[data-change-payout]");
  const amount = form.querySelector<HTMLInputElement>("#depositAmount, #editDepositAmount");
  const frequency = form.querySelector<HTMLSelectElement>("#depositFrequency, #editDepositFrequency");
  const limit = form.querySelector<HTMLInputElement>("#depositLimit, #editDepositLimit");
  const until = controls.querySelector("[data-fixed-end]");
  const after = controls.querySelector("[data-after-term]");
  const summary = controls.querySelector("[data-after-rates]");
  const start = form.querySelector<HTMLInputElement>("#assetStartDate, #editAssetStartDate");
  const postTerm = controls.querySelector("[data-post-term]");
  const growth = controls.querySelector("[data-growth-term]");
  const projections = controls.querySelector("[data-projections]");
  const rateRows = [single, low, expected, high].map(field => field.parentElement);
  single.parentElement.before(growth);
  const startAnchor = document.createComment("Original start date position");
  start.parentElement.before(startAnchor);
  form.querySelector("#depositLimitHelp, #editDepositLimitHelp").after(controls);
  const prefix = asset ? "editGuarantee" : "guarantee";
  deferred.id = asset ? "editDeferredReturn" : "deferredReturn";
  payout.id = asset ? "editPayoutAtMaturity" : "payoutAtMaturity";
  deferred.checked = !!asset?.payoutAtMaturity;
  payout.value = asset?.payoutAtMaturity ?? "";
  toggle.id = prefix + "Enabled";
  rate.id = prefix + "Rate";
  until.id = prefix + "Until";
  if (asset?.guarantee) {
    toggle.checked = true;
    rate.value = String(asset.guarantee.rate);
    until.value = asset.guarantee.until ?? "";
  }

  function feedback(field: HTMLInputElement) {
    const hint = document.createElement("p");
    hint.id = field.id + "Error";
    hint.className = "text-sm loss mt-1";
    hint.setAttribute("aria-live", "polite");
    field.after(hint);
    field.setAttribute("aria-describedby", hint.id);
    return (message: string) => {
      field.setCustomValidity(message);
      field.setAttribute("aria-invalid", String(!!message));
      hint.hidden = !message;
      hint.textContent = message;
    };
  }
  const lowError = feedback(low);
  const highError = feedback(high);
  let expanded = false;
  // Preserve a deliberately cleared date on a finite schedule. An ordinary
  // account can still acquire an automatic term when deposits are added.
  const scheduleEnd = (date: string) => amount.valueAsNumber > 0
    ? scheduledGuaranteeEnd(date, frequency.value, limit.value) : "";
  let manual = !!asset?.guarantee && !asset.guarantee.scheduled &&
    !!(asset.guarantee.until || scheduleEnd(toDateInputValue(getStartDate(asset))));
  let cashChosen = !!asset?.guarantee;
  let customPayout = !!payout.value && payout.value !== until.value;
  const update = () => {
    const fixed = toggle.checked;
    term.hidden = endPanel.hidden = !fixed;
    rate.disabled = until.disabled = !fixed;
    until.min = start.value || toDateInputValue(getStartDate(asset));
    const end = scheduleEnd(until.min);
    if (!manual) until.value = end;
    scheduled.checked = fixed && !!end && !manual;
    calculated.hidden = !scheduled.checked;
    until.parentElement.hidden = scheduled.checked;
    restore.hidden = !end || !manual;
    if (end) {
      const label = new Date(end + "T00:00:00").toLocaleDateString("en-GB", { dateStyle: "long" });
      endSummary.textContent = label;
      restore.textContent = "Use calculated date (" + label + ")";
    }
    const openEnded = fixed && !until.value;
    deferred.parentElement.hidden = openEnded;
    choice.hidden = !fixed || openEnded;
    payout.min = until.min;
    const linked = fixed && !customPayout;
    payoutField.hidden = openEnded || !deferred.checked;
    payout.disabled = payoutField.hidden || linked;
    if (linked && !openEnded && deferred.checked) payout.value = until.value;
    changePayout.hidden = !linked;
    payout.parentElement.hidden = linked;

    cashLabel.hidden = cash.parentElement.hidden = fixed;
    if (!cashChosen) expiry.checked = !!end && cash.checked;
    if (instructions) {
      instructions.hidden = choice.hidden;
      balanceTo.parentElement.hidden = !expiry.checked;
      depositTo.parentElement.hidden = !(amount.valueAsNumber > 0 && DEPOSIT_MONTH_STEPS[frequency.value]);
      instructions.hidden ||= balanceTo.parentElement.hidden && depositTo.parentElement.hidden;
      guidance.textContent = "Forecast only. You can transfer to an ongoing account without a fixed end date." +
        (depositTo.value && depositTo.value !== "stop" && !depositTo.parentElement.hidden
          ? " Redirected deposits continue at the same amount and frequency beyond the original limit." : "");
    }
    const skipProjections = openEnded || (fixed && expiry.checked);
    postTerm.hidden = !fixed || skipProjections;
    // Move the same fields so switching modes preserves the user's assumptions.
    if (fixed && !projections.contains(single)) {
      projections.append(...rateRows);
      amount.parentElement.before(start.parentElement);
    } else if (!fixed && projections.contains(single)) {
      growth.after(...rateRows);
      startAnchor.after(start.parentElement);
    }
    const hideRates = fixed && (!expanded || skipProjections);
    projections.hidden = hideRates;
    expected.disabled = skipProjections;
    after.setAttribute("aria-expanded", String(expanded));
    single.parentElement.hidden = expected.parentElement.hidden = hideRates;
    for (const field of [low, high]) {
      field.parentElement.hidden = hideRates || single.checked;
      field.disabled = single.checked || skipProjections;
      if (single.checked) field.value = expected.value;
    }
    summary.textContent = "Low / expected / high: " +
      [low, expected, high].map(field => (field.value || "0") + "%").join(" / ") + " per year";
    // Blank fields are handled by required. Equal and negative rates are valid.
    lowError(low.valueAsNumber > expected.valueAsNumber
      ? "Low growth must be equal to or below the expected return." : "");
    highError(high.valueAsNumber < expected.valueAsNumber
      ? "High growth must be equal to or above the expected return." : "");
  };
  changeDate.onclick = () => {
    manual = true;
    update();
    until.focus();
  };
  restore.onclick = () => {
    manual = false;
    update();
    form.dispatchEvent(new Event("input", { bubbles: true }));
    changeDate.focus();
  };
  until.addEventListener("input", () => {
    manual = !!until.value || !!scheduleEnd(until.min);
    update();
  });
  changePayout.onclick = () => {
    customPayout = true;
    update();
    payout.focus();
  };
  payout.addEventListener("input", () => { customPayout = true; });
  expiry.addEventListener("input", () => { cashChosen = true; update(); });
  if (depositTo) depositTo.onchange = update;
  if (!asset) form.addEventListener("refresh-destinations", () => { destinations(); update(); });
  deferred.addEventListener("input", update);
  toggle.addEventListener("input", () => {
    expanded = false;
    if (toggle.checked) {
      if (!rate.value && expected.valueAsNumber >= 0) rate.value = expected.value;
      const section = until.closest("details");
      if (section) section.open = true;
      for (const field of [low, expected, high]) if (!field.value) field.value = "0";
    }
    update();
  });
  after.onclick = () => { expanded = !expanded; update(); };
  form.addEventListener("invalid", event => {
    if (toggle.checked && [low, expected, high].includes(event.target as HTMLInputElement)) {
      expanded = true;
      update();
    }
  }, true);
  for (const input of [single, low, expected, high, start, frequency, limit, amount, cash]) input.addEventListener("input", update);
  form.addEventListener("reset", () => {
    expanded = customPayout = manual = cashChosen = false;
    queueMicrotask(update);
  });
  update();
}
