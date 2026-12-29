function setupGrowthRates(form: HTMLFormElement) {
  const single = form.querySelector<HTMLInputElement>("[data-single-rate]");
  const low = form.querySelector<HTMLInputElement>("#lowGrowth, #editLowGrowth");
  const expected = form.querySelector<HTMLInputElement>("#assetReturn, #editAssetReturn");
  const high = form.querySelector<HTMLInputElement>("#highGrowth, #editHighGrowth");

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
  const update = () => {
    for (const field of [low, high]) {
      field.parentElement.hidden = single.checked;
      field.disabled = single.checked;
      if (single.checked) field.value = expected.value;
    }
    // Blank fields are handled by required. Equal and negative rates are valid.
    lowError(low.valueAsNumber > expected.valueAsNumber
      ? "Low growth must be equal to or below the expected return." : "");
    highError(high.valueAsNumber < expected.valueAsNumber
      ? "High growth must be equal to or above the expected return." : "");
  };
  for (const input of [single, low, expected, high]) input.addEventListener("input", update);
  form.addEventListener("reset", () => queueMicrotask(update));
  update();
}
