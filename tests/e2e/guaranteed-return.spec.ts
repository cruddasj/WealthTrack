import { test, expect, type Locator } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

async function checkGrowthSwitches(form: Locator) {
  const section = form.locator('#contributions');
  if (await section.count()) await section.locator('summary').click();
  const labels = form.locator('.growth-toggle:visible');
  await expect(labels).toHaveCount(await form.locator("[data-guaranteed]").isChecked() ? 4 : 3);
  const positions = await form.evaluate(el => [
    '[data-guaranteed] + span',
    '#depositLimit, #editDepositLimit',
    '[data-deferred] + span',
  ].map(selector => el.querySelector(selector)!.getBoundingClientRect()));
  for (let i = 1; i < positions.length; i++) {
    expect(positions[i].top).toBeGreaterThan(positions[i - 1].bottom);
  }
  for (const label of await labels.all()) {
    await expect(label.locator('.toggle-track')).toBeVisible();
    expect(await label.evaluate(el => {
      const text = el.querySelector('.form-label')!.getBoundingClientRect();
      const track = el.querySelector('.toggle-track')!.getBoundingClientRect();
      return track.top > text.bottom && Math.abs(track.left - text.left) < 1;
    })).toBe(true);
  }
}

test('a guaranteed rate is editable and moves into projected income after expiry', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Fixed saver');
  await page.fill('#assetValue', '10000');
  await checkGrowthSwitches(page.locator('#assetForm'));
  await page.getByText('Guaranteed return', { exact: true }).click();
  await expect(page.locator('#guaranteeEnabled')).toBeChecked();
  await expect(page.locator('#assetReturn')).toBeHidden();
  await expect(page.locator('#assetForm [data-single-rate] + span')).toBeHidden();
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#guaranteeRate')).toBeFocused();
  await page.fill('#guaranteeRate', '5');
  await expect(page.locator('#guaranteeUntil')).not.toHaveAttribute('required', '');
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
  await checkGrowthSwitches(page.locator('#modal'));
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
  await expect(row.locator('.return-card')).toHaveCount(1);
  await expect(row.locator('.return-card')).toHaveText('Annual return5%');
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
  await checkGrowthSwitches(page.locator('#modal'));
  await expect(page.locator('#editGuaranteeUntil')).toBeHidden();
  await expect(page.locator('#editAssetReturn')).toHaveValue('2');
  await page.click('#modal button[type=submit]');
  await expect(row.locator('.guarantee-badge')).toHaveCount(0);
  await page.click('[data-view="portfolio-analysis"]');
  await expandCard(page, 'Estimated Passive Income');
  await expect(page.locator('#guaranteedMonthly')).toHaveText('£0.00');
  await expect(page.locator('#projectedMonthly')).toHaveText('£40.00');
});

test('mobile growth labels sit above their switches and toggle them on tap', async ({ page }) => {
  await setupE2ETest(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.click('#inputAdd');
  const form = page.locator('#assetForm');
  await checkGrowthSwitches(form);
  await form.getByText('Use the same rate for all scenarios').click();
  await expect(form.locator('[data-single-rate]')).toBeChecked();
  await expect(page.locator('#lowGrowth')).toBeHidden();
  await page.fill('#assetReturn', '4');
  await form.getByText('Guaranteed return', { exact: true }).click();
  await expect(page.locator('#guaranteeRate')).toHaveValue('4');
  await page.fill('#guaranteeRate', '7');
  await expect(form.locator('#expiry + span')).toBeHidden();
  await expect(form.locator('#deferredReturn + span')).toBeHidden();
  await page.fill('#guaranteeUntil', '2099-12-31');
  await page.click('#expiry + span');
  await expect(form.locator('[data-after-term]')).toBeHidden();
  await expect(page.locator('#assetReturn')).toBeHidden();
  await form.getByText('Guaranteed return', { exact: true }).click();
  await expect(page.locator('#assetReturn')).toHaveValue('4');
  await expect(form.locator('[data-single-rate]')).toBeChecked();
});

test('maturity payouts split income without changing the total or guaranteeing variable rates', async ({ page }) => {
  await setupE2ETest(page);
  const until = (new Date().getFullYear() + 1) + '-12-31';
  await page.addInitScript(date => {
    const dateAdded = Date.now() - 86400000;
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Regular', dateAdded, value: 12000, return: 2, guarantee: { rate: 5, until: date } },
      { name: 'Variable', dateAdded: dateAdded - 1, value: 6000, return: 4, payoutAtMaturity: date },
    ]));
  }, until);
  await page.goto('/');
  await page.click('nav [data-target="data-entry"]');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Term saver');
  await page.click('#contributions summary');
  await page.fill('#assetValue', '12000');
  await page.click('#deferredReturn + span');
  await expect(page.locator('#payoutAtMaturity')).toBeVisible();
  await page.click('#deferredReturn + span');
  await page.click('#guaranteeEnabled + span');
  await page.fill('#guaranteeRate', '3');
  await page.fill('#guaranteeUntil', until);
  await page.click('#deferredReturn + span');
  await expect(page.locator('#payoutAtMaturity')).toHaveValue(until);
  await page.click('#assetForm button[type=submit]');
  const row = page.locator('#assetTableBody tr', { hasText: 'Term saver' });
  await expect(row).toContainText('Paid at maturity');
  await row.locator('[data-action="edit-asset"]').click();
  await expect(page.locator('#editDeferredReturn')).toBeChecked();
  await expect(page.locator('#editPayoutAtMaturity')).toHaveValue(until);
  const payment = until.replace('12-31', '06-30');
  await page.click('#modal [data-change-payout]');
  await page.fill('#editPayoutAtMaturity', payment);
  await page.click('#modal button[type=submit]');
  await page.click('nav [data-target="portfolio-analysis"]');
  await expandCard(page, 'Estimated Passive Income');
  await expect(page.locator('#guaranteedMonthly')).toHaveText('£50.00');
  await expect(page.locator('#deferredMonthly')).toHaveText('£30.00');
  await expect(page.locator('#combinedMonthly')).toHaveText('£80.00');
  await expect(page.locator('#projectedMonthly')).toHaveText('£20.00');
  await expect(page.locator('#passiveMonthly')).toHaveText('£100.00');
  await expect(page.locator('#maturityPayments li').first()).toContainText('Term saver');
  await expect(page.locator('#maturityPayments li').last()).toContainText('Speculative');
  await page.setViewportSize({ width: 360, height: 780 });
  await page.fill('#passiveIncomeDate', payment);
  await expect(page.locator('#deferredMonthly')).toHaveText('£0.00');
  await expect(page.locator('#guaranteedMonthly')).toHaveText(await page.locator('#combinedMonthly').innerText());
  await page.fill('#passiveIncomeDate', until);
  await expect(page.locator('#maturityPayments')).not.toContainText('Term saver');
});

test('a monthly saver keeps the deposit schedule and cash choice when edited', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Monthly saver');
  await page.fill('#assetValue', '300');
  await page.click('#guaranteeEnabled + span');
  await page.fill('#guaranteeRate', '7');
  await page.fill('#assetStartDate', '2024-01-01');
  await page.fill('#depositAmount', '300');
  await page.selectOption('#depositFrequency', 'monthly');
  await page.fill('#depositLimit', '12');
  await expect(page.locator('#cashAtMaturity + span')).toBeHidden();
  await expect(page.locator('#expiry')).toBeChecked();
  await expect(page.locator('[data-after-term]')).toBeHidden();
  await expect(page.locator('[data-end-summary]')).toHaveText('31 December 2024');
  await expect(page.locator('#guaranteeUntil')).toBeHidden();
  await page.click('#deferredReturn + span');
  await expect(page.locator('#payoutAtMaturity')).toHaveValue('2024-12-31');
  await page.fill('#assetValue', '1800');
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#guaranteeEnabled')).not.toBeChecked();
  await page.click('[data-action="edit-asset"]');
  await expect(page.locator('#editExpiry')).toBeChecked();
  await expect(page.locator('#editDepositLimit')).toHaveValue('12');
  await expect(page.locator('#editDepositFrequency')).toHaveValue('monthly');
  await expect(page.locator('#editDepositAmount')).toHaveValue('300');
  await expect(page.locator('#editGuaranteeRate')).toHaveValue('7');
  await expect(page.locator('#editAssetReturn')).toBeHidden();
  await expect(page.locator('#modal [data-end-summary]')).toHaveText('31 December 2024');
  await page.fill('#editDepositLimit', '6');
  await expect(page.locator('#editPayoutAtMaturity')).toHaveValue('2024-06-30');
  await page.click('#modal [data-change-payout]');
  await page.fill('#editPayoutAtMaturity', '2026-01-03');
  await page.selectOption('#editDepositFrequency', 'quarterly');
  await expect(page.locator('#editGuaranteeUntil')).toHaveValue('2025-06-30');
  await expect(page.locator('#editPayoutAtMaturity')).toHaveValue('2026-01-03');
  await page.click('#editExpiry + span');
  await page.click('#modal [data-after-term]');
  await expect(page.locator('#editAssetReturn')).toBeVisible();
});

test('mobile saver can override expiry, reopen it and restore the schedule', async ({ page }) => {
  await setupE2ETest(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.click('#inputAdd');
  await page.fill('#assetName', 'Term');
  await page.fill('#assetValue', '0');
  await page.click('#guaranteeEnabled + span');
  await page.fill('#guaranteeRate', '5');
  await page.fill('#assetStartDate', '2027-01-01');
  await page.fill('#depositAmount', '10');
  await page.selectOption('#depositFrequency', 'monthly');
  await expect(page.locator('#guaranteeUntil')).toBeVisible();
  await page.fill('#depositLimit', '12');
  await expect(page.locator('[data-end-summary]')).toHaveText('31 December 2027');
  await page.click('[data-change]');
  await page.fill('#guaranteeUntil', '2028-01-10');
  await page.fill('#depositLimit', '6');
  await expect(page.locator('#guaranteeUntil')).toHaveValue('2028-01-10');
  await page.click('#assetForm button[type=submit]');
  await page.click('#assetTableBody .row-toggle');
  await page.click('[data-action="edit-asset"]');
  await expect(page.locator('#editGuaranteeUntil')).toHaveValue('2028-01-10');
  await expect(page.locator('#modal [data-restore]')).toBeVisible();
  await page.click('#modal [data-restore]');
  await expect(page.locator('#editGuaranteeUntil')).toHaveValue('2027-06-30');
  await page.fill('#editAssetStartDate', '2027-02-01');
  await expect(page.locator('#editGuaranteeUntil')).toHaveValue('2027-07-31');
  await page.fill('#editDepositLimit', '');
  await expect(page.locator('#editGuaranteeUntil')).toBeVisible();
  await expect(page.locator('#editGuaranteeUntil')).toHaveValue('');
});

test('open-ended accounts keep guaranteed income without a maturity event', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Bank account');
  await page.fill('#assetValue', '12000');
  await page.click('#guaranteeEnabled + span');
  await page.fill('#guaranteeRate', '4.5');
  await expect(page.locator('#returns summary')).toContainText('4.5% fixed with no end date');
  await expect(page.locator('#guaranteeUntil')).toHaveValue('');
  await expect(page.locator('#assetForm [data-after-term]')).toBeHidden();
  await page.click('#assetForm button[type=submit]');
  const row = page.locator('#assetTableBody tr', { hasText: 'Bank account' });
  await expect(row).toContainText('Guaranteed with no end date');
  await row.locator('[data-action="edit-asset"]').click();
  await expect(page.locator('#editGuaranteeUntil')).toHaveValue('');
  await expect(page.locator('#editGuaranteeRate')).toHaveValue('4.5');
  await page.fill('#editGuaranteeUntil', '2099-12-31');
  await page.click('#editDeferredReturn + span');
  await page.click('#editExpiry + span');
  await page.click('#modal button[type=submit]');
  await expect(row).toContainText('Paid at maturity');
  await row.locator('[data-action="edit-asset"]').click();
  await page.fill('#editGuaranteeUntil', '');
  for (const selector of ['#editDeferredReturn + span', '#editExpiry + span', '[data-after-term]', '[data-payout-field]']) {
    await expect(page.locator('#modal ' + selector)).toBeHidden();
  }
  await page.click('#modal button[type=submit]');
  await expect(row).toContainText('Guaranteed with no end date');
  await expect(row).not.toContainText('Paid at maturity');
  await page.locator('nav button', { hasText: 'Portfolio Insights' }).click();
  await expandCard(page, 'Estimated Passive Income');
  await expect(page.locator('#guaranteedMonthly')).toHaveText('£45.00');
  await page.fill('#passiveIncomeDate', (new Date().getFullYear() + 10) + '-01-01');
  await expect(page.locator('#guaranteedMonthly')).not.toHaveText('£0.00');
  await expect(page.locator('#projectedMonthly')).toHaveText('£0.00');
  await expect(page.locator('#deferredMonthly')).toHaveText('£0.00');
});

test('an open-ended guarantee ignores a previous maturity date retained on import', async ({ page }) => {
  await setupE2ETest(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:assets', JSON.stringify([{
      name: 'Savings', dateAdded: Date.now() - 86400000, value: 12000, return: 2,
      guarantee: { rate: 5, until: null }, payoutAtMaturity: '2099-01-01',
    }]));
  });
  await page.goto('/');
  await page.click('[data-view="portfolio-analysis"]');
  await expandCard(page, 'Estimated Passive Income');
  await expect(page.locator('#guaranteedMonthly')).toHaveText('£50.00');
  await expect(page.locator('#deferredMonthly')).toHaveText('£0.00');
  await expect(page.locator('#maturityPayments')).toBeHidden();
});
