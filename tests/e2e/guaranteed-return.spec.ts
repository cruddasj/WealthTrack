import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test('a guaranteed rate is editable and moves into projected income after expiry', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Fixed saver');
  await page.fill('#assetValue', '10000');
  await page.click('#guaranteeEnabled + .toggle-track');
  await expect(page.locator('#assetReturn')).toBeHidden();
  await expect(page.locator('#assetForm [data-single-rate] + span')).toBeHidden();
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#guaranteeRate')).toBeFocused();
  await page.fill('#guaranteeRate', '5');
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#guaranteeUntil')).toBeFocused();
  const year = new Date().getFullYear() + 1;
  await page.fill('#guaranteeUntil', year + '-12-31');
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#assetTableBody .passive-badge .fa-coins')).toBeVisible();
  await expect(page.locator('#assetTableBody .guarantee-badge')).toBeVisible();
  await expect(page.locator('#guaranteeEnabled')).not.toBeChecked();
  await page.click('[data-action="edit-asset"]');
  await expect(page.locator('#editGuaranteeRate')).toHaveValue('5');
  await expect(page.locator('#editGuaranteeUntil')).toHaveValue(year + '-12-31');
  await page.click('#modal [data-after-term]');
  await expect(page.locator('#editAssetReturn')).toHaveValue('0');
  await page.fill('#editLowGrowth', '2');
  await page.fill('#editAssetReturn', '3');
  await page.fill('#editHighGrowth', '4');
  await page.click('#modal button[type=submit]');
  await page.locator('nav button', { hasText: 'Portfolio Insights' }).click();
  await expandCard(page, 'Estimated Passive Income');
  await expect(page.locator('#guaranteedMonthly')).toHaveText('£41.67');
  await expect(page.locator('#projectedMonthly')).toHaveText('£0.00');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.fill('#passiveIncomeDate', year + '-12-31');
  await expect(page.locator('#projectedMonthly')).toHaveText('£0.00');
  await page.fill('#passiveIncomeDate', (year + 1) + '-01-01');
  await expect(page.locator('#guaranteedMonthly')).toHaveText('£0.00');
  await expect(page.locator('#projectedMonthly')).toHaveText(/£2[6-7]\./);
  await expect(page.locator('#incomeShare')).toBeVisible();
});

test('mobile users can remove a guarantee without losing the existing assumptions', async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 800 });
  await setupE2ETest(page);
  await page.addInitScript(() => {
    const dateAdded = Date.now() - 86400000;
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Fixed', dateAdded, value: 12000, return: 2, lowGrowth: 1, highGrowth: 3,
        guarantee: { rate: 5, until: '2099-01-01' } },
      { name: 'Fund', dateAdded: dateAdded - 1, value: 6000, return: 4 },
    ]));
  });
  await page.goto('/');
  await page.click('[data-view="portfolio-analysis"]');
  await expandCard(page, 'Estimated Passive Income');
  await expect(page.locator('#passiveMonthly')).toHaveText('£70.00');
  await expect(page.locator('#guaranteedMonthly')).toHaveText('£50.00');
  await expect(page.locator('#projectedMonthly')).toHaveText('£20.00');
  await page.click('[data-view="data-entry"]');
  await expandCard(page, /^Assets$/);
  const row = page.locator('#assetTableBody tr', { hasText: 'Fixed' });
  await row.locator('.row-toggle').click();
  await expect(row.locator('.guarantee-badge')).toBeVisible();
  await expect(row.locator('.passive-badge .fa-coins')).toBeVisible();
  expect(await row.evaluate(el => {
    const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
    const income = box('.passive-badge');
    const fixed = box('.guarantee-badge');
    return income.top >= box('.row-amount').bottom && fixed.top > income.bottom &&
      income.left === fixed.left && fixed.bottom < box('[data-field]').top;
  })).toBe(true);
  await row.locator('[data-action="edit-asset"]').click();
  await page.click('#editGuaranteeEnabled + .toggle-track');
  await expect(page.locator('#editGuaranteeUntil')).toBeHidden();
  await expect(page.locator('#editAssetReturn')).toHaveValue('2');
  await page.click('#modal button[type=submit]');
  await expect(row.locator('.guarantee-badge')).toHaveCount(0);
  await page.click('[data-view="portfolio-analysis"]');
  await expandCard(page, 'Estimated Passive Income');
  await expect(page.locator('#guaranteedMonthly')).toHaveText('£0.00');
  await expect(page.locator('#projectedMonthly')).toHaveText('£40.00');
});
