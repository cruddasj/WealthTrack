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

    await page.click('#nameByDate');
    await expect(page.locator('#snapshotName')).toHaveValue(await page.evaluate(() => new Date().toLocaleDateString('en-GB')));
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
    await expect(page.locator('#progressCheckResult .sheet-row')).toHaveText([/Low growth[\s\S]*On track/, /Expected growth[\s\S]*On track/, /High growth[\s\S]*On track/]);
    await expect(page.locator('#progressCheckResult')).toContainText('£2,345,678.90');
  });
});

test('snapshots and future net worth account for debt and small losses', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Cash');
  await page.fill('#assetValue', '10000');
  await page.click('#returns summary');
  await page.fill('#assetReturn', '0');
  await page.click('button:has-text("Add Asset")');
  await expandCard(page, 'Liabilities');
  await page.fill('#liabilityName', 'Loan');
  await page.fill('#liabilityValue', '4000');
  await page.click('#liabilitySchedule summary');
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
  await expect(page.locator('#futureCentre')).toHaveText('Total£10,000.001 asset');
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
  await expect(page.locator('#progressCheckResult .sheet-row strong')).toHaveText(['On track', 'On track', 'On track']);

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

test('reloading a saved forecast respects payment dates, month rollover and expiry', async ({ page }) => {
  await setupE2ETest(page);
  const onDay = (date: string) => page.clock.setFixedTime(new Date(date + 'T12:00:00Z'));
  await onDay('2026-01-16');
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Savings');
  await page.fill('#assetValue', '10000');
  await page.click('#returns summary');
  await page.fill('#assetReturn', '0');
  await page.click('#contributions summary');
  await page.selectOption('#depositFrequency', 'monthly');
  await page.fill('#depositAmount', '1600');
  await page.fill('#depositLimit', '1');
  await page.click('button:has-text("Add Asset")');
  await expandCard(page, /^Goal$/);
  await page.fill('#goalValue', '11500');
  await page.fill('#goalYear', '2026');
  await page.click('#goalBtn');
  await page.locator('button[data-ok]').click();
  const openSnapshots = async () => {
    await page.locator('nav button', { hasText: 'Snapshots' }).click();
    await expandCard(page, 'Save Snapshot');
  };
  const capture = async (name: string) => {
    await page.fill('#snapshotName', name);
    await page.click('#snapshotBtn');
    await page.locator('button[data-ok]').click();
  };
  await openSnapshots();
  await capture('January');
  await onDay('2026-02-15');
  await capture('Open tab');
  await page.reload();
  await openSnapshots();
  await capture('Fresh tab');
  const snapshots = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('wealthtrack:profiles')!)[0].snapshots);
  expect(snapshots[1].forecast).toEqual(snapshots[2].forecast);
  expect(snapshots[1].goalAchievementDates).toEqual(snapshots[2].goalAchievementDates);
  expect(snapshots[1].forecast[1].value).toBe(10000);
  for (const [date, expected] of [
    ['2026-01-24', 'Expected growth£10,000.00'],
    ['2026-02-01', 'Expected growth£11,600.00'],
    ['2027-06-15', 'forecast ended on 31/12/2026'],
  ]) {
    await onDay(date);
    await page.reload();
    await openSnapshots();
    await expandCard(page, 'Forecast Progress Check');
    await page.locator('#progressCheckSelect').selectOption({ index: 0 });
    await expect(page.locator('#progressCheckResult')).toContainText(expected);
  }
  await expect(page.locator('#progressCheckResult')).not.toContainText('Difference');
});

test('backfill assets and debts on a fresh profile without inventing projections', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await page.click('nav [data-target="snapshots"]');
  await expandCard(page, 'Save Snapshot');
  await page.click('#saveSnapshotCard summary');
  await page.fill('[name=titleText]', 'Year end');
  await page.fill('[name=pastDate]', '2020-12-31');
  await page.getByLabel('Balance name').fill('Savings');
  await page.getByLabel('Balance amount').fill('1200');
  await page.click('#addBalance');
  await page.getByLabel('Balance type').last().selectOption('Debt');
  await page.getByLabel('Balance name').last().fill('Loan');
  await page.getByLabel('Balance amount').last().fill('200');
  await page.click('#historicForm [type=submit]');
  await expect(page.locator('#modal-body')).toContainText('Historic snapshot saved');
  await page.reload();
  await expandCard(page, 'Snapshot History');
  await expect(page.locator('#snapshotUl')).toContainText('£1,000.00');
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('wealthtrack:profiles')!)[0]);
  expect(profile.snapshots[0].forecast).toBeUndefined();
  expect(profile.assets).toHaveLength(0);
  expect(profile.snapshots[0].value).toBe(1200);
});
