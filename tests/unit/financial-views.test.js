/** @jest-environment jsdom */
const app = require('../../src/js/app.js');

test('live totals, preview and snapshot use the same valuation instant', () => {
  const now = new Date(2026, 0, 1).getTime();
  const assets = [
    { name: 'Cash', assetKey: 'first', portfolioIcon: 'Wallet', value: 320, startDate: now },
    { name: 'Later', value: 500, startDate: now + 86400000 },
  ];
  const liabilities = [{ name: 'Loan', value: 50, startDate: now }];
  app.setAssets(assets);
  app.setLiabilities(liabilities);
  expect(app.profileWorth({ assets, liabilities }, now)).toBe(270);
  expect(app.calculateNetWorth(now)).toBe(270);
  expect(app.currentSnapshotBalances(now)).toMatchObject({
    value: 320, netWorth: 270,
    assets: [{ assetKey: 'first', portfolioIcon: 'Wallet', value: 320 }, { value: 0 }],
    liabilities: [{ name: 'Loan', value: 50 }],
  });
});

test.each(['income', 'expense'])('%s rows retain original action indices after sorting', category => {
  document.body.innerHTML = '<div class="overflow-x-auto"><table><tbody id="' + category + 'TableBody"></tbody></table></div>';
  const entries = ['Zulu', 'Alpha', 'Alpha'].map(name => ({ name, amount: 100, frequency: 'monthly' }));
  app.renderCashFlowTable(category, entries);
  const rows = [...document.querySelectorAll('tr')];
  expect(rows.map(row => row.dataset.index)).toEqual(['1', '2', '0']);
  expect(rows[0].textContent).toContain('£100.00 (monthly)');
  expect(rows[0].dataset.longPressAction).toBe('edit-' + category);
  expect(rows[1].querySelector('[data-action="delete-' + category + '"]').dataset.index).toBe('2');
  expect(entries[0].name).toBe('Zulu');
  app.renderCashFlowTable(category, []);
  expect(document.querySelector('.overflow-x-auto').hidden).toBe(true);
});
