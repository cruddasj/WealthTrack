function annualIncomeAtBalance(value, detail, fallbackRate) {
  if (!detail) return value * (Number(fallbackRate) || 0) / 100;
  const beforeFee = detail.netRate + detail.annualFeeEffectiveRate;
  const charge = Math.max(0, value) * detail.annualFeeRate / 100;
  const fee = detail.annualFeeCap > 0 ? Math.min(charge, detail.annualFeeCap) : charge;
  return value * beforeFee / 100 - fee;
}

// Count local calendar days rather than elapsed hours across clock changes.
function passivePeriod(asOf: number, month: number | null) {
  if (month === null) return { dates: [asOf], yearDays: 365.25, monthlyDivisor: 12 };
  const first = new Date(month);
  const year = first.getFullYear();
  const index = first.getMonth();
  const yearDays = daysInMonth(year, 1) === 29 ? 366 : 365;
  const dates = Array.from({ length: daysInMonth(year, index) }, (_, i) => +new Date(year, index, i + 1));
  return { dates, yearDays, monthlyDivisor: yearDays / dates.length };
}

function passiveIncomeBreakdown(consideredAssets: Asset[], period: ReturnType<typeof passivePeriod>,
  eventsByAsset: Map<number, ScenarioEvent[]>, gross: boolean) {
  const nowTs = Date.now();
  const targetTs = period.dates[0];
  let guaranteed = 0, deferred = 0, projected = 0;
  const payments: { name: string; date: Date; fixed: boolean }[] = [];
  let balance = 0;
  let singleRate = null;
  let adjusted = false;
  const calendar = period.dates.length > 1;
  consideredAssets.forEach((asset) => {
    const cutoff = cashCutoff(asset);
    if (targetTs > cutoff) return;
    const start = getStartDate(asset);
    // Past statements are estimates on recorded balances. The date an account
    // was entered is not necessarily the date the bank opened it.
    const activeFrom = calendar && asset.explicitStartDate == null && start <= nowTs
      ? -Infinity : start;
    const opening = Math.max(targetTs, activeFrom);
    if (opening > period.dates.at(-1)) return;
    let value = opening < start ? Number(asset.value) || 0 :
      calculatePassiveAssetValueAt(asset, opening, eventsByAsset, nowTs);
    balance += value;
    const end = guaranteeEnd(asset);
    const payout = asset.guarantee?.until !== null && asset.payoutAtMaturity &&
      new Date(asset.payoutAtMaturity + "T00:00:00");
    if (payout && +payout >= opening) {
      payments.push({ name: asset.name, date: payout, fixed: opening < end });
    }
    const events = (eventsByAsset.get(asset.dateAdded) || []).filter(event => event.date > opening);
    let next = 0;
    // Average the annual rates in force on each day. Keep the opening balance
    // constant within the month except for explicitly modelled one-off events.
    for (const date of period.dates) {
      if (date < activeFrom || date > cutoff) {
        adjusted = true;
        continue;
      }
      while (next < events.length && events[next].date <= date) {
        value = applyEventToValue(value, events[next++]);
        adjusted = true;
      }
      const rate = getGrossRate(asset, "base", date);
      if (date === targetTs) singleRate = rate;
      if (rate !== singleRate) adjusted = true;
      const rateDate = calendar ? date : (date < end ? nowTs : Math.max(nowTs, end));
      const detail = gross ? null : computeAssetTaxDetails(rateDate).projected.get(asset.dateAdded)?.base;
      const income = annualIncomeAtBalance(value, detail, rate) / period.dates.length;
      if (date >= end) projected += income;
      else if (payout && +payout > date) deferred += income;
      else guaranteed += income;
    }
  });
  return { guaranteed, deferred, projected, payments, balance, singleRate, adjusted };
}

function renderIncomeControls(period: ReturnType<typeof passivePeriod>, total: number, description: string) {
  if (!$("incomeCalendar")) return;
  const calendar = passiveMonth !== null;
  $("incomeGross").setAttribute("aria-pressed", String(passiveGross));
  $("incomeNet").setAttribute("aria-pressed", String(!passiveGross));
  $("incomeAverage").setAttribute("aria-pressed", String(!calendar));
  $("incomeCalendar").setAttribute("aria-pressed", String(calendar));
  $("incomeAsOf").hidden = calendar;
  $("incomeMonthNav").hidden = !calendar;
  $("incomeHeading").textContent = calendar ? "Monthly income" : "Monthly average";
  $("incomeBasis").textContent = passiveGross ? "Before tax and fees" : "After estimated tax and fees";
  $("incomePeriod").textContent = calendar ? period.dates.length + " days" : "";
  const difference = $("incomeDifference");
  difference.hidden = !calendar;
  if (calendar) {
    $("incomeMonth").textContent = new Date(passiveMonth).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const average = total / 12;
    const delta = Math.round(100 * total / period.monthlyDivisor) - Math.round(100 * average);
    difference.textContent = delta === 0 ? "Matches the monthly average" :
      fmtCurrency(Math.abs(delta) / 100) + (delta > 0 ? " above" : " below") + " the " + fmtCurrency(average) + " monthly average";
  }
  $("incomeCalculation").textContent = description;
}

// Treat forecast transfers as internal events. Like the rest of this card,
// the projected amount excludes new deposits. Never change stored balances.
function addPassiveTransfers(holdings: Asset[], events: Map<number, ScenarioEvent[]>, through: number) {
  for (const source of holdings) {
    const end = guaranteeEnd(source);
    if (end > through || !source.guarantee?.balanceTo) continue;
    const target = maturityTarget(source, source.guarantee.balanceTo, holdings);
    if (!target) continue;
    const amount = calculatePassiveAssetValueAt(source, end, events);
    const payments = events.get(target.dateAdded) || [];
    payments.push({ name: source.name, date: end, amount, assetId: target.dateAdded, isPercent: false });
    events.set(target.dateAdded, payments.sort((a, b) => a.date - b.date));
  }
}

function updatePassiveIncome(refreshFire = true) {
  const card = $("passiveIncomeCard");
  if (!card) return;
  const hasAssets = assets.length > 0;
  card.hidden = !hasAssets;
  if (!hasAssets) {
    const message = $("passiveAssetSelectionMessage");
    if (message) message.classList.add("hidden");
    if (refreshFire) updateFireForecastCard();
    return;
  }

  passiveIncomeAsOf = getPassiveIncomeTargetDate();
  const period = passivePeriod(passiveIncomeAsOf, passiveMonth);
  const dateInput = $("passiveIncomeDate");
  if (dateInput) {
    const inputVal = toDateInputValue(passiveIncomeAsOf);
    if (dateInput.value !== inputVal) dateInput.value = inputVal;
  }

  const eligibleAssets = getPassiveEligibleAssets();
  const eligibleIds = new Set(eligibleAssets.map((asset) => asset.dateAdded));
  let selectedIds;
  if (passiveAssetSelection === null) {
    selectedIds = eligibleIds;
  } else {
    selectedIds = new Set();
    passiveAssetSelection.forEach((id) => {
      if (eligibleIds.has(id)) selectedIds.add(id);
    });
  }
  const consideredAssets =
    passiveAssetSelection === null
      ? eligibleAssets
      : eligibleAssets.filter((asset) => selectedIds.has(asset.dateAdded));
  const selectedCount = selectedIds.size;
  updatePassiveAssetSummary();
  updatePassiveAssetSelectionMessage(eligibleAssets.length, selectedCount);

  const set = (id, val) => {
    const el = $(id);
    if (el) el.textContent = fmtCurrency(val);
  };

  const eventsByAsset = new Map();
  const activeEvents = scenarioEventsEnabled ? simEvents : [];
  activeEvents.forEach((ev) => {
    if (!ev || ev.assetId == null) return;
    if (!selectedIds.has(ev.assetId)) return;
    if (!eventsByAsset.has(ev.assetId)) eventsByAsset.set(ev.assetId, []);
    eventsByAsset.get(ev.assetId).push(ev);
  });
  eventsByAsset.forEach((list) => list.sort((a, b) => a.date - b.date));

  addPassiveTransfers(consideredAssets, eventsByAsset, period.dates.at(-1));
  const { guaranteed, deferred, projected, payments, balance, singleRate, adjusted } =
    passiveIncomeBreakdown(consideredAssets, period, eventsByAsset, passiveGross);
  const calendar = passiveMonth !== null;
  const priorMonth = calendar && period.dates.at(-1) < startOfToday();
  const schedule = $("maturityPayments");
  if (schedule) {
    schedule.hidden = !payments.length;
    payments.sort((a, b) => +a.date - +b.date);
    schedule.querySelector("ul").replaceChildren(...payments.map(({ name, date, fixed }) => {
      const item = document.createElement("li");
      item.textContent = name + " · " + fmtDate(date) + (fixed ? " · Fixed rate on selected date" : " · Speculative");
      return item;
    }));
  }
  const total = guaranteed + deferred + projected;
  const basis = selectedCount === 1 && singleRate !== null && !adjusted
    ? fmtCurrency(balance) + " at " + fmtPercent(singleRate) + " gross"
    : selectedCount === 1 ? "Based on the active days and rates for this asset"
    : fmtCurrency(balance) + " across " + selectedCount + " assets";
  const note = calendar
    ? " Based on " + period.dates.length + " days in a " + period.yearDays + "-day year." +
      (priorMonth ? " Uses recorded balances, not historical statements." : " Assumes a constant balance between events.")
    : " Annual income divided by 12. Future dates include scheduled one-off events.";
  renderIncomeControls(period, total, selectedCount ? basis + "." + note : "");
  for (const [periodName, divisor] of Object.entries({ Daily: period.yearDays, Weekly: 52, Monthly: period.monthlyDivisor })) {
    set("passive" + periodName, total / divisor);
    set("guaranteed" + periodName, guaranteed / divisor);
    set("deferred" + periodName, deferred / divisor);
    set("combined" + periodName, (guaranteed + deferred) / divisor);
    set("projected" + periodName, projected / divisor);
  }
  const share = $("incomeShare");
  if (share) {
    share.hidden = total <= 0 || guaranteed < 0 || deferred < 0 || projected < 0;
    if (!share.hidden) {
      share.firstElementChild.style.width = (100 * guaranteed / total) + "%";
      share.lastElementChild.style.width = (100 * deferred / total) + "%";
    }
  }
  if (refreshFire) updateFireForecastCard();
}

function updateFireFormInputs() {
  const amountInput = $("fireLivingExpenses");
  const freqSelect = $("fireExpensesFrequency");
  const rateInput = $("fireWithdrawalRate");
  const frequency = fireExpensesFrequency === "monthly" ? "monthly" : "annual";
  if (freqSelect) freqSelect.value = frequency;
  if (rateInput) {
    const rateVal = fireWithdrawalRate > 0 ? fireWithdrawalRate : 4;
    rateInput.value = Number(rateVal.toFixed(2)).toString();
    rateInput.disabled = false;
  }
  if (amountInput) {
    if (fireExpenses > 0) {
      const display =
        frequency === "monthly" ? fireExpenses / 12 : fireExpenses;
      amountInput.value = Number(display.toFixed(2)).toString();
    } else {
      amountInput.value = "";
    }
  }
}

function updateFireForecastInputs() {
  const amountInput = $("fireForecastLivingCosts");
  const freqSelect = $("fireForecastFrequency");
  const inflationInput = $("fireForecastInflation");
  const retireInput = $("fireForecastRetireDate");
  const frequency = fireForecastFrequency === "monthly" ? "monthly" : "annual";
  if (freqSelect) freqSelect.value = frequency;
  if (amountInput) {
    if (fireForecastCosts > 0) {
      const display =
        frequency === "monthly" ? fireForecastCosts / 12 : fireForecastCosts;
      amountInput.value = Number(display.toFixed(2)).toString();
    } else {
      amountInput.value = "";
    }
  }
  if (inflationInput) {
    const inflSource =
      fireForecastInflation != null ? fireForecastInflation : 0;
    const infl = Number(inflSource.toFixed(2));
    inflationInput.value = infl.toString();
  }
  if (retireInput) {
    if (fireForecastRetireDate && isFinite(fireForecastRetireDate)) {
      const d = new Date(fireForecastRetireDate);
      if (!Number.isNaN(d.getTime())) {
        retireInput.value = formatDateForInput(d);
      } else {
        retireInput.value = "";
      }
    } else {
      retireInput.value = "";
    }
  }
}

function updateFireForecastCard() {
  const card = $("fireForecastCard");
  if (!card) return;
  updateFireForecastInputs();
  const summaryEl = $("fireForecastSummary");
  const resultsEl = $("fireForecastResults");
  if (resultsEl) resultsEl.innerHTML = "";
  if (summaryEl) summaryEl.textContent = "";

  const passiveAssets = assets.filter((a) => a && a.includeInPassive !== false);
  if (passiveAssets.length === 0) {
    if (summaryEl)
      summaryEl.innerHTML =
        '<p class="text-sm text-gray-600 dark:text-gray-300">Mark at least one asset as providing passive income to project FIRE readiness.</p>';
    return;
  }
  if (!(fireForecastCosts > 0)) {
    if (summaryEl)
      summaryEl.innerHTML =
        '<p class="text-sm text-gray-600 dark:text-gray-300">Enter your living costs above and update the forecast to see when passive income could cover them.</p>';
    return;
  }

  const scenarios = buildForecastScenarios(null, {
    passiveOnly: true,
    includeBreakdown: true,
  });
  const labels = (scenarios && scenarios.labels) || [];
  const assetDetails = (scenarios && scenarios.assetDetails) || [];
  if (!labels.length || !assetDetails.length) {
    if (summaryEl)
      summaryEl.innerHTML =
        '<p class="text-sm text-gray-600 dark:text-gray-300">Add growth inputs for your passive income assets to model FIRE readiness.</p>';
    return;
  }

  const annualCost = fireForecastCosts;
  const inflationPct = Number(fireForecastInflation) || 0;
  const retireDate =
    fireForecastRetireDate && isFinite(fireForecastRetireDate)
      ? new Date(fireForecastRetireDate)
      : null;
  if (retireDate) retireDate.setHours(0, 0, 0, 0);
  let startIndex = 0;
  if (retireDate && retireDate.getTime() > startOfToday()) {
    startIndex = labels.findIndex((d) => d >= retireDate);
  }
  if (startIndex < 0) startIndex = labels.length;
  if (startIndex >= labels.length) {
    if (summaryEl)
      summaryEl.innerHTML =
        '<p class="text-sm text-gray-600 dark:text-gray-300">Your retirement start date is beyond the current forecast horizon. Extend your goal target year to project further.</p>';
    return;
  }

  const formatMonthYear = (date) =>
    date
      ? date.toLocaleString("default", { month: "short", year: "numeric" })
      : "";
  const costDescriptor =
    fireForecastFrequency === "monthly"
      ? `${fmtCurrency(annualCost / 12)} per month (${fmtCurrency(annualCost)} per year)`
      : `${fmtCurrency(annualCost)} per year`;
  const inflLabel = inflationPct.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const inflationText =
    inflationPct > 0
      ? `Inflation is applied at ${inflLabel}% per year (compounded monthly).`
      : `Inflation is set to 0%, so inflation-adjusted and no-inflation dates may match.`;
  const retireText = retireDate
    ? `Calculations begin from ${formatMonthYear(retireDate)}.`
    : `Calculations begin immediately.`;
  if (summaryEl)
    summaryEl.innerHTML = `<p>This forecast uses ${passiveAssets.length} passive income asset${
      passiveAssets.length === 1 ? "" : "s"
    } and compares projected annual income with ${costDescriptor}. ${inflationText} ${retireText} Each scenario shows when income first covers your costs, plus the same calculation without inflation.</p>`;

  const inflationFactorText = (factor) => {
    if (!(factor > 0)) return "unchanged from today";
    const delta = (factor - 1) * 100;
    if (Math.abs(delta) < 0.1) return "unchanged from today";
    const sign = delta >= 0 ? "+" : "";
    return `${sign}${delta.toFixed(1)}% vs today`;
  };

  const computeCoverage = (scenarioKey, rateKey) => {
    const result = { withInflation: null, withoutInflation: null };
    for (let i = startIndex; i < labels.length; i++) {
      const date = labels[i];
      const yearsAhead = i / 12;
      const inflationFactor = Math.pow(1 + inflationPct / 100, yearsAhead);
      let annualPassive = 0;
      assetDetails.forEach((detail) => {
        const values = detail[scenarioKey] || [];
        const fixed = detail.fixed && +date < detail.fixed.end ? detail.fixed : null;
        const rate = fixed?.rate ?? detail.annualRates?.[rateKey] ?? 0;
        const value = values[i] ?? 0;
        annualPassive += annualIncomeAtBalance(value, fixed?.fee ?? detail.tax?.[rateKey], rate);
      });
      if (!result.withoutInflation && moneyDifference(annualPassive, annualCost) >= 0) {
        result.withoutInflation = {
          index: i,
          date,
          passive: annualPassive,
          living: annualCost,
          inflationFactor: 1,
        };
      }
      const adjustedCost = annualCost * inflationFactor;
      if (!result.withInflation && moneyDifference(annualPassive, adjustedCost) >= 0) {
        result.withInflation = {
          index: i,
          date,
          passive: annualPassive,
          living: adjustedCost,
          inflationFactor,
        };
      }
      if (result.withInflation && result.withoutInflation) break;
    }
    return result;
  };

  const tooltips = {
    low: "Uses each asset's low growth rate.",
    base: "Uses each asset's expected growth rate.",
    high: "Uses each asset's high growth rate.",
  };
  const scenarioConfigs = [
    { key: "low", rate: "low", label: "Low Growth" },
    { key: "base", rate: "base", label: "Expected Growth" },
    { key: "high", rate: "high", label: "High Growth" },
  ];
  const cards = scenarioConfigs.map((cfg, index) => {
    const coverage = computeCoverage(cfg.key, cfg.rate);
    const withInfl = coverage.withInflation;
    const noInfl = coverage.withoutInflation;
    const formatCoverageHit = (hit) => {
      if (!hit) return '<span class="text-red-600">Not reached</span>';
      if (hit.index === 0) {
        return '<span class="text-green-500">Goal met now</span>';
      }
      return `<span class="text-green-500">${formatMonthYear(hit.date)}</span>`;
    };
    const withHit = formatCoverageHit(withInfl);
    const withoutHit = formatCoverageHit(noInfl);
    const withDetail = withInfl
      ? `Inflation-adjusted living costs: ${fmtCurrency(
          withInfl.living,
        )} (${inflationFactorText(withInfl.inflationFactor)}). Passive income: ${fmtCurrency(
          withInfl.passive,
        )} per year (~${fmtCurrency(withInfl.passive / 12)} per month).`
      : "Passive income stays below your inflation-adjusted living costs within this forecast horizon.";
    const withoutDetail = noInfl
      ? `Living costs today: ${fmtCurrency(noInfl.living)}. Passive income: ${fmtCurrency(
          noInfl.passive,
        )} per year (~${fmtCurrency(noInfl.passive / 12)} per month).`
      : "Passive income also stays below today's living costs within this horizon.";
    let deltaLine = "";
    if (withInfl && noInfl && withInfl.date && noInfl.date) {
      const deltaMonths = withInfl.index - noInfl.index;
      if (deltaMonths > 0) {
        deltaLine = `<p class="text-xs text-gray-500 dark:text-gray-400 mt-2">Inflation delays coverage by about ${deltaMonths} month${
          deltaMonths === 1 ? "" : "s"
        }.</p>`;
      } else if (deltaMonths < 0) {
        const adv = Math.abs(deltaMonths);
        deltaLine = `<p class="text-xs text-gray-500 dark:text-gray-400 mt-2">Inflation brings coverage forward by about ${adv} month${
          adv === 1 ? "" : "s"
        }.</p>`;
      }
    }
    return `
      <div class="p-3 rounded-lg bg-gray-100 dark:bg-gray-700 text-left stat-box relative z-0 hover:z-50">
        <h5 class="metric-heading font-semibold">${growthIcon(index)}${cfg.label}</h5>
        <p class="text-xs mt-2">Inflation-adjusted</p>
        <p class="text-2xl font-bold">${withHit}</p>
        <p class="text-sm mt-2">No inflation: ${withoutHit}</p>
        <details><summary>Coverage details</summary>
        <p class="text-xs">${tooltips[cfg.key]}</p>
        <p class="text-xs text-gray-600 dark:text-gray-300 mt-1">${withDetail}</p>

        <p class="text-xs text-gray-600 dark:text-gray-300 mt-1">${withoutDetail}</p>
        ${deltaLine}
        </details>
      </div>
    `;
  });
  if (resultsEl) resultsEl.innerHTML = cards.join("\n");
}

// no-op: auto-SWR removed; user enters expected real return directly

function refreshFireProjection() {
  const resultEl = $("fireResult");
  if (!resultEl) return;
  if (!fireLastInputs) {
    resultEl.innerHTML =
      '<p class="text-sm text-gray-600 dark:text-gray-300">Enter your living costs to see your FIRE target.</p>';
    return;
  }
  const { annualExpenses, withdrawalRate } = fireLastInputs;
  if (!(annualExpenses > 0) || !(withdrawalRate > 0)) {
    resultEl.innerHTML =
      '<p class="text-sm text-gray-600 dark:text-gray-300">Enter your living costs to see your FIRE target.</p>';
    return;
  }
  // Simple FIRE number using a safe withdrawal rate (SWR)
  const r = withdrawalRate / 100;
  const fireNumber = annualExpenses / r;
  const netWorth = calculateNetWorth();
  const progressPct = fireNumber > 0 ? (netWorth / fireNumber) * 100 : 0;
  const clampedProgress = Math.min(100, Math.max(0, progressPct));
  const rateLabel = withdrawalRate.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  let rateFootnote = `Safe withdrawal rate: ${rateLabel}%`;
  const frequencyLabel =
    fireExpensesFrequency === "monthly" ? "monthly" : "annual";
  const progressLabel =
    netWorth >= fireNumber
      ? "You're already at or above your FIRE number."
      : `Progress: ${clampedProgress.toFixed(1)}% of your FIRE number.`;
  // Build a simple green progress bar
  const progressBar = `
    <div class="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3 overflow-hidden">
      <div class="bg-green-500 h-3" style="width: ${clampedProgress}%;"></div>
    </div>
  `;
  resultEl.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-3">
        <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Annual Living Costs</p>
        <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(
          annualExpenses,
        )}</p>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">Entered as ${frequencyLabel} spending.</p>
      </div>
      <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-3">
        <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">FIRE Number</p>
        <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${fmtCurrency(
          fireNumber,
        )}</p>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${rateFootnote}</p>
      </div>
      <div class="rounded-lg bg-gray-100 dark:bg-gray-700 p-3">
        <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Progress</p>
        <p class="text-lg font-semibold text-gray-900 dark:text-gray-100">${clampedProgress.toFixed(1)}%</p>
        <div class="mt-2">${progressBar}</div>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-2">${progressLabel}</p>
      </div>
    </div>
  `;
}

function renderProfileOptions() {
  if ($("demoNotice")) $("demoNotice").hidden = !activeProfile?.isDemo;
  const sel = $("profileSelect");
  if (sel) {
    sel.replaceChildren(...profiles.map(p => new Option(p.name, String(p.id))));
    if (activeProfile) sel.value = activeProfile.id;
  }
  if (profilePickers.export) {
    populateProfilePickerOptions("export", profiles);
  }
}
