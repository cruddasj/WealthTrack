const app = require('../../src/js/app.js');
const Forecast = require('../../src/js/forecast.js');

const jan = new Date(2024, 0, 1).getTime();
const holding = { name: 'Fund', value: 10000, return: 12, dateAdded: jan, startDate: jan };
const monthly = { dateAdded: jan, frequency: 'monthly' };

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(jan);
  app.setGoalTargetDate(null);
  app.setTaxSettings({ band: "basic" });
  app.setAssets([]);
  app.setIncomes([]);
  app.setExpenses([]);
  app.setLiabilities([]);
  app.setSimEvents([]);
  app.setScenarioEventsEnabled(true);
  app.invalidateTaxCache();
});

afterEach(() => jest.useRealTimers());

test.each([-100, -25, 0, 0.00001, 5, 12])('annual return of %s%% is preserved over ten years', rate => {
  app.setAssets([{ ...holding, return: rate }]);
  const { base } = app.buildForecastScenarios(10);
  expect(base[12]).toBeCloseTo(10000 * (1 + rate / 100), 7);
  expect(base[120]).toBeCloseTo(10000 * (1 + rate / 100) ** 10, 7);
});

test('low, central and high returns compound after the annual fee', () => {
  app.setAssets([{ ...holding, lowGrowth: 0, highGrowth: 16, annualFeeRate: 1 }]);
  const forecast = app.buildForecastScenarios(1);
  expect(forecast.low[12]).toBeCloseTo(9900, 8);
  expect(forecast.base[12]).toBeCloseTo(11100, 8);
  expect(forecast.high[12]).toBeCloseTo(11500, 8);
});

test.each([['monthly', 12], ['quarterly', 4], ['yearly', 1]])(
  '%s deposits match the future value of an ordinary annuity', (frequency, periods) => {
    app.setAssets([{ ...holding, frequency, originalDeposit: 100 }]);
    const { base } = app.buildForecastScenarios(3);
    const r = 1.12 ** (1 / periods) - 1;
    const annuity = 100 * (1.12 ** 3 - 1) / r;
    expect(base[12 / periods - 1]).toBeCloseTo(10000 * 1.12 ** ((12 / periods - 1) / 12), 7);
    expect(base[36]).toBeCloseTo(10000 * 1.12 ** 3 + annuity, 7);
  });

test('opening the app in February keeps a January quarterly schedule and refreshes chart dates', () => {
  app.setAssets([{ ...holding, return: 0, frequency: 'quarterly', originalDeposit: 100 }]);
  expect(app.buildForecastScenarios(1).base[2]).toBe(10000);
  jest.setSystemTime(new Date(2024, 1, 2));
  const { labels, base } = app.buildForecastScenarios(1);
  expect(labels[0].getMonth()).toBe(1);
  expect(base.slice(0, 3)).toEqual([10000, 10000, 10100]);
});

test('stress and main forecasts start a future holding on the same date', () => {
  const start = new Date(2024, 6, 1).getTime();
  app.setAssets([{ ...holding, startDate: start }]);
  app.setGoalValue(11200);
  const forecast = app.buildForecastScenarios(2);
  expect(forecast.base[5]).toBe(0);
  expect(forecast.base[6]).toBe(10000);
  expect(app.forecastGoalDate().hitDate).toEqual(forecast.labels[18]);
});

test('a portfolio shock cannot revalue later deposits', () => {
  app.setAssets([{ ...holding, return: 0, frequency: 'monthly', originalDeposit: 100 }]);
  app.setSimEvents([{ date: jan, amount: -10, isPercent: true }]);
  expect(app.buildForecastScenarios(1).base[12]).toBe(10200);
});

test('asset-specific events compound from the event month', () => {
  app.setAssets([holding]);
  app.setSimEvents([{ assetId: jan, date: new Date(2024, 6, 1).getTime(), amount: 500 }]);
  expect(app.buildForecastScenarios(1).base[12]).toBeCloseTo(11200 + 500 * Math.sqrt(1.12), 8);
});

test('salary-funded transfers and repayments cannot create wealth twice', () => {
  app.setAssets([{ ...holding, ...monthly, return: 0, originalDeposit: 200 }]);
  app.setIncomes([{ ...monthly, amount: 1000 }]);
  app.setExpenses([{ ...monthly, amount: 300 }]);
  app.setLiabilities([{ ...monthly, value: 150, interest: 0, originalPayment: 100 }]);
  const forecast = app.buildForecastScenarios(1, { includeBreakdown: true });
  const cash = forecast.assetDetails.find(row => row.isIncomeSurplus).base;
  expect(cash.slice(0, 4)).toEqual([0, 400, 850, 1350]);
  forecast.base.forEach((value, month) => expect(value).toBe(9850 + month * 700));
});

test('employer deposits do not reduce take-home cash', () => {
  app.setAssets([{ ...holding, ...monthly, return: 0, originalDeposit: 200, excludeNetCashflow: true }]);
  app.setIncomes([{ ...monthly, amount: 1000 }]);
  expect(app.buildForecastScenarios(1).base[1]).toBe(11200);
});

test('nominal loan interest accrues monthly with repayments only when due', () => {
  const loan = { value: 1000, interest: 12, originalPayment: 300, frequency: 'quarterly' };
  expect(app.liabilityBalanceAfterMonths(loan, 2)).toBeCloseTo(1020.1, 9);
  expect(app.liabilityBalanceAfterMonths(loan, 6)).toBeCloseTo(1000 * 1.01 ** 6 - 300 * (1.01 ** 3 + 1), 9);
  expect(app.liabilityBalanceAfterMonths(loan, 12)).toBe(0);
  expect(Forecast.elapsedMonths(new Date(2024, 0, 31), new Date(2024, 1, 29))).toBe(1);
});

test.each([1, 12, 52, 365])('calculator keeps 12 monthly deposits for %i crediting periods per year', m => {
  expect(Forecast.calculateFutureValueFreq(1000, 100, 0, 1, m)).toBe(2200);
  // Independent check by accumulating every payment for its remaining time.
  const payments = Array.from({ length: 12 }, (_, i) => 100 * (1 + 0.05 / m) ** (m * i / 12));
  const expected = 1000 * (1 + 0.05 / m) ** m + payments.reduce((a, b) => a + b);
  expect(Forecast.calculateFutureValueFreq(1000, 100, 5, 1, m)).toBeCloseTo(expected, 8);
});

test('passive growth agrees on calendar anniversaries including leap years', () => {
  const end = new Date(2025, 0, 1).getTime();
  expect(app.applyPassiveGrowth(10000, jan, end, 12)).toBeCloseTo(11200, 8);
});

test('a zero-term calculation returns the principal', () => {
  expect(Forecast.calculateFutureValueFreq(500, 100, 5, 0, 12)).toBe(500);
});

test('month-end forecasts still include twelve closing contributions', () => {
  jest.setSystemTime(new Date(2024, 1, 29, 12));
  app.setAssets([{ ...holding, ...monthly, return: 0, originalDeposit: 100 }]);
  expect(app.buildForecastScenarios(1).base[12]).toBe(11200);
});

test('the savings allowance is not shared with rental profits', () => {
  app.setTaxSettings({ band: 'basic', incomeAllowance: 1000 });
  app.setAssets([
    { ...holding, return: 5, taxTreatment: 'income' },
    { ...holding, dateAdded: jan + 1, return: 5, taxTreatment: 'rental-profit' },
  ]);
  const { detailMap } = app.computeAssetTaxDetails();
  expect(detailMap.get(jan).base.annualTax).toBe(0);
  expect(detailMap.get(jan + 1).base.annualTax).toBe(100);
});

test.each([['basic', 107.5, 180], ['higher', 357.5, 240], ['additional', 393.5, 240]])(
  '2026/27 %s investment tax and fee-inclusive net amounts', (band, dividends, gains) => {
    app.setTaxSettings({ band, dividendAllowance: 500, capitalAllowance: 3000 });
    app.setAssets([
      { ...holding, return: 15, taxTreatment: 'dividend', annualFeeRate: 1, annualFeeCap: 60 },
      { ...holding, dateAdded: jan + 1, return: 40, taxTreatment: 'capital-gains' },
    ]);
    const { detailMap } = app.computeAssetTaxDetails();
    const dividend = detailMap.get(jan).base;
    expect(dividend.annualTax).toBeCloseTo(dividends, 2);
    expect(dividend.annualNet).toBeCloseTo(1500 - dividends - 60, 2);
    expect(dividend.annualNet).toBeCloseTo(10000 * dividend.netRate / 100, 2);
    expect(detailMap.get(jan + 1).base.annualTax).toBeCloseTo(gains, 2);
  });

test('stress runs cannot count events after the target year', () => {
  app.setGoalTargetDate(new Date(2024, 11, 31).getTime());
  app.setGoalValue(10500);
  app.setAssets([{ ...holding, return: 0 }]);
  const event = { date: new Date(2025, 0, 1).getTime(), amount: 1000 };
  expect(app.forecastGoalDate([event]).hitDate).toBeNull();
  const labels = app.buildForecastScenarios().labels;
  expect(labels.at(-1).getFullYear()).toBe(2024);
  expect(labels).toHaveLength(13);
});

test('a late-month milestone still uses twelve months of growth', () => {
  jest.setSystemTime(new Date(2024, 0, 28));
  document.body.innerHTML = '<div id="forecastRecommendationsBody"></div>';
  app.setAssets([holding]);
  const { labels, low, base, high } = app.buildForecastScenarios(1);
  app.updateForecastRecommendationsCard(labels, low, base, high);
  expect(document.body.textContent).toContain('Average across scenarios: £11,200.00');
});

test('the deadline includes the December payment, without an extra year of shocks', () => {
  app.setGoalTargetDate(new Date(2024, 11, 31).getTime());
  app.setAssets([{ ...holding, ...monthly, return: 0, originalDeposit: 100 }]);
  const { labels, base } = app.buildForecastScenarios();
  expect(base.at(-1)).toBe(11200);
  const random = jest.spyOn(Math, 'random').mockReturnValue(0.1);
  const events = app.generateRandomEvents(labels);
  random.mockRestore();
  expect(events).toHaveLength(1);
  expect(events[0].date).toBeGreaterThan(jan);
  expect(events[0].date).toBeLessThanOrEqual(Number(labels.at(-1)));
});

test('a required price cannot round below the profit target', () => {
  expect(app.minimumSalePrice(100 + 1 / 3)).toBe('100.34');
  expect(app.minimumSalePrice(100 * 1.1)).toBe('110.00');
});

test('an even number of successful runs uses both central dates', () => {
  app.setGoalTargetDate(new Date(2024, 11, 31).getTime());
  app.setGoalValue(10450);
  app.setAssets([{ ...holding, ...monthly, return: 0, originalDeposit: 100 }]);
  // Three positive February shocks followed by three runs without shocks.
  const random = jest.spyOn(Math, 'random').mockReturnValue(0.9);
  for (let i = 0; i < 3; i++) {
    random.mockReturnValueOnce(0.1).mockReturnValueOnce(0)
      .mockReturnValueOnce(0.5).mockReturnValueOnce(0);
  }
  const result = app.runStressTest(6, 'base', [jan]);
  random.mockRestore();
  expect(result.earliest).toEqual(new Date(2024, 1, 1));
  expect(result.latest).toEqual(new Date(2024, 5, 1));
  expect(result.sample).toEqual({ hitDate: result.latest, events: [] });
  expect(Number(result.median)).toBe((Number(result.earliest) + Number(result.latest)) / 2);
});

test('misses count in the success rate without replacing the suggested run', () => {
  app.setGoalTargetDate(new Date(2024, 11, 31).getTime());
  app.setGoalValue(10450);
  app.setAssets([{ ...holding, return: 0 }]);
  const random = jest.spyOn(Math, 'random').mockReturnValue(0.9)
    .mockReturnValueOnce(0.9)
    .mockReturnValueOnce(0.1).mockReturnValueOnce(0)
    .mockReturnValueOnce(0.5).mockReturnValueOnce(0);
  const result = app.runStressTest(1, 'base', [jan]);
  random.mockRestore();
  expect(result).toMatchObject({ runs: 5, successes: 1, pct: 20, latest: new Date(2024, 1, 1) });
  expect(result.sample.hitDate).toEqual(result.latest);
  expect(result.sample.events).toHaveLength(1);
});

test('a February event keeps a 31 January investment on its original growth schedule', () => {
  const start = new Date(2025, 0, 31).getTime();
  const end = new Date(2026, 0, 31).getTime();
  const asset = { ...holding, startDate: start, dateAdded: start, value: 10000, return: 12 };
  app.setAssets([asset]);
  app.invalidateTaxCache();
  const events = new Map([[start, [
    { date: new Date(2025, 1, 28).getTime(), amount: 10, isPercent: true },
  ]]]);
  expect(app.calculatePassiveAssetValueAt(asset, end, events, start)).toBeCloseTo(12320, 8);
});

test('the breakdown reconciles to net worth including debt, cash and one-off events', () => {
  app.setAssets([holding]);
  app.setLiabilities([{ ...monthly, name: 'Loan', value: 5000, interest: 12, originalPayment: 200 }]);
  app.setIncomes([{ ...monthly, amount: 500 }]);
  app.setSimEvents([{ date: jan, amount: -5, isPercent: true }]);
  const result = app.buildForecastScenarios(1, { includeBreakdown: true });
  for (const key of ['low', 'base', 'high']) {
    result[key].forEach((value, index) => {
      const total = result.assetDetails.reduce((sum, row) => sum + row[key][index], 0);
      expect(total).toBeCloseTo(value, 8);
    });
  }
  expect(result.base[1]).toBeCloseTo(10000 * 1.12 ** (1 / 12) - 500 - 4850 + 300, 8);
});

test('a funded account starting at zero still pays percentage fees', () => {
  app.setAssets([{ ...holding, value: 0, return: 1, annualFeeRate: 1,
    frequency: 'monthly', originalDeposit: 100 }]);
  expect(app.buildForecastScenarios(1).base[12]).toBeCloseTo(1200, 8);
});

test('future holdings use their opening fee cap and only unused allowances', () => {
  const july = new Date(2024, 6, 1).getTime();
  const future = { ...holding, dateAdded: jan + 1, startDate: july,
    return: 10, taxTreatment: 'income', annualFeeRate: 2, annualFeeCap: 50 };
  app.setAssets([future, { ...holding, return: 8, taxTreatment: 'income' }]);
  const tax = app.computeAssetTaxDetails();
  expect(tax.totals.base.income.total).toBe(800);
  const result = app.buildForecastScenarios(2, { includeBreakdown: true });
  // £1,000 return less £160 tax on £800 and a capped £50 fee.
  expect(result.assetDetails[0].base[18]).toBeCloseTo(10790, 8);
  expect(result.assetDetails[1].base[12]).toBeCloseTo(10800, 8);
  expect(app.calculatePassiveAssetValueAt(future, new Date(2025, 6, 1).getTime(),
    new Map(), jan)).toBeCloseTo(10790, 8);
});

test('a summer month opening is the same boundary for holdings, events and forecasts', () => {
  const july = new Date(2024, 6, 1).getTime();
  expect(app.toTimestamp('2024-07-01')).toBe(july);
  app.setAssets([{ ...holding, startDate: '2024-07-01', return: 0 }]);
  app.setSimEvents([{ assetId: jan, date: '2024-07-01', amount: 100 }]);
  app.normalizeData();
  expect(app.buildForecastScenarios(1).base[6]).toBe(10100);
});

test('the cash-flow average caps the final repayment including interest', () => {
  const loan = { frequency: 'quarterly', originalPayment: 900, interest: 12 };
  expect(Forecast.averageRepayment(loan, 100, 1)).toBeCloseTo(100 * 1.01 ** 2 / 3, 9);
  expect(Forecast.averageRepayment(loan, 1000, 0)).toBe(300);
  expect(Forecast.averageRepayment({ monthlyPayment: 100 }, 42, 4)).toBe(42);
});

test('future groups share the remaining allowance and refresh on their start day', () => {
  const july = new Date(2024, 6, 1).getTime();
  app.setAssets([1, 2].map(n => ({
    ...holding, dateAdded: jan + n, startDate: july, taxTreatment: 'income', return: 10,
  })));
  const before = app.computeAssetTaxDetails();
  expect(before.totals.base.income.taxDue).toBe(0);
  for (const detail of before.projected.values()) expect(detail.base.annualTax).toBe(100);
  jest.setSystemTime(july);
  expect(app.computeAssetTaxDetails().totals.base.income.taxDue).toBe(200);
});

test('legacy UTC midnight selections stay on the first of the local month', () => {
  const july = Date.UTC(2024, 6, 1);
  app.setAssets([{ ...holding, startDate: july, return: 0 }]);
  app.setSimEvents([{ date: july, amount: 100 }]);
  app.normalizeData();
  expect(app.buildForecastScenarios(1).base[6]).toBe(10100);
});

test('a zero opening balance does not exempt future rental profits from tax', () => {
  app.setAssets([{ ...holding, value: 0, taxTreatment: 'rental-profit', return: 10,
    frequency: 'yearly', originalDeposit: 1000, depositLimit: 1, cashAtMaturity: false }]);
  expect(app.buildForecastScenarios(2).base[24]).toBeCloseTo(1080, 8);
});

test.each([0, 12])('a binding annual fee cap stays fixed in pounds across years at %i%%', rate => {
  const asset = { ...holding, return: rate, annualFeeRate: 2, annualFeeCap: 50 };
  app.setAssets([asset]);
  const result = app.buildForecastScenarios(3);
  let expected = asset.value;
  for (let year = 1; year <= 3; year++) {
    expected = expected * (1 + rate / 100) - 50;
    expect(result.base[12 * year]).toBeCloseTo(expected, 7);
    const end = new Date(2024 + year, 0, 1).getTime();
    expect(app.calculatePassiveAssetValueAt(asset, end, new Map(), jan)).toBeCloseTo(expected, 7);
  }
  const detail = app.computeAssetTaxDetails().projected.get(jan).base;
  expect(app.annualIncomeAtBalance(expected, detail)).toBeCloseTo(expected * rate / 100 - 50, 8);
});

test('fees switch back to the percentage when the balance falls below the cap', () => {
  app.setAssets([{ ...holding, return: 0, annualFeeRate: 2, annualFeeCap: 50 }]);
  app.setSimEvents([{ assetId: jan, date: new Date(2025, 0, 1).getTime(), amount: -8950 }]);
  expect(app.buildForecastScenarios(2).base[24]).toBeCloseTo(980, 7);
});

test.each([12, 0, -12])('snapshot progress separates %i%% growth from cash movements', rate => {
  const date = new Date(2024, 0, 16);
  jest.setSystemTime(date);
  app.setAssets([{ ...holding, ...monthly, originalDeposit: 1600, return: rate }]);
  app.setSimEvents([{ date: new Date(2024, 2, 1).getTime(), amount: 3000 }]);
  const scenarios = app.buildForecastScenarios(1, { includeBreakdown: true });
  const snapshot = JSON.parse(JSON.stringify({
    date, netWorth: 10000, forecast: app.getSnapshotForecastSeries(scenarios),
  }));
  app.setAssets([]);
  app.setSimEvents([]);
  const factor = (1 + rate / 100) ** (1 / 12);
  const feb = 10000 * factor + 1600;
  const value = (month, day) => Forecast.snapshotAt(snapshot, new Date(2024, month, day)).value;
  expect(value(0, 16)).toBe(10000);
  expect(value(0, 24)).toBeCloseTo(10000 + 5000 * (factor - 1), 7);
  expect(value(1, 1)).toBeCloseTo(feb, 7);
  expect(value(1, 15)).toBeCloseTo(feb * (1 + (factor - 1) * 14 / 29), 7);
  expect(value(2, 1)).toBeCloseTo(feb * factor + 1600 + 3000, 7);
});

test('legacy totals use the last available point without changing the saved data', () => {
  const date = new Date(2024, 0, 16);
  const feb = new Date(2024, 1, 1);
  const snapshot = { date, expectedForecast: [
    { date: new Date(2024, 2, 1), value: 14600 },
    { date: feb, value: 11600 },
    { date: new Date(jan), value: 10000 },
  ] };
  const original = JSON.stringify(snapshot);
  expect(Forecast.snapshotAt(snapshot, new Date(jan))).toBeNull();
  expect(Forecast.snapshotAt(snapshot, new Date(2024, 0, 24))).toEqual({ date, value: 10000, legacy: true });
  expect(Forecast.snapshotAt(snapshot, new Date(2024, 1, 15))).toEqual({ date: feb, value: 11600, legacy: true });
  expect(JSON.stringify(snapshot)).toBe(original);
});

test('a December closing point is available on the last day and expires the next day', () => {
  const date = new Date(2024, 11, 31, 23, 59, 59, 999);
  const snapshot = { date: new Date(jan), forecast: [{ date, value: 900 }] };
  expect(Forecast.snapshotAt(snapshot, new Date(2024, 11, 31))).toEqual({ date, value: 900 });
  expect(Forecast.snapshotAt(snapshot, new Date(2025, 0, 1))).toMatchObject({ expired: true, value: 900 });
});

test.each([['monthly', 12], ['quarterly', 4], ['yearly', 1]])(
  '%s saver moves the final balance to cash once, including growth and the last payment',
  (frequency, depositLimit) => {
    app.setAssets([{ ...holding, lowGrowth: 0, highGrowth: 20, frequency, depositLimit, originalDeposit: 100 }]);
    const forecast = app.buildForecastScenarios(2, { includeBreakdown: true });
    const [saver, cash] = forecast.assetDetails;
    expect(cash.isMaturedCash).toBe(true);
    for (const [key, rate] of [['low', 0], ['base', 0.12], ['high', 0.20]]) {
      const interest = (1 + rate) ** (1 / depositLimit) - 1;
      const expected = 10000 * (1 + rate) + 100 * (rate ? rate / interest : depositLimit);
      expect(cash[key][11]).toBe(0);
      expect(saver[key][11]).toBeGreaterThan(0);
      expect(saver[key][12]).toBe(0);
      expect(cash[key][12]).toBeCloseTo(expected, 7);
      expect(forecast[key][12]).toBeCloseTo(expected, 7);
      expect(forecast[key][24]).toBeCloseTo(expected, 7);
    }
    const series = app.getSnapshotForecastSeries(forecast);
    expect(series[12].growth).toBeGreaterThan(0);
    expect(series[13].growth).toBe(0);
  });

test('already matured accounts retain their recorded balances as cash without replaying deposits', () => {
  jest.setSystemTime(new Date(2025, 0, 15));
  const saver = { ...holding, ...monthly, depositLimit: 12, originalDeposit: 100 };
  app.setAssets([saver, { ...saver, dateAdded: jan + 1, value: 2000 }]);
  const forecast = app.buildForecastScenarios(1, { includeBreakdown: true });
  expect(forecast.assetDetails.filter(row => row.isMaturedCash)).toHaveLength(1);
  expect(forecast.assetDetails.at(-1).base[0]).toBe(12000);
  expect(forecast.base[12]).toBe(12000);
});

test('income funds the last deposit once and the resulting cash earns no further return', () => {
  app.setAssets([{ ...holding, ...monthly, depositLimit: 1, originalDeposit: 100 }]);
  app.setIncomes([{ ...monthly, amount: 200 }]);
  const forecast = app.buildForecastScenarios(1);
  const openingWithGrowth = 10000 * 1.12 ** (1 / 12);
  expect(forecast.base[1]).toBeCloseTo(openingWithGrowth + 200, 7);
  expect(forecast.base[12]).toBeCloseTo(openingWithGrowth + 2400, 7);
});

test('a year-end goal includes the closing payment in matured cash', () => {
  app.setGoalTargetDate(new Date(2024, 11, 31).getTime());
  app.setAssets([{ ...holding, frequency: 'yearly', originalDeposit: 100, depositLimit: 1 }]);
  const forecast = app.buildForecastScenarios(null, { includeBreakdown: true });
  expect(forecast.assetDetails.at(-1).isMaturedCash).toBe(true);
  expect(forecast.assetDetails.at(-1).base.at(-1)).toBeCloseTo(11300, 7);
});

test('short ranges and passive-only projections leave the full goal dates intact', () => {
  app.setAssets([{ ...holding, includeInPassive: false }]);
  app.setGoalValue(12544);
  const full = app.refreshGoalForecast();
  const dates = app.getGoalAchievementDatesFromScenarios(full);
  expect(dates.base).toBe(full.labels[24].toISOString());
  for (const preview of [
    app.buildForecastScenarios(1, { includeBreakdown: true }),
    app.buildForecastScenarios(null, { passiveOnly: true }),
  ]) {
    expect(app.getGoalAchievementDatesFromScenarios(preview).base).toBeNull();
    expect(app.getCurrentGoalAchievementDates()).toEqual(dates);
  }
});

test('milestones only stretch when the high scenario supports the next target', () => {
  expect(app.calculateMilestone(200000, 225000, 250000)).toMatchObject({
    milestoneSource: 'rounded', milestoneTarget: 230000,
  });
  expect(app.calculateMilestone(160000, 215000, 300000)).toMatchObject({
    milestoneSource: 'stretch', milestoneTarget: 300000,
  });
});

test('inflation uses elapsed months in both directions', () => {
  const values = app.inflationValues(1100, 0.21, 6);
  expect(values.present).toBeCloseTo(1000);
  expect(values.future).toBeCloseTo(1210);
});

const saver = { ...holding, lowGrowth: 2, return: 3, highGrowth: 4,
  guarantee: { rate: 5, until: '2024-12-31' } };

test('fixed returns agree across scenarios, snapshots and passive income before reverting', () => {
  app.setAssets([saver]);
  const forecast = app.buildForecastScenarios(2, { includeBreakdown: true });
  for (const [key, factor] of Object.entries({ low: 1.02, base: 1.03, high: 1.04 })) {
    expect(forecast[key][12]).toBeCloseTo(10500, 8);
    expect(forecast[key][24]).toBeCloseTo(10500 * factor, 8);
    const series = app.getSnapshotForecastSeries(forecast, key);
    for (const i of [12, 13]) {
      expect(series[i].growth).toBeCloseTo(series[i].value - series[i - 1].value, 8);
    }
  }
  const value = app.calculatePassiveAssetValueAt(saver, +new Date(2026, 0, 1), new Map(), jan);
  expect(value).toBeCloseTo(10500 * 1.03, 8);
  jest.setSystemTime(new Date(2025, 0, 1));
  expect(app.computeAssetTaxDetails().projected.get(jan).base.netRate).toBeCloseTo(3);
  expect(app.buildForecastScenarios(1).high[12]).toBeCloseTo(10400, 8);
});

test('a mid-month expiry splits compounding and keeps a zero guarantee distinct from no guarantee', () => {
  const asset = { ...saver, guarantee: { rate: 0, until: '2024-01-15' } };
  app.setAssets([asset]);
  const feb = +new Date(2024, 1, 1);
  const expected = 10000 * 1.03 ** (16 / 31 / 12);
  expect(app.buildForecastScenarios(1).base[1]).toBeCloseTo(expected, 8);
  expect(app.calculatePassiveAssetValueAt(asset, feb, new Map(), jan)).toBeCloseTo(expected, 8);
});

test('a guaranteed saver keeps earning until expiry after the final deposit', () => {
  app.setAssets([{ ...saver, ...monthly, originalDeposit: 100, depositLimit: 1, cashAtMaturity: true }]);
  const forecast = app.buildForecastScenarios(2, { includeBreakdown: true });
  expect(forecast.base[1]).toBeCloseTo(10000 * 1.05 ** (1 / 12) + 100, 8);
  expect(forecast.high[24]).toBeCloseTo(10500 + 100 * 1.05 ** (11 / 12), 8);
  expect(forecast.assetDetails[0].base[11]).toBeGreaterThan(0);
  expect(forecast.assetDetails[0].base[12]).toBe(0);
});

test('cash without deposits stops growth at mid-month expiry', () => {
  app.setAssets([{ ...saver, guarantee: { rate: 5, until: '2024-01-15', cash: true } }]);
  const forecast = app.buildForecastScenarios(1);
  expect(forecast.low[12]).toBeCloseTo(10000 * 1.05 ** (15 / 31 / 12), 8);
  expect(forecast.high[12]).toBe(forecast.low[12]);
});

test('random stress events respect the term while explicit events still apply', () => {
  app.setAssets([saver]);
  app.setSimEvents([{ assetId: jan, date: +new Date(2024, 6, 1), amount: 500 }]);
  const forecast = app.buildForecastScenarios(2);
  expect(forecast.base[12]).toBeCloseTo(10500 + 500 * Math.sqrt(1.05), 8);
  const random = jest.spyOn(Math, 'random').mockReturnValue(0.001);
  try {
    const shocks = app.generateRandomEvents(forecast.labels);
    expect(shocks.length).toBeGreaterThan(0);
    expect(shocks.every(event => event.date >= +new Date(2025, 0, 1))).toBe(true);
  } finally {
    random.mockRestore();
  }
});

test('fixed and subsequent rates both account for tax and fees', () => {
  app.setAssets([{ ...saver, taxTreatment: 'rental-profit', annualFeeRate: 1 }]);
  const forecast = app.buildForecastScenarios(2);
  expect(forecast.base[12]).toBeCloseTo(10300, 8);
  expect(forecast.base[24]).toBeCloseTo(10300 * 1.014, 8);
});

test.each([
  ['2027-01-01', 'monthly', '12', '2027-12-31'],
  ['2027-01-01', 'quarterly', '4', '2027-12-31'],
  ['2027-01-01', 'yearly', '2', '2028-12-31'],
  ['2023-03-01', 'yearly', '1', '2024-02-29'],
  ['2027-03-15', 'monthly', '6', '2027-09-14'],
  ['2027-01-01', 'none', '12', ''],
  ['2027-01-01', 'monthly', '', ''],
  ['2027-01-01', 'monthly', '9007199254740991', ''],
])('scheduled guarantee from %s with %s deposits × %s', (start, frequency, count, end) => {
  expect(app.scheduledGuaranteeEnd(start, frequency, count)).toBe(end);
});

test.each([0, 4.5])('open-ended %s%% applies to all scenarios, snapshots and passive income', rate => {
  const account = { ...saver, guarantee: { rate, until: null } };
  app.setAssets([account]);
  const forecast = app.buildForecastScenarios(30, { includeBreakdown: true });
  const expected = 10000 * (1 + rate / 100) ** 30;
  for (const scenario of ['low', 'base', 'high']) {
    expect(forecast[scenario][360]).toBeCloseTo(expected, 6);
    expect(forecast.assetDetails[0].grossRates[scenario]).toBe(rate);
    const series = app.getSnapshotForecastSeries(forecast, scenario);
    expect(series[360].growth).toBeCloseTo(expected - series[359].value, 6);
  }
  expect(app.calculatePassiveAssetValueAt(account, +new Date(2054, 0, 1), new Map(), jan)).toBeCloseTo(expected, 6);
});

test.each([
  [2026, 11, 31, 365], [2024, 1, 29, 366], [2027, 1, 28, 365],
  [2027, 2, 31, 365], [2027, 9, 31, 365], [2027, 3, 30, 365],
])('passive calendar counts local days in %i month index %i', (year, month, days, yearDays) => {
  const period = app.passivePeriod(jan, +new Date(year, month, 1));
  expect(period.dates).toHaveLength(days);
  expect(period.dates.at(-1)).toBe(+new Date(year, month, days));
  expect(period.yearDays).toBe(yearDays);
  expect(540 / period.monthlyDivisor).toBeCloseTo(540 * days / yearDays, 8);
});

test('passive income separates gross from tax and capped fees across selected assets', () => {
  const fixed = { ...saver, taxTreatment: 'rental-profit', annualFeeRate: 1, annualFeeCap: 50 };
  const variable = { ...holding, dateAdded: jan + 1, return: 3 };
  app.setAssets([fixed, variable]);
  const period = app.passivePeriod(jan, null);
  const estimate = gross => app.passiveIncomeBreakdown([fixed, variable], period, new Map(), gross);
  expect(estimate(true)).toMatchObject({ guaranteed: 500, projected: 300 });
  expect(estimate(false)).toMatchObject({ guaranteed: 350, projected: 300 });
  expect(period.monthlyDivisor).toBe(12);
  expect(app.passiveIncomeBreakdown([], period, new Map(), false).balance).toBe(0);
});

test('past month splits deferred, guaranteed and variable days even after expiry', () => {
  jest.setSystemTime(new Date(2025, 0, 1));
  const account = { ...saver, guarantee: { rate: 5, until: '2024-01-15' }, payoutAtMaturity: '2024-01-11' };
  app.setAssets([account]);
  app.computeAssetTaxDetails();
  const period = app.passivePeriod(jan, jan);
  const result = app.passiveIncomeBreakdown([account], period, new Map(), false);
  expect(result.deferred / period.monthlyDivisor).toBeCloseTo(500 * 10 / 366, 8);
  expect(result.guaranteed / period.monthlyDivisor).toBeCloseTo(500 * 5 / 366, 8);
  expect(result.projected / period.monthlyDivisor).toBeCloseTo(300 * 16 / 366, 8);
});

test('calendar respects start, one-off events and the last guaranteed day before cash', () => {
  const start = +new Date(2024, 0, 6);
  const account = { ...saver, startDate: start, explicitStartDate: start,
    guarantee: { rate: 5, until: '2024-01-20', cash: true } };
  app.setAssets([account]);
  const period = app.passivePeriod(jan, jan);
  const events = new Map([[jan, [{ amount: 10000, date: +new Date(2024, 0, 11) }]]]);
  const result = app.passiveIncomeBreakdown([account], period, events, true);
  expect(result.guaranteed / period.monthlyDivisor).toBeCloseTo((500 * 5 + 1000 * 10) / 366, 8);
  expect(result.projected).toBe(0);
});
