import { test, expect, type Locator } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test.use({ viewport: { width: 320, height: 740 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Pension', dateAdded: Date.now(), value: 100, return: 5 },
      { name: 'AnUnusuallyLongInvestmentName', dateAdded: Date.now() - 1,
        value: 1234567, return: 5, lowGrowth: 2, highGrowth: 8 },
    ]));
  });
  await page.goto('/');
});

async function checkWidth(body: Locator) {
  expect(await body.evaluate(el => {
    const wrapper = el.closest('table')!.parentElement!;
    return wrapper.scrollWidth <= wrapper.clientWidth;
  })).toBe(true);
}

test('asset rows expand, sort and return to desktop columns', async ({ page }) => {
  await page.locator('[data-view="data-entry"]').tap();
  await expandCard(page, /^Assets$/);
  const body = page.locator('#assetTableBody');
  const row = body.locator('tr').first();
  const edit = row.locator('[data-action="edit-asset"]');
  await expect(row.locator('.row-amount')).toContainText('£1,234,567.00');
  await expect(edit).toBeHidden();
  await checkWidth(body);
  await row.locator('.row-name').tap();
  await expect(row.locator('.row-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(edit).toBeVisible();
  const cards = row.locator('.return-card');
  await expect(cards.locator('span')).toHaveText(['Low', 'Expected', 'High']);
  await expect(cards).toHaveText(['Low2%', 'Expected5%', 'High8%']);
  expect(await cards.evaluateAll(items => {
    const first = items[0].getBoundingClientRect();
    return items.every((item, i) => {
      const rect = item.getBoundingClientRect();
      return rect.left === first.left && rect.width === first.width &&
        (!i || rect.top > items[i - 1].getBoundingClientRect().bottom) &&
        getComputedStyle(item).backgroundColor === getComputedStyle(items[0]).backgroundColor;
    });
  })).toBe(true);
  for (const field of ['Start Date', 'Deposit', 'Tax Treatment']) {
    const cell = row.locator(`[data-field="${field}"]`);
    await expect(cell).toHaveCSS('flex-direction', 'column');
    await expect(cell).toHaveCSS('text-align', 'left');
  }
  await checkWidth(body);
  await row.locator('.row-toggle').tap();
  await expect(edit).toBeHidden();
  const sort = page.locator('.row-sort:visible select');
  await sort.focus();
  expect(await sort.evaluate(el => el.getBoundingClientRect().top -
    el.closest('table')!.parentElement!.getBoundingClientRect().top)).toBeGreaterThanOrEqual(4);
  await sort.selectOption('value');
  await expect(row).toContainText('Pension');
  await page.locator('.row-sort:visible button').tap();
  await expect(row).toContainText('AnUnusually');
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(row.locator('.row-toggle')).toBeHidden();
  await expect(edit).toBeVisible();
  await expect(page.locator('#assetTableHeader')).toBeVisible();
  await expect(row.locator('.return-card:visible')).toHaveCount(0);
  await expect(row.locator('.asset-returns > span:first-child > span:visible')).toHaveCount(3);
});

test('generated forecast rows reveal the portfolio share', async ({ page }) => {
  await page.locator('[data-view="forecasts"]').tap();
  await expandCard(page, 'Future Portfolio');
  await page.fill('#futurePortfolioDate', (new Date().getFullYear() + 1) + '-01-01');
  const body = page.locator('#futurePortfolioTableBody');
  const row = body.locator('tr').first();
  await row.locator('.row-toggle').tap();
  await expect(row.locator('[data-field="Share of positive balances"]')).toBeVisible();
  await checkWidth(body);
});

test('editing a sorted asset opens the correct record', async ({ page }) => {
  await page.locator('[data-view="data-entry"]').tap();
  await expandCard(page, /^Assets$/);
  const row = page.locator('#assetTableBody tr').first();
  await row.locator('.row-toggle').press('Enter');
  await row.getByText('Edit', { exact: true }).tap();
  await expect(page.locator('#editAssetName')).toHaveValue('AnUnusuallyLongInvestmentName');
});

test('calculator results expand only when they have extra fields', async ({ page }) => {
  await page.locator('#menu-toggle').tap();
  await page.locator('[data-target="calculators"]').tap();
  await expandCard(page, 'UK Take Home Pay');
  await page.fill('#take-home-income', '50000');
  await page.selectOption('#take-home-frequency', 'annual');
  await page.fill('#take-home-bonus', '5000');
  await page.locator('#takeHomePayForm button[type="submit"]').tap();
  const pay = page.locator('#takeHomeResult tbody');
  const row = pay.locator('tr').filter({ hasText: 'Gross income' });
  await expect(row.locator('.row-amount')).toContainText('£55,000.00');
  await row.locator('.row-toggle').tap();
  await expect(row.locator('[data-field="Bonus month"]')).toBeVisible();
  await checkWidth(pay);
  await expandCard(page, 'Passive Income Target');
  await page.fill('#passive-income-amount', '1000');
  await page.fill('#passive-income-return', '4');
  await page.locator('#passiveIncomeTargetForm button[type="submit"]').tap();
  const target = page.locator('#passiveIncomeTargetResult tbody');
  await expect(target.locator('td').first()).toBeVisible();
  await expect(target.locator('.row-toggle')).toHaveCount(0);
  await checkWidth(target);
});

test('expanded asset badge starts below the name and growth figures have space', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator('[data-view="data-entry"]').tap();
  await expandCard(page, /^Assets$/);
  const row = page.locator('#assetTableBody tr').filter({ has: page.locator('.row-name', { hasText: 'Pension' }) });
  await row.locator('.row-toggle').tap();
  const badge = row.locator('.passive-badge');
  await expect(badge).toBeVisible();
  expect(await badge.evaluate(el => {
    const row = el.closest('tr')!;
    const title = row.querySelector('.asset-title')!.getBoundingClientRect();
    const start = row.querySelector('[data-field]')!.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(row.querySelector('[data-field]')!).paddingLeft);
    return rect.top >= title.bottom && rect.bottom < start.top && Math.abs(rect.left - start.left - inset) < 1;
  })).toBe(true);
  const rates = row.locator('.return-card');
  await expect(rates).toHaveCount(1);
  await expect(rates).toHaveText('Annual return5%');
  for (const rate of await rates.all()) {
    expect(await rate.evaluate(el => {
      const style = getComputedStyle(el);
      return Math.min(parseFloat(style.paddingLeft), parseFloat(style.paddingRight));
    })).toBeGreaterThanOrEqual(8);
  }
  await checkWidth(page.locator('#assetTableBody'));
});

test('mobile icon choices are specific to the entry and fit the picker', async ({ page }) => {
  await page.locator('[data-view="data-entry"]').tap();
  for (const [card, id, included, excluded] of [
    ['Income', 'income', ['Salary', 'Dividends', 'Pension'], ['Bills', 'Loan', 'Sales', 'Freelance']],
    ['Expenses', 'expense', ['Food', 'Shopping', 'Bills'], ['Salary', 'Bonds', 'Mortgage']],
    ['Assets', 'asset', ['Savings', 'Property', 'Pension'], ['Shopping', 'Bills', 'Debt', 'Vehicle', 'Business']],
    ['Liabilities', 'liability', ['Mortgage', 'Credit card', 'Student loan'], ['Salary', 'Savings', 'Car finance']],
  ] as const) {
    await page.locator('#inputTabs').getByText(card, { exact: true }).tap();
    await page.locator('#inputAdd').tap();
    await expandCard(page, new RegExp('^' + card + '$'));
    const picker = page.locator('#' + id + 'Icon .icon-choices');
    await expect(picker).toBeVisible();
    const labels = await picker.locator('label').allTextContents();
    const choices = labels.map(label => label.trim());
    expect(choices).toEqual(expect.arrayContaining(['Auto', ...included]));
    for (const label of excluded) expect(choices).not.toContain(label);
    expect(await picker.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

test('search updates the visible asset count and total', async ({ page }) => {
  await page.locator('[data-view="data-entry"]').tap();
  const search = page.getByRole('searchbox', { name: 'Search assets' });
  await search.fill('pens');
  await expect(page.locator('#assetTableBody tr:visible')).toHaveCount(1);
  await expect(page.locator('.selected-input .entry-count')).toHaveText('1 of 2');
  await expect(page.locator('.selected-input .input-tools strong')).toHaveText('£100.00');
  await search.fill('missing');
  await expect(page.locator('.selected-input .input-tools small')).toHaveText('No matches.');
  await search.clear();
  await expect(page.locator('#assetTableBody tr:visible')).toHaveCount(2);
});
