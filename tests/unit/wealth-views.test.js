/** @jest-environment jsdom */
const app = require('../../src/js/app.js');

test('goal view uses the first qualifying month of each path and leaves six months of context', () => {
  app.setGoalValue(100);
  const path = Array(24).fill(0);
  const jumps = [...path];
  jumps[3] = 105;
  jumps[7] = 120;
  expect(app.goalWindow([path, jumps, [100, ...path.slice(1)]])).toEqual({ hits: [-1, 3, 0], end: 9 });
  expect(app.goalWindow([path])).toEqual({ hits: [-1], end: 23 });
  expect(app.goalWindow([[0, 120]])).toEqual({ hits: [1], end: 1 });
  app.setGoalValue(0);
  expect(app.goalWindow([jumps])).toEqual({ hits: [-1], end: 23 });
});

test.each([
  ['SIPP', 'Pension'], ['Stocks & Shares ISA', 'Investing'], ['Cash ISA', 'Savings'],
  ['NS&I Premium Bonds', 'Bonds'], ['Current account', 'Cash'], ['House', 'Property'], ['Other', 'Bank'],
])('automatic icon for %s', (name, icon) => {
  expect(app.resolvePortfolioIcon(name, 'Auto')[0]).toBe(icon);
  expect(app.resolvePortfolioIcon(name, 'unknown')[0]).toBe(icon);
  expect(app.resolvePortfolioIcon(name, 'Property')[0]).toBe('Property');
});

test('changes bridge gaps and skip asset-only snapshots when net worth is available', () => {
  const timeline = app.snapshotTimeline([
    { date: '2026-01-30', netWorth: 105 }, { date: '2025-12-15', netWorth: 100 },
    { date: '2026-01-05', netWorth: 101 }, { date: '2026-02-15', value: 150 },
    { date: '2026-03-15', netWorth: 90 }, { date: '2026-04-15', netWorth: 85 },
    { date: '2026-05-15', netWorth: 85 },
  ]);
  expect(timeline.map(row => row.index)).toEqual([1, 2, 0, 3, 4, 5, 6]);
  const year = app.snapshotYear(timeline, 2026);
  expect(year.changes.map(item => item.delta)).toEqual([1, 4, -15, -5, 0]);
  expect(year).toMatchObject({ opening: 100, change: -15 });
  expect(app.snapshotYear(timeline, 2025).change).toBeNull();
});

test('old snapshots use the captured forecast opening, never later returns or gross assets', () => {
  const records = [
    { date: '2025-12-20', value: 150, forecast: [
      { date: '2025-12-01', value: 95 }, { date: '2026-01-01', value: 999 },
    ] },
    { date: '2026-01-15', value: 170, expectedForecast: [{ date: '2026-01-01', value: 100 }] },
    { date: '2026-02-10', value: 180, netWorth: 0, forecast: [{ date: '2026-02-01', value: 130 }] },
  ];
  const timeline = app.snapshotTimeline(records);
  expect(timeline.map(row => row.netWorth)).toEqual([95, 100, 0]);
  expect(records[0]).not.toHaveProperty('netWorth');
  const year = app.snapshotYear(timeline, 2026);
  expect(year.changes.map(item => item.delta)).toEqual([5, -100]);
  expect(year.change).toBe(-95);
});

test('when only assets are comparable use assets on both sides of the change', () => {
  const timeline = app.snapshotTimeline([
    { date: '2026-01-10', value: 150, forecast: [{ date: '2026-02-01', value: 90 }] },
    { date: '2026-02-10', value: 170, forecast: [{ date: '2026-01-01', value: 100 }] },
    { date: '2026-03-10', value: 180, netWorth: 80 },
  ]);
  expect(timeline.map(row => row.netWorth)).toEqual([null, null, 80]);
  const year = app.snapshotYear(timeline, 2026);
  expect(year.assetsOnly).toBe(true);
  expect(year.change).toBe(30);
  expect(year.changes.map(item => item.delta)).toEqual([20, 10]);
});

test('multiple captures in one month show the change between captures', () => {
  const year = app.snapshotYear(app.snapshotTimeline([
    { date: '2026-04-22', netWorth: -5 }, { date: '2026-04-02', netWorth: 20 },
  ]), 2026);
  expect(year.change).toBe(-25);
  expect(year.changes.map(item => item.delta)).toEqual([-25]);
});

test.each([
  ['asset', 'Car', 'Bank'],
  ['asset', 'Business', 'Bank'],
  ['income', 'Sales', 'Other'],
  ['expense', 'Car', 'Transport'],
  ['liability', 'Car', 'Loan'],
  ['expense', 'Car insurance', 'Insurance'],
  ['asset', 'Emergency fund', 'Savings'],
  ['asset', 'Global index fund', 'Investing'],
  ['asset', 'Shopping', 'Bank'],
  ['asset', 'Bills', 'Bank'],
  ['income', 'Rental income', 'Rent'],
  ['income', 'Bank interest', 'Interest'],
  ['income', 'Quarterly dividends', 'Dividends'],
  ['income', 'State pension', 'Pension'],
  ['income', 'Overtime pay', 'Bonus'],
  ['income', 'Freelance', 'Other'],
  ['expense', 'Mortgage payment', 'Bills'],
  ['liability', 'Mortgage', 'Mortgage'],
  ['liability', 'Student loan', 'Student loan'],
  ['liability', 'HMRC', 'Tax'],
])('%s suggests a suitable icon for %s', (category, name, expected) => {
  expect(app.resolvePortfolioIcon(name, 'Auto', category)[0]).toBe(expected);
  expect(app.resolvePortfolioIcon(name, 'unknown', category)[0]).toBe(expected);
});

test('manual overrides are restricted to the relevant category', () => {
  expect(app.resolvePortfolioIcon('Salary', 'Freelance', 'income')[0]).toBe('Salary');
  expect(app.resolvePortfolioIcon('Rent', 'Mortgage', 'expense')[0]).toBe('Rent');
  expect(app.resolvePortfolioIcon('SIPP', 'Shopping', 'asset')[0]).toBe('Pension');
  expect(app.resolvePortfolioIcon('SIPP', 'Bills', 'asset')[0]).toBe('Pension');
  expect(app.resolvePortfolioIcon('SIPP', 'Cash', 'asset')[0]).toBe('Cash');
  expect(app.resolvePortfolioIcon('Rent', 'Shopping', 'expense')[0]).toBe('Shopping');
  expect(app.resolvePortfolioIcon('Rent', 'Shopping', 'income')[0]).toBe('Rent');
});
