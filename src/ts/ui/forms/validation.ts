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
  const rate = controls.querySelector("[data-fixed-rate]");
  const until = controls.querySelector("[data-fixed-end]");
  const after = controls.querySelector("[data-after-term]");
  const summary = controls.querySelector("[data-after-rates]");
  const start = form.querySelector<HTMLInputElement>("#assetStartDate, #editAssetStartDate");
  const postTerm = controls.querySelector("[data-post-term]");
  single.parentElement.before(postTerm);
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
    until.value = asset.guarantee.until;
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
  const update = () => {
    const fixed = toggle.checked;
    postTerm.hidden = term.hidden = !fixed;
    rate.disabled = until.disabled = !fixed;
    until.min = start.value || (asset ? toDateInputValue(getStartDate(asset)) : formatDateForInput(new Date()));
    payout.min = until.min;
    payout.disabled = payoutField.hidden = !deferred.checked;
    const hideRates = fixed && !expanded;
    after.setAttribute("aria-expanded", String(expanded));
    single.parentElement.hidden = expected.parentElement.hidden = hideRates;
    for (const field of [low, high]) {
      field.parentElement.hidden = hideRates || single.checked;
      field.disabled = single.checked;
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
  deferred.addEventListener("input", () => {
    if (deferred.checked && !payout.value && toggle.checked) payout.value = until.value;
    update();
  });
  toggle.addEventListener("input", () => {
    expanded = false;
    if (toggle.checked) {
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
  for (const input of [single, low, expected, high, start]) input.addEventListener("input", update);
  form.addEventListener("reset", () => { expanded = false; queueMicrotask(update); });
  update();
}
