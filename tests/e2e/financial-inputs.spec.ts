import { fillGrowth } from './test-helpers';
import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test.describe('Financial Inputs', () => {
  test.beforeEach(async ({ page }) => {
    await setupE2ETest(page);
    await page.goto('/');

    // Ensure we are on the data-entry page
    await page.locator('nav').locator('button', { hasText: 'Financial Inputs' }).click();
    await expect(page.locator('#data-entry')).toHaveClass(/active/);
  });

  test('Add and edit Income', async ({ page }) => {
    await expandCard(page, 'Income');

    // Add Income
    await page.locator('#incomeIcon label').filter({ hasText: 'Bonus' }).click();
    await page.fill('#incomeName', 'Salary');
    await page.fill('#incomeAmount', '5000');
    await page.click('#incomeSchedule summary');
    await page.selectOption('#incomeFrequency', 'monthly');
    await page.click('button:has-text("Add Income")');

    const tableBody = page.locator('#incomeTableBody');
    await expect(tableBody).toContainText('Salary');
    await expect(tableBody).toContainText('£5,000.00');

    await expect(tableBody.locator('.fa-trophy')).toHaveCount(1);
    await expect(page.locator('#incomeIcon :checked')).toHaveValue('Auto');

    // Edit Income
    await page.click('[data-action="edit-income"]');
    await expect(page.locator('#editIncomeIcon :checked')).toHaveValue('Bonus');
    await expect(page.locator('#editIncomeIcon')).not.toContainText('Freelance');
    await page.locator('#editIncomeIcon label').filter({ hasText: 'Salary' }).click();
    await page.fill('#editIncomeName', 'New Salary');
    await page.fill('#editIncomeAmount', '6000');
    await page.click('button:has-text("Save Changes")');

    await expect(tableBody).toContainText('New Salary');
    await expect(tableBody).toContainText('£6,000.00');
    await page.reload();
    await expect(tableBody.locator('.fa-briefcase')).toHaveCount(1);
  });

  test('Add and edit Expense', async ({ page }) => {
    await expandCard(page, 'Expenses');

    // Add Expense
    await page.locator('#expenseIcon label').filter({ hasText: 'Rent' }).click();
    await page.fill('#expenseName', 'Rent');
    await page.fill('#expenseAmount', '1500');
    await page.click('#expenseSchedule summary');
    await page.selectOption('#expenseFrequency', 'monthly');
    await page.click('button:has-text("Add Expense")');

    const tableBody = page.locator('#expenseTableBody');
    await expect(tableBody).toContainText('Rent');
    await expect(tableBody).toContainText('£1,500.00');

    await expect(tableBody.locator('.fa-key')).toHaveCount(1);
    await expect(page.locator('#expenseIcon :checked')).toHaveValue('Auto');

    // Edit Expense
    await page.click('[data-action="edit-expense"]');
    await expect(page.locator('#editExpenseIcon')).not.toContainText('Mortgage');
    await expect(page.locator('#editExpenseIcon :checked')).toHaveValue('Rent');
    await page.locator('#editExpenseIcon label').filter({ hasText: 'Bills' }).click();
    await page.fill('#editExpenseName', 'New Rent');
    await page.fill('#editExpenseAmount', '1600');
    await page.click('button:has-text("Save Changes")');

    await expect(tableBody).toContainText('New Rent');
    await expect(tableBody).toContainText('£1,600.00');
    await page.reload();
    await expect(tableBody.locator('.fa-receipt')).toHaveCount(1);
  });

  test('Add and edit Asset', async ({ page }) => {
    await expandCard(page, 'Assets');

    // Add Asset
    await page.setViewportSize({ width: 360, height: 800 });
    await page.click('#inputAdd');
    await page.fill('#assetName', 'Savings');
    await page.fill('#assetValue', '10000');
    await fillGrowth(page, 5);
    await page.click('#contributions summary');
    await page.fill('#depositAmount', '25');
    await page.selectOption('#depositFrequency', 'monthly');
    await page.fill('#depositLimit', '12');
    await expect(page.locator('#cashAtMaturity')).toBeChecked();
    await page.locator('#cashAtMaturity + .toggle-track').click();
    await expect(page.locator('#cashAtMaturity')).not.toBeChecked();
    await page.click('#assetForm button[type=submit]');

    const tableBody = page.locator('#assetTableBody');
    await expect(tableBody).toContainText('Savings');
    await expect(tableBody).toContainText('£10,000.00');
    await expect(tableBody).toContainText('12 of 12 left');

    // Edit Asset
    await tableBody.locator('.row-toggle').click();
    await page.click('[data-action="edit-asset"]');
    await page.fill('#editHighGrowth', '');
    await page.click('button:has-text("Save Changes")');
    await expect(page.locator('#editHighGrowth')).toBeFocused();
    await page.fill('#editHighGrowth', '5');
    await page.fill('#editAssetName', 'Total Savings');
    await page.fill('#editAssetValue', '12000');
    await expect(page.locator('#editDepositLimit')).toHaveValue('12');
    await expect(page.locator('#editCashAtMaturity')).not.toBeChecked();
    await page.locator('#editCashAtMaturity + .toggle-track').click();
    await expect(page.locator('#editCashAtMaturity')).toBeChecked();
    await page.fill('#editDepositLimit', '');
    await page.click('button:has-text("Save Changes")');

    await expect(tableBody).toContainText('Total Savings');
    await expect(tableBody).toContainText('£12,000.00');
    await expect(tableBody).not.toContainText('of 12 left');
  });

  test('Add and edit Liability', async ({ page }) => {
    await expandCard(page, 'Liabilities');

    // Add Liability
    await page.locator('#liabilityIcon').getByText('Loan', { exact: true }).click();
    await page.fill('#liabilityName', 'Car Loan');
    await page.fill('#liabilityValue', '8000');
    await page.click('button:has-text("Add Liability")');

    const tableBody = page.locator('#liabilityTableBody');
    await expect(tableBody).toContainText('Car Loan');
    await expect(tableBody).toContainText('£8,000.00');

    await expect(tableBody.locator('.fa-handshake')).toHaveCount(1);
    await expect(page.locator('#liabilityIcon :checked')).toHaveValue('Auto');

    // Edit Liability
    await page.click('[data-action="edit-liability"]');
    await expect(page.locator('#editLiabilityIcon :checked')).toHaveValue('Loan');
    await page.locator('#editLiabilityIcon label').filter({ hasText: 'Mortgage' }).click();
    await page.fill('#editLiabilityName', 'Home Mortgage');
    await page.fill('#editLiabilityValue', '7000');
    await page.click('button:has-text("Save Changes")');

    await expect(tableBody).toContainText('Home Mortgage');
    await expect(tableBody).toContainText('£7,000.00');
    await page.reload();
    await expect(tableBody.locator('.fa-house')).toHaveCount(1);
  });

  test('Set Goal', async ({ page }) => {
    await expandCard(page, 'Goal');

    await page.fill('#goalValue', '1000000');
    await page.fill('#goalYear', '2050');
    await page.click('#goalBtn');

    // Dismiss alert modal that appears after setting goal
    const closeModalBtn = page.locator('.modal-close');
    await expect(closeModalBtn).toBeVisible();
    await closeModalBtn.click();

    // Check if values persisted in inputs
    await expect(page.locator('#goalValue')).toHaveValue('1000000');
    await expect(page.locator('#goalYear')).toHaveValue('2050');
  });
});

test('asset scenarios enforce order and can share a negative or zero rate', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Fund');
  await page.fill('#assetValue', '1000');
  await page.fill('#lowGrowth', '6');
  await page.fill('#assetReturn', '4');
  await page.fill('#highGrowth', '2');
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#lowGrowthError')).toBeVisible();
  await expect(page.locator('#highGrowthError')).toBeVisible();
  await expect(page.locator('#assetTableBody tr')).toHaveCount(0);
  await page.click('#assetForm [data-single-rate] + span');
  await page.fill('#assetReturn', '-2');
  await expect(page.locator('#lowGrowth')).toBeHidden();
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#lowGrowth')).toBeVisible();
  await page.click('[data-action="edit-asset"]');
  for (const id of ['editLowGrowth', 'editAssetReturn', 'editHighGrowth']) {
    await expect(page.locator('#' + id)).toHaveValue('-2');
  }
  await page.fill('#editAssetReturn', '0');
  await page.click('#modal button[type=submit]');
  await expect(page.locator('#editHighGrowthError')).toBeVisible();
  await page.click('#modal [data-single-rate] + span');
  await page.click('#modal button[type=submit]');
  await page.click('[data-action="edit-asset"]');
  await expect(page.locator('#editLowGrowth')).toHaveValue('0');
  await expect(page.locator('#editHighGrowth')).toHaveValue('0');
});

test('mobile Wealth goal stays above the four categories and keeps edits across tabs', async ({ page }) => {
  await setupE2ETest(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  const heading = page.locator('.input-goal h3');
  await expect(heading).toHaveText('Wealth goal');
  await expect(heading.locator('i')).toBeVisible();
  await expect(page.locator('.input-goal + #inputTabs button')).toHaveCount(4);
  await expect(page.locator('#goalValue')).toBeVisible();
  await page.fill('#goalValue', '250000');
  for (const category of ['income', 'expense', 'asset', 'liability']) {
    await page.click(`#inputTabs [data-category="${category}"]`);
    await expect(page.locator('#goalValue')).toHaveValue('250000');
    await expect(page.locator('#goalValue')).toBeVisible();
  }
  await page.click('#goalBtn');
  await page.locator('.modal-close').click();
  await expect(heading).toHaveAttribute('aria-expanded', 'false');
  await heading.click();
  await expect(page.locator('#goalValue')).toHaveValue('250000');
  await expect(page.locator('[data-category="liability"]')).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(heading).toHaveText('Goal');
  await expect(page.locator('#data-entry > .input-goal:last-child')).toBeVisible();
  await expect(page.locator('#goalValue')).toHaveCount(1);
});

for (const width of [360, 1280]) {
  test(`Overview opens the saved goal instead of the forecast at ${width}px`, async ({ page }) => {
    await setupE2ETest(page);
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(() => {
      localStorage.setItem('wealthtrack:goalValue', '12000');
      localStorage.setItem('wealthtrack:assets', JSON.stringify([
        { name: 'Savings', dateAdded: Date.now(), value: 10000, return: 5 },
      ]));
      localStorage.setItem('wealthtrack:cardCollapsed:title:goal', '1');
    });
    await page.goto('/');
    const shortcut = page.locator('#overviewCards button', { hasText: 'Wealth goal' });
    await expect(shortcut).toContainText('£12,000');
    await shortcut.click();
    await expect(page.locator('#data-entry')).toBeVisible();
    await expect(page.locator('.input-goal h3')).toBeFocused();
    await expect(page.locator('.input-goal h3')).toBeInViewport();
    await expect(page.locator('#goalValue')).toBeVisible();
    await expect(page.locator('#goalValue')).toHaveValue('12000');
  });
}
