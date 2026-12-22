import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test.describe('Snapshots', () => {
  test.beforeEach(async ({ page }) => {
    await setupE2ETest(page);
    await page.goto('/');

    // Add some data to unlock Snapshots
    await page.locator('nav').locator('button', { hasText: 'Financial Inputs' }).click();

    // Add Asset
    await expandCard(page, /^Assets$/);
    await page.fill('#assetName', 'Savings');
    await page.fill('#assetValue', '2345678.90');
    await page.click('button:has-text("Add Asset")');

    // Navigate to Snapshots
    await page.locator('nav').locator('button', { hasText: 'Snapshots' }).click();
    await expect(page.locator('#snapshots')).toHaveClass(/active/);
    await page.waitForTimeout(500);
  });

  test('Take and manage snapshots', async ({ page }) => {
    await expandCard(page, 'Save Snapshot');

    // Take Snapshot
    await page.fill('#snapshotName', 'Initial Snapshot');
    await page.click('#snapshotBtn');
    await page.locator('button[data-ok]').click(); // Dismiss alert

    const snapshotList = page.locator('#snapshotUl');
    await expect(snapshotList).toContainText('Initial Snapshot');
    await page.waitForTimeout(500);

    // Rename Snapshot
    // Select based on desktop view buttons which are easier
    await page.click('[data-action="rename-snapshot"]', { force: true });
    await page.fill('input[data-input]', 'Renamed Snapshot');
    await page.locator('button[data-ok]').click();
    await expect(snapshotList).toContainText('Renamed Snapshot');

    // Delete Snapshot
    await page.click('[data-action="delete-snapshot"]', { force: true });
    await page.locator('button[data-confirm]').click();
    await expect(snapshotList).not.toContainText('Renamed Snapshot');
  });

  test('Mobile snapshot actions', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await expandCard(page, 'Save Snapshot');
    await page.fill('#snapshotName', 'LongSnapshotNameWithoutAnySpaces');
    await page.click('#snapshotBtn');
    await page.locator('button[data-ok]').click();

    const row = page.locator('#snapshotUl li').first();
    const toggle = row.getByRole('button', { name: 'Actions' });
    await expect(row.getByRole('button')).toHaveCount(1);
    await expect(row).toContainText('£2,345,678.90');
    await toggle.click();
    const menu = row.locator('[data-snapshot-menu]');
    await expect(menu).toBeVisible();
    for (const control of [toggle, menu]) {
      const bounds = await control.boundingBox();
      const container = await row.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(container!.x);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(container!.x + container!.width);
    }
    await expect(menu.getByText('View Details')).toBeVisible();
    await menu.getByText('Edit name').click();
    await page.fill('input[data-input]', 'Updated');
    await page.locator('button[data-ok]').click();
    await expect(row).toContainText('Updated');
    await toggle.click();
    await menu.getByText('Delete').click();
    await page.locator('button[data-confirm]').click();
    await expect(row).toHaveCount(0);
  });

  test('Snapshot Comparison', async ({ page }) => {
    // Take a snapshot
    await expandCard(page, 'Save Snapshot');
    await page.fill('#snapshotName', 'Base Snapshot');
    await page.click('#snapshotBtn');
    await page.locator('button[data-ok]').click();

    await expandCard(page, 'Snapshot Comparison');
    await expect(page.locator('#snapshotComparisonControls')).toBeVisible();

    // Some snapshots might have dates in the label.
    await page.locator('#snapshotComparisonBase').selectOption({ index: 0 });
    await expect(page.locator('#snapshotComparisonResult')).toContainText('Change');
    await expect(page.locator('#snapshotComparisonResult')).toContainText('£0.00');

    // Change current assets to see comparison change
    await page.locator('nav').locator('button', { hasText: 'Financial Inputs' }).click();
    await page.click('[data-action="edit-asset"]');
    await page.fill('#editAssetValue', '2350678.90');
    await page.click('button:has-text("Save Changes")');

    await page.locator('nav').locator('button', { hasText: 'Snapshots' }).click();
    await expandCard(page, 'Snapshot Comparison');
    await expect(page.locator('#snapshotComparisonResult')).toContainText('£5,000.00');
  });

  test('Forecast Progress Check', async ({ page }) => {
    // Take a snapshot
    await expandCard(page, 'Save Snapshot');
    await page.fill('#snapshotName', 'Check Snapshot');
    await page.click('#snapshotBtn');
    await page.locator('button[data-ok]').click();

    await expandCard(page, 'Forecast Progress Check');
    await expect(page.locator('#progressCheckControls')).toBeVisible();

    await page.locator('#progressCheckSelect').selectOption({ index: 0 });
    await expect(page.locator('#progressCheckResult')).toContainText('Current Net Worth');
    await expect(page.locator('#progressCheckResult')).toContainText('£2,345,678.90');
  });
});

test('snapshots and future net worth account for debt and small losses', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Cash');
  await page.fill('#assetValue', '10000');
  await page.fill('#assetReturn', '0');
  await page.click('button:has-text("Add Asset")');
  await expandCard(page, 'Liabilities');
  await page.fill('#liabilityName', 'Loan');
  await page.fill('#liabilityValue', '4000');
  await page.fill('#liabilityInterest', '0');
  await page.click('button:has-text("Add Liability")');
  const navigate = async (name: string) => {
    await page.locator('nav button', { hasText: name }).click();
  };
  await navigate('Forecasts');
  await expandCard(page, 'Future Portfolio');
  await page.selectOption('#futurePortfolioScenario', 'base');
  await page.fill('#futurePortfolioDate', (new Date().getFullYear() + 1) + '-07-01');
  await expect(page.locator('#futurePortfolioTotal')).toHaveText('£6,000.00');
  const table = page.locator('#futurePortfolioTableBody');
  await expect(table).toContainText('-£4,000.00');
  await expect(table).toContainText('100.00%');

  await navigate('Snapshots');
  await expandCard(page, 'Save Snapshot');
  await page.fill('#snapshotName', 'Baseline');
  await page.click('#snapshotBtn');
  await page.locator('button[data-ok]').click();
  await expandCard(page, 'Forecast Progress Check');
  await page.locator('#progressCheckSelect').selectOption({ index: 0 });
  await expect(page.locator('#progressCheckResult')).toContainText('within £0.00');

  await navigate('Financial Inputs');
  await expandCard(page, /^Assets$/);
  await page.click('[data-action="edit-asset"]');
  await page.fill('#editAssetValue', '9999.50');
  await page.click('button:has-text("Save Changes")');
  await navigate('Snapshots');
  await expandCard(page, 'Snapshot Comparison');
  await expect(page.locator('#snapshotComparisonResult')).toContainText('-£0.50');
  await expandCard(page, 'Forecast Progress Check');
  await expect(page.locator('#progressCheckResult')).toContainText('-£0.50');
});
