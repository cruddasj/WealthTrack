// Keep the original forms and rows so validation, edit indices and desktop
// preferences survive a change in viewport size.
function setupInputTools() {
  const tabs = $("inputTabs");
  const add = $("inputAdd");
  const mobile = matchMedia("(max-width: 767px)");
  const categories = {
    income: () => incomes,
    expense: () => expenses,
    asset: () => assets,
    liability: () => liabilities,
  };
  type Category = keyof typeof categories;
  let selected: Category = "asset";
  const panels = (Object.keys(categories) as Category[]).map(key => {
    const form = $(key + "Form");
    if (key === "asset") setupGrowthRates(form);
    setupEntryOptions(form);
    const card = form.closest(".card");
    const body = $(key + "TableBody");
    const button = tabs.querySelector('[data-category="' + key + '"]');
    card.classList.add("input-panel");
    const tools = document.createElement("div");
    tools.className = "input-tools";
    const monthly = key === "income" || key === "expense";
    tools.innerHTML = `
      <div class="sheet-row"><span class="entry-count"></span><strong></strong></div>
      <div class="sheet-row">
        <input type="search" class="input-field" placeholder="Search ${button.textContent.toLowerCase()}" aria-label="Search ${button.textContent.toLowerCase()}">
        ${key === "asset" ? "" : `<select class="input-field" aria-label="Sort ${button.textContent.toLowerCase()}">
          <option value="name">Name A–Z</option>
          <option value="high">Highest first</option>
          <option value="low">Lowest first</option>
        </select>`}
        <button type="button" class="entry-jump" aria-controls="${key}Form">
          <i class="fa-solid fa-arrow-up" aria-hidden="true"></i> New ${key}
        </button>
      </div><small role="status"></small>`;
    body.closest(".overflow-x-auto").before(tools);
    const search = tools.querySelector("input");
    const order = tools.querySelector("select");
    tools.querySelector("button").onclick = () => jumpToCard(card);
    const shortcut = document.createElement("button");
    shortcut.type = "button";
    shortcut.innerHTML = `<span>${button.textContent} <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span><strong></strong>`;
    shortcut.onclick = () => jumpToCard(card);
    $("inputShortcuts").append(shortcut);
    const refresh = () => {
      const entries = categories[key]();
      const values = entries.map(item => monthly
        ? (getStartDate(item) <= Date.now() ? monthlyFrom(item.frequency, item.amount || 0) : 0)
        : key === "asset" ? calculateCurrentValue(item) : calculateCurrentLiability(item));
      const suffix = monthly ? " / month" : "";
      shortcut.querySelector("strong").textContent = fmtCurrency(values.reduce((sum, value) => sum + value, 0)) + suffix;
      const query = search.value.trim().toLocaleLowerCase();
      const indices = entries.map((_, i) => i);
      if (order) {
        indices.sort((a, b) => order.value === "name"
          ? String(entries[a].name ?? "").localeCompare(entries[b].name ?? "")
          : (values[a] - values[b]) * (order.value === "low" ? 1 : -1));
      }
      const ranks = new Map(indices.map((i, rank) => [i, rank]));
      let count = 0;
      let total = 0;
      for (const row of body.rows) {
        const index = Number(row.dataset.index);
        const match = String(entries[index]?.name ?? "").toLocaleLowerCase().includes(query);
        row.classList.toggle("filtered-out", !match);
        if (order) row.style.order = String(ranks.get(index));
        if (match) {
          total += values[index] || 0;
          count++;
        }
      }
      // Native table rows ignore CSS order. Move existing rows without changing
      // their edit indices, and avoid triggering the observer again if sorted.
      if (order && !mobile.matches) {
        const rows: HTMLTableRowElement[] = [...body.rows];
        const rank = (row: HTMLTableRowElement) => ranks.get(Number(row.dataset.index)) ?? Infinity;
        rows.sort((a, b) => rank(a) - rank(b));
        if (rows.some((row, i) => row !== body.rows[i])) body.append(...rows);
      }
      tools.querySelector(".entry-count").textContent = query ? count + " of " + entries.length : "Total · " + count;
      tools.querySelector("strong").textContent = fmtCurrency(total) + suffix;
      tools.querySelector("small").textContent = !entries.length ? "No entries yet." : !count ? "No matches." : "";
      search.parentElement.hidden = !entries.length;
    };
    search.oninput = refresh;
    if (order) order.onchange = refresh;
    new MutationObserver(refresh).observe(body, { childList: true });
    button.onclick = () => {
      selected = key;
      sync();
    };
    on(form, "reset", () => {
      search.value = "";
      card.classList.remove("adding");
      if (mobile.matches && selected === key) sync();
    });
    return { key, card, form, button, refresh };
  });
  function sync() {
    for (const { key, card, button, refresh } of panels) {
      const active = selected === key;
      button.setAttribute("aria-pressed", String(active));
      card.classList.toggle("selected-input", active);
      refresh();
      if (!mobile.matches || !active) continue;
      card._wtExpandWithoutPersist();
      const adding = card.classList.contains("adding");
      add.textContent = adding ? "Cancel" : "+ Add " + key;
      add.setAttribute("aria-expanded", String(adding));
      add.setAttribute("aria-controls", key + "Form");
    }
  }
  function resize() {
    const focused = panels.find(panel => panel.form.contains(document.activeElement));
    if (mobile.matches && focused) {
      selected = focused.key;
      focused.card.classList.add("adding");
    }
    sync();
  }
  add.onclick = () => {
    const panel = panels.find(item => item.key === selected);
    const adding = panel.card.classList.toggle("adding");
    if (!adding) panel.form.reset();
    sync();
    if (adding) $(selected + "Name").focus();
  };
  mobile.addEventListener("change", resize);
  sync();
  return () => {
    selected = "asset";
    const card = $("assetForm").closest(".card");
    if (!mobile.matches) return jumpToCard(card);
    card.classList.add("adding");
    sync();
    card._wtExpandWithoutPersist();
    $("assetName").focus({ preventScroll: true });
    $("assetName").scrollIntoView?.({ block: "center" });
  };
}

function setupEntryOptions(form: HTMLFormElement) {
  const sections = form.querySelectorAll<HTMLDetailsElement>(".entry-options");
  const schedule = (amount, frequency, start) => {
    const date = start.value ? fmtDate(new Date(start.value + "T00:00:00")) : "Starts today";
    if (!amount) return frequency.selectedOptions[0].text + " · " + date;
    return (frequency.value === "none" || !+amount.value ? "None" : fmtCurrency(+amount.value) + " " + frequency.value) + " · " + date;
  };
  const summaries = {
    incomeSchedule: () => schedule(null, $("incomeFrequency"), $("incomeStartDate")),
    expenseSchedule: () => schedule(null, $("expenseFrequency"), $("expenseStartDate")),
    liabilitySchedule: () => (+$("liabilityInterest").value || 0) + "% · " +
      schedule($("liabilityPaymentAmount"), $("liabilityPaymentFrequency"), $("liabilityStartDate")),
    contributions: () => schedule($("depositAmount"), $("depositFrequency"), $("assetStartDate")) +
      ($("depositLimit").value ? " · " + $("depositLimit").value + " deposits" +
        (!$("guaranteeEnabled").checked && $("cashAtMaturity").checked ? ", then cash" : "") : ""),
    returns: () => {
      if ($("guaranteeEnabled").checked) {
        const until = $("guaranteeUntil").value;
        const rate = $("guaranteeRate").value;
        if (!rate) return "Enter the guaranteed rate.";
        return rate + "% fixed " + (until ? "through " + fmtDate(new Date(until + "T00:00:00")) : "with no end date");
      }
      const fields = [$("lowGrowth"), $("assetReturn"), $("highGrowth")];
      if (fields.some(field => !field.value)) return "Enter all three annual rates. Use 0 for no growth.";
      const rates = fields.map(field => field.valueAsNumber);
      return rates.some(Boolean) ? rates.map(n => n + "%").join(" / ") + " per year" : "No growth assumed";
    },
    charges: () => $("assetTaxTreatment").selectedOptions[0].text + " · " +
      (+$("assetAnnualFeeRate").value ? $("assetAnnualFeeRate").value + "% annual fee" : "No platform fee") +
      (+$("assetAnnualFeeCap").value ? " · " + fmtCurrency(+$("assetAnnualFeeCap").value) + " cap" : ""),
    preferences: () => ($("includePassive").checked ? "Included in" : "Excluded from") + " passive income · " +
      ($("excludeNetCashflow").checked ? "External deposits" : "Deposits from cash flow"),
  };
  const update = () => sections.forEach(section => {
    section.querySelector("small").textContent = summaries[section.id]();
  });
  form.addEventListener("input", update);
  form.addEventListener("invalid", event => {
    const section = (event.target as Element).closest("details");
    if (section) section.open = true;
  }, true);
  form.addEventListener("reset", () => {
    sections.forEach(section => section.open = section.id === "returns");
    queueMicrotask(update);
  });
  update();
}
