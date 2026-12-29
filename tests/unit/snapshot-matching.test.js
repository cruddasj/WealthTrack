/** @jest-environment jsdom */
const { compareBalances, balanceChanges } = require('../../src/js/app.js');

test('both comparison views follow a renamed holding', () => {
  const before = [{ name: 'Original', assetKey: 'abc', value: 20000 }];
  const after = [{ name: 'Renamed', assetKey: 'ABC', value: 21000 }];
  expect(compareBalances(before, after).changes).toMatchObject([
    { name: 'Renamed', valueDiff: 1000, shareDiff: 0 },
  ]);
  expect(balanceChanges(before, after, 'asset')).toMatchObject([{ name: 'Renamed', amount: 1000 }]);
});

test('different keys with the same name remain distinct', () => {
  const fund = { name: 'Fund', value: 100, assetKey: 'a' };
  const other = { ...fund, assetKey: 'b' };
  expect(compareBalances([fund], [other]).changes.map(row => row.valueDiff)).toEqual([-100, 100]);
  const result = compareBalances([fund, other], [other, { ...fund, value: 200 }]);
  expect(result.comparisonTotal).toBe(300);
  expect(result.changes.map(row => row.valueDiff)).toEqual([100, 0]);
});

test('legacy snapshots aggregate by name, and debt reductions increase net worth', () => {
  const item = { name: 'Loan', value: 100 };
  expect(compareBalances([item, item], [{ ...item, assetKey: 'a' }]).changes).toMatchObject([
    { valueDiff: -100 },
  ]);
  expect(balanceChanges([item], undefined, 'liability')).toMatchObject([{ amount: 100 }]);
});
