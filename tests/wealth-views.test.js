/** @jest-environment jsdom */
const app = require('../src/js/app.js');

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

test('monthly changes use the latest net worth and skip gaps and asset-only snapshots', () => {
  const timeline = app.snapshotTimeline([
    { date: '2026-01-30', netWorth: 105 }, { date: '2025-12-15', netWorth: 100 },
    { date: '2026-01-05', netWorth: 101 }, { date: '2026-02-15', value: 150 },
    { date: '2026-03-15', netWorth: 90 }, { date: '2026-04-15', netWorth: 85 },
    { date: '2026-05-15', netWorth: 85 },
  ]);
  expect(timeline.map(row => row.index)).toEqual([1, 2, 0, 3, 4, 5, 6]);
  const year = app.snapshotYear(timeline, 2026);
  expect(year.months.slice(0, 5)).toEqual([5, null, null, -5, 0]);
  expect(year).toMatchObject({ first: -1, last: 4, opening: 100, change: -15 });
  expect(app.snapshotYear(timeline, 2025).change).toBeNull();
});
