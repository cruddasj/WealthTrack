import { test, expect } from '@playwright/test';
import { expandCard, setupE2ETest } from './test-helpers';

test.beforeEach(async ({ page }) => {
  await setupE2ETest(page);
  await page.clock.setFixedTime(new Date(2027, 0, 15, 12));
  await page.addInitScript(() => {
    if (!localStorage.getItem('wealthtrack:profiles')) {
      localStorage.setItem('wealthtrack:assets', JSON.stringify([
        { dateAdded: Date.now() - 86400000 * 120, name: 'ISA', value: 1000, return: 3, valuationDate: '2026-10-01' },
        { dateAdded: Date.now() - 86400000 * 121, name: 'Fixed saver', value: 2000,
          guarantee: { rate: 5, until: '2027-02-28', cash: true }, originalDeposit: 50, frequency: 'monthly' },
      ]));
    }
  });
});

test('mobile event list and gross payments survive balance updates and reload', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.click('[data-view="portfolio-analysis"]');
  await expandCard(page, 'Upcoming financial events');
  await expect(page.locator('#upcomingList')).not.toContainText('Fixed saver');
  await page.selectOption('#eventWindow', '60');
  await expect(page.locator('#upcomingList')).toContainText('In 44 days');
  await expandCard(page, 'Actual vs estimated income');
  await expect(page.locator('#receiptSummary')).toContainText('£11.04');
  await page.click('#receiptEntry summary');
  await page.selectOption('#receiptAccount', { label: 'ISA' });
  await page.selectOption('#receiptKind', 'Dividend');
  await page.fill('#receiptAmount', '12.34');
  await page.click('#receiptForm button');
  await expect(page.locator('#receiptSummary')).toContainText('Difference · +£1.30');
  await expect(page.locator('#receiptChart > div')).toHaveCount(6);
  await page.click('[data-view="data-entry"]');
  await page.click('#inputTabs [data-category="asset"]');
  await page.click('#quickBalances summary');
  await expect(page.locator('#balanceRows span')).toHaveText(['£2,000.00', '£1,000.00']);
  await expect(page.locator('#balanceRows label')).toHaveText(['Fixed saver£2,000.00', 'ISA£1,000.00']);
  await page.locator('#balanceRows input').first().fill('1900');
  await page.locator('#balanceRows input').last().fill('1500');
  await expect(page.locator('#balancePreview')).toContainText('+£400.00');
  await expect(page.locator('#balancePreview')).toContainText('£3,400.00');
  const track = page.locator('#reviewSnapshot + .toggle-track');
  await track.click();
  await expect(page.locator('#reviewSnapshot')).toBeChecked();
  await expect(track).toHaveCSS('background-color', 'rgb(16, 185, 129)');
  await page.click('#balanceReview button[type=submit]');
  await page.click('#modal [data-ok]');
  await page.reload();
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('wealthtrack:profiles')!)[0]);
  expect(profile.snapshots[0].netWorth).toBe(3400);
  expect(profile.assets.map((a: { value: number }) => a.value)).toEqual([1500, 1900]);
  expect(profile.assets[0].valuationDate).toBe('2027-01-15');
  await page.click('[data-view="portfolio-analysis"]');
  await expandCard(page, 'Actual vs estimated income');
  await expect(page.locator('#receiptSummary')).toContainText('£11.04');
  await page.click('#receiptsCard details:last-of-type summary');
  await expect(page.locator('#receiptBreakdown')).toContainText('Dividend £12.34');
  await page.click('#receiptBreakdown button');
  await page.click('#modal [data-confirm]');
  await expect(page.locator('#receiptSummary')).toContainText('No payments recorded');
});

test('maturity selectors persist in the editor and disappear for open-ended rates', async ({ page }) => {
  await page.goto('/');
  await page.click('[data-target="data-entry"]');
  await expandCard(page, /^Assets$/);
  const edit = page.locator('#assetTableBody tr').filter({ hasText: 'Fixed saver' }).locator('[data-action=edit-asset]');
  await edit.click();
  await page.selectOption('#editBalanceTo', { label: 'ISA' });
  await page.selectOption('#editDepositTo', { label: 'ISA' });
  await page.click('#editAssetFormModal button[type=submit]');
  await edit.click();
  await expect(page.locator('#editBalanceTo option:checked')).toHaveText('ISA');
  await expect(page.locator('#editDepositTo option:checked')).toHaveText('ISA');
  await page.fill('#editGuaranteeUntil', '');
  await expect(page.locator('#editBalanceTo')).toBeHidden();
  await expect(page.locator('#editDepositTo')).toBeHidden();
});
