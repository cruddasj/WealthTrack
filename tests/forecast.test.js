const app = require('../src/js/app.js');
const Forecast = require('../src/js/forecast.js');

const jan = new Date(2024, 0, 1).getTime();
const holding = { name: 'Fund', value: 10000, return: 12, dateAdded: jan, startDate: jan };
const monthly = { dateAdded: jan, frequency: 'monthly' };

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(jan);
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
