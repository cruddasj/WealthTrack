// The two layouts use assetName and editAssetName, etc. Resolve that
// difference here so both paths use identical conversions and defaults.
function financialFields(form: HTMLFormElement, editing: boolean) {
  function field(id: string) {
    const key = editing ? "edit" + id[0].toUpperCase() + id.slice(1) : id;
    return form.querySelector<HTMLInputElement>("#" + key);
  }
  return {
    optionalText: (id: string, fallback?: string) => field(id)?.value ?? fallback,
    text: (id: string) => field(id).value,
    amount: (id: string) => parseFloat(field(id).value) || 0,
    checked: (id: string) => field(id).checked,
    icon: form.querySelector<HTMLInputElement>("[name=portfolioIcon]:checked")?.value || "Auto",
  };
}

type EntryFields = ReturnType<typeof financialFields>;

function scheduledFields(fields: EntryFields, category: IconCategory, previous?: ScheduledItem) {
  const explicitStartDate = toTimestamp(fields.text(category + "StartDate"));
  return {
    name: fields.text(category + "Name"),
    portfolioIcon: fields.icon,
    dateAdded: previous?.dateAdded ?? Date.now(),
    explicitStartDate,
    startDate: explicitStartDate ?? (previous ? getStartDate(previous) : startOfToday()),
  };
}

function readAsset(fields: EntryFields, previous?: Asset): Asset {
  const value = parseFloat(fields.text("assetValue"));
  const rate = fields.amount("assetReturn");
  const guaranteed = fields.checked("guaranteeEnabled");
  const until = fields.text("guaranteeUntil") || null;
  const openEnded = guaranteed && until === null;
  const frequency = fields.text("depositFrequency");
  const originalDeposit = fields.amount("depositAmount");
  // Keep existing instructions if the cached form predates these fields.
  const balanceTo = fields.optionalText("balanceTo", previous?.guarantee?.balanceTo);
  const depositTo = fields.optionalText("depositTo", previous?.guarantee?.depositTo);
  const changed = !previous || value !== Number(previous.value);
  return {
    ...previous,
    ...scheduledFields(fields, "asset", previous),
    assetKey: previous?.assetKey ?? createAssetKey(),
    valuationDate: changed ? formatDateForInput(new Date()) : previous.valuationDate,
    dataSource: changed ? "manual" : previous.dataSource,
    value, frequency, originalDeposit,
    depositDay: DEFAULT_DEPOSIT_DAY,
    monthlyDeposit: monthlyFrom(frequency, originalDeposit),
    depositLimit: normalizeDepositLimit(fields.text("depositLimit")),
    cashAtMaturity: fields.checked("cashAtMaturity"),
    payoutAtMaturity: !openEnded && fields.checked("deferredReturn")
      ? fields.text("payoutAtMaturity")
      : previous?.payoutAtMaturity ? null : previous?.payoutAtMaturity,
    guarantee: guaranteed
      ? {
          rate: fields.amount("guaranteeRate"), until,
          ...(!openEnded ? { cash: fields.checked("expiry") } : {}),
          ...(!openEnded && fields.checked("expiry") && balanceTo
            ? { balanceTo } : {}),
          ...(!openEnded && originalDeposit > 0 && DEPOSIT_MONTH_STEPS[frequency] && depositTo
            ? { depositTo } : {}),
          ...(fields.checked("scheduledExpiry") ? { scheduled: true } : {}),
        }
      : previous?.guarantee ? null : previous?.guarantee,
    return: rate,
    lowGrowth: scenarioReturn(fields.text("lowGrowth"), rate),
    highGrowth: scenarioReturn(fields.text("highGrowth"), rate),
    annualFeeRate: toNonNegativeNumber(fields.text("assetAnnualFeeRate"), 0),
    annualFeeCap: toNonNegativeNumber(fields.text("assetAnnualFeeCap"), 0),
    includeInPassive: fields.checked("includePassive"),
    excludeNetCashflow: fields.checked("excludeNetCashflow"),
    taxTreatment: normalizeTaxTreatment(fields.text("assetTaxTreatment")),
  };
}

function readCashFlow(fields: EntryFields, category: "income" | "expense", previous?: CashFlow): CashFlow {
  const frequency = fields.text(category + "Frequency");
  const amount = fields.amount(category + "Amount");
  return {
    ...previous,
    ...scheduledFields(fields, category, previous),
    frequency, amount, monthlyAmount: monthlyFrom(frequency, amount),
  };
}

function readLiability(fields: EntryFields, previous?: Liability): Liability {
  const frequency = fields.text("liabilityPaymentFrequency");
  const originalPayment = fields.amount("liabilityPaymentAmount");
  return {
    ...previous,
    ...scheduledFields(fields, "liability", previous),
    value: fields.amount("liabilityValue"),
    rateEnd: fields.optionalText("liabilityRateEnd", previous?.rateEnd) || null,
    interest: fields.amount("liabilityInterest"),
    originalPayment, frequency, monthlyPayment: monthlyFrom(frequency, originalPayment),
  };
}

function saveFinancialEntry(form: HTMLFormElement, category: IconCategory, index?: number) {
  const editing = index !== undefined;
  const fields = financialFields(form, editing);
  function commit<T extends Asset | CashFlow | Liability>(entries: T[], build: (previous?: T) => T) {
    const existing = editing ? entries[index] : undefined;
    if (editing && !existing) return;
    const next = build(existing);
    if (category === "asset" && existing && "assetKey" in existing && existing.assetKey) {
      const key = existing.assetKey;
      const linked = assets.find(a => a.guarantee?.balanceTo === key || a.guarantee?.depositTo === key);
      if (linked && !maturityTarget(linked, key, [next as Asset])) {
        showAlert("Change the maturity instructions pointing to this account before changing its term or start date.");
        return;
      }
    }
    const labelsOnly = existing && Object.keys(next).every(key =>
      key === "name" || key === "portfolioIcon" || key === "assetKey" || next[key] === existing[key] ||
      (key === "guarantee" && JSON.stringify(next[key]) === JSON.stringify(existing[key])));
    if (existing) {
      Object.assign(existing, next);
      closeModal();
    } else {
      entries.push(next);
      form.reset();
    }
    refreshFinancialViews(category, labelsOnly);
  }
  switch (category) {
    case "asset": return commit(assets, old => readAsset(fields, old));
    case "income": return commit(incomes, old => readCashFlow(fields, "income", old));
    case "expense": return commit(expenses, old => readCashFlow(fields, "expense", old));
    case "liability": return commit(liabilities, old => readLiability(fields, old));
  }
}
