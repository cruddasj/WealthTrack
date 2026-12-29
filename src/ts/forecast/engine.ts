interface ForecastInputs {
  labels: Date[];
  selected: Asset[];
  events: ScenarioEvent[];
  cashFlows: Pick<Profile, "incomes" | "expenses" | "liabilities"> | null;
  currentBaseline: number;
  includeBreakdown: boolean;
}

interface ForecastResult {
  labels: Date[];
  low: number[];
  base: number[];
  high: number[];
  currentBaseline: number;
  minSeriesValue: number;
  assetDetails?: ReturnType<typeof projectPortfolio>["details"];
}

// The engine never publishes results. Passive-income, snapshot and fixed-range
// projections must not replace the full forecast used by the other cards.
function buildForecastScenarios(
  yearsOverride: number | null = null,
  { passiveOnly = false, includeBreakdown = false } = {},
): ForecastResult {
  return projectForecast({
    labels: yearsOverride > 0 ? getForecastLabels(yearsOverride) : getGoalLabels(),
    selected: passiveOnly ? assets.filter(a => a.includeInPassive !== false) : assets,
    events: scenarioEventsEnabled ? simEvents : [],
    cashFlows: passiveOnly ? null : { incomes, expenses, liabilities },
    currentBaseline: passiveOnly ? calculatePassiveWorth() : calculateNetWorth(),
    includeBreakdown,
  });
}

function projectForecast(inputs: ForecastInputs): ForecastResult {
  const { labels, selected, events, cashFlows, currentBaseline, includeBreakdown } = inputs;
  const times = labels.map(Number);
  const { totals, transfers, details } = projectPortfolio(
    selected, times, events, SCENARIO_KEYS, includeBreakdown,
  );

  if (cashFlows) {
    const { incomes, expenses, liabilities } = cashFlows;
    const now = Date.now();
    const flows = times.map(() => 0);
    for (const item of incomes) {
      scheduledAmounts(item, item.amount, times, now).forEach((amount, i) => { flows[i] += amount; });
    }
    for (const item of expenses) {
      scheduledAmounts(item, item.amount, times, now).forEach((amount, i) => { flows[i] -= amount; });
    }

    for (const loan of liabilities) {
      const start = getStartDate(loan);
      let active = start <= now;
      let month = Forecast.elapsedMonths(start, now);
      let balance = active ? calculateCurrentLiability(loan, now) : loan.value;
      const outstanding = times.map((time, i) => {
        if (!active && time < start) return 0;
        if (active && i > 0 && balance > 0) {
          const step = Forecast.loanMonth(loan, balance, ++month);
          balance = step.balance;
          transfers[i] += step.payment;
        }
        active = true;
        return -balance;
      });
      if (includeBreakdown) {
        details.push({
          get name() { return loan.name || "Liability"; }, isLiability: true,
          base: outstanding, low: outstanding, high: outstanding,
        });
      }
      for (const key of SCENARIO_KEYS) {
        outstanding.forEach((value, i) => { totals[key][i] += value; });
      }
    }

    // With income recorded, use the remaining cash, not gross income plus
    // the investments and principal repayments already funded by that cash.
    const trackIncome = incomes.some(item => item.amount > 0 && DEPOSIT_MONTH_STEPS[item.frequency]);
    let running = 0;
    const cash = flows.map((amount, i) => {
      running += amount - (trackIncome ? transfers[i] : 0);
      return running;
    });
    for (const key of SCENARIO_KEYS) {
      cash.forEach((value, i) => { totals[key][i] += value; });
    }
    if (includeBreakdown && cash.some(value => value !== 0)) {
      details.push({
        id: "__cashflow_surplus__", name: "Cumulative cash balance",
        base: cash, low: cash, high: cash, isIncomeSurplus: true,
      });
    }
  }

  return {
    labels, ...totals, currentBaseline,
    minSeriesValue: Math.min(...totals.base, ...totals.low, ...totals.high),
    ...(includeBreakdown ? { assetDetails: details } : {}),
  };
}
