import { fillGrowth } from './test-helpers';
import { test, expect } from '@playwright/test';
import fs from 'fs';
import checkBackup from '../../scripts/validate-backup.cjs';
import path from 'path';
import { setupE2ETest, expandCard } from './test-helpers';

test.describe('Data portability', () => {
  test.beforeEach(async ({ page }) => {
    await setupE2ETest(page);
    await page.goto('/');
    await expect(page).toHaveTitle(/WealthTrack/);
  });

  async function navigateTo(page, section: string, sectionId: string) {
    // Sometimes mobile menu might be hiding the nav, we can click using force, but we might need to wait for overlays.
    // Also, if modal is overlaying, we should ensure it's closed.
    const modal = page.locator('#modal');
    if (await modal.isVisible()) {
        await page.locator('button[data-action="close-modal"]').click({ force: true }).catch(() => {});
    }
    await page.locator('nav').locator('button', { hasText: section }).click({ force: true });
    await expect(page.locator(sectionId)).toHaveClass(/active/);
  }

  async function addAsset(page, name: string, value: string) {
    await navigateTo(page, 'Financial Inputs', '#data-entry');
    await expandCard(page, 'Assets');
    await page.fill('#assetName', name);
    await page.fill('#assetValue', value);
    await fillGrowth(page, 0);
    await page.click('button:has-text("Add Asset")');
    await expect(page.locator('#assetTableBody')).toContainText(name);
  }

  test('exports selected profiles and re-imports them', async ({ page }, testInfo) => {
    await addAsset(page, 'Default Export Asset', '1200');

    await navigateTo(page, 'Settings & Data', '#settings');
    await expandCard(page, 'Profiles');
    await page.click('#addProfileBtn', { force: true });
    await page.fill('input[data-input]', 'Travel Fund');
    await page.click('button[data-ok]');
    await page.selectOption('#profileSelect', { label: 'Travel Fund' });

    await addAsset(page, 'Travel Export Asset', '2400');

    await navigateTo(page, 'Settings & Data', '#settings');
    await expandCard(page, 'Export Data');

    await page.click('#exportProfileToggle');
    const travelFundOption = page
      .locator('#exportProfileOptions label')
      .filter({ hasText: 'Travel Fund' })
      .first();
    await travelFundOption.locator('input[type="checkbox"]').uncheck();
    await expect(page.locator('#exportProfileSummary')).toContainText('Default');

    // Close the dropdown menu if it's overlaying the export button
    await page.keyboard.press('Escape');

    const downloadPromise = page.waitForEvent('download');
    await page.click('#exportBtn');
    const download = await downloadPromise;

    const exportPath = path.join(testInfo.outputDir, download.suggestedFilename());
    await download.saveAs(exportPath);
    expect(fs.existsSync(exportPath)).toBeTruthy();
    const backup = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
    expect(checkBackup(backup)).toBeNull();
    expect(backup.profiles[0].assets[0]).toMatchObject({
      dataSource: 'manual', valuationDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });

    const modal = page.locator('#modal');
    if (await modal.isVisible()) {
        await page.locator('button[data-action="close-modal"]').click({ force: true }).catch(() => {});
    }

    await expandCard(page, 'Reset App');
    await page.click('button[data-action="clear-data"]');
    await page.click('button[data-confirm]');

    await expect(page.locator('#assetTableBody')).not.toContainText('Default Export Asset');

    await navigateTo(page, 'Settings & Data', '#settings');
    await expandCard(page, 'Import Data');
    await page.setInputFiles('#importFile', exportPath);

    await expect(page.locator('#importProfileSummary')).toContainText(/(Default|All profiles selected)/);
    await expect(page.locator('#importProfileOptions')).toContainText('Default');
    await expect(page.locator('#importProfileOptions')).not.toContainText('Travel Fund');

    await page.selectOption('#importMode', 'replace');
    await page.click('button[data-action="import-data"]');
    await page.click('#modal [data-confirm]');
    await page.click('button[data-ok]');

    await expect(page.locator('#data-entry')).toHaveClass(/active/);
    await expect(page.locator('#assetTableBody')).toContainText('Default Export Asset');
    await expect(page.locator('#assetTableBody')).not.toContainText('Travel Export Asset');

    await navigateTo(page, 'Settings & Data', '#settings');
    await expandCard(page, 'Profiles');
    await expect(page.locator('#profileSelect')).toContainText('Default');
    await expect(page.locator('#profileSelect')).not.toContainText('Travel Fund');
  });

  test('restores the exported asset details, selections and font', async ({ page }) => {
    const asset = {
      name: 'Regular saver', value: 1000, portfolioIcon: 'Bank', dateAdded: 1700000000000,
      depositLimit: 12, originalDeposit: 100, frequency: 'monthly', cashAtMaturity: false,
      return: 5, lowGrowth: 3, highGrowth: 6, annualFeeCap: 25, annualFeeRate: 0.2,
      excludeNetCashflow: true, includeInPassive: true,
    };
    const profile = {
      id: 123, name: 'Saver', scenarioEventsEnabled: false,
      passiveIncomeAssetSelection: [asset.dateAdded],
      assets: [asset, { name: 'Cash', dateAdded: asset.dateAdded + 1, value: 500 }],
      snapshots: [{ name: 'Opening', date: '2025-01-01', assets: [asset], value: 1000 }],
    };
    await page.evaluate(profile => {
      localStorage.setItem('wealthtrack:profiles', JSON.stringify([profile]));
      localStorage.setItem('wealthtrack:font', 'Lato');
    }, profile);
    await page.reload();
    await navigateTo(page, 'Settings & Data', '#settings');
    await expandCard(page, 'Export Data');
    const pending = page.waitForEvent('download');
    await page.click('#exportBtn');
    const file = await (await pending).path();
    const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(checkBackup(backup)).toBeNull();
    expect(backup).toMatchObject({
      schemaVersion: 1, currency: 'GBP', appVersion: await page.locator('[data-app-version]').textContent(),
    });
    const keys = backup.profiles[0].assets.map(a => a.assetKey);
    expect(new Set(keys).size).toBe(2);
    expect(backup.profiles[0].assets[0]).toMatchObject({ valuationDate: null, dataSource: 'unknown' });
    await page.click("#modal [data-ok]");
    const again = page.waitForEvent('download');
    await page.click('#exportBtn');
    const second = JSON.parse(fs.readFileSync(await (await again).path(), 'utf8'));
    expect(second.profiles[0].assets.map(a => a.assetKey)).toEqual(keys);
    expect(backup).toMatchObject({ font: 'Lato', profiles: [profile], activeProfileId: 123 });

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await navigateTo(page, 'Settings & Data', '#settings');
    await expandCard(page, 'Import Data');
    await page.setInputFiles('#importFile', {
      name: 'backup.json', mimeType: 'application/json', buffer: fs.readFileSync(file),
    });
    await expect(page.locator('#importProfileOptions')).toContainText('Saver');
    await page.selectOption('#importMode', 'replace');
    await page.click('button[data-action="import-data"]');
    await page.click('#modal [data-confirm]');
    await page.click('button[data-ok]');
    await page.reload();
    await expect(page.locator('#fontSelect')).toHaveValue('Lato');
    await expect(page.locator('#scenarioEventsToggle')).not.toBeChecked();
    const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('wealthtrack:profiles')!));
    expect(restored).toMatchObject(backup.profiles);
  });

  test('can back up preferences before adding financial records', async ({ page }) => {
    await navigateTo(page, 'Settings & Data', '#settings');
    await expandCard(page, 'Layout Settings');
    await page.selectOption('#fontSelect', 'Roboto');
    await expandCard(page, 'Export Data');
    const pending = page.waitForEvent('download');
    await page.click('#exportBtn');
    const file = await (await pending).path();
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toMatchObject({
      font: 'Roboto', profiles: [{ assets: [] }],
    });
  });
});

test('review can cancel replacement and keep local data when importing a matching profile', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await page.click('nav [data-target="settings"]');
  await expandCard(page, 'Import Data');
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('wealthtrack:profiles')!));
  const before = await read();
  const incoming = { ...before[0], assets: [{ name: 'Imported cash', value: 123 }] };
  await page.setInputFiles('#importFile', {
    name: 'copy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(incoming)),
  });
  await expect(page.locator('#importProfileOptions')).toContainText('Default');
  await expect(page.locator('#importMode')).toHaveValue('add');
  await page.selectOption('#importMode', 'replace');
  await page.click('[data-action="import-data"]');
  await expect(page.locator('#modal')).toContainText('Replace all local profiles?');
  await page.click('#modal [data-cancel]');
  expect(await read()).toEqual(before);
  await page.selectOption('#importMode', 'add');
  await page.click('[data-action="import-data"]');
  await expect(page.locator('#modal')).toContainText('Default (2)');
  await page.click('#modal [data-confirm]');
  await page.click('#modal [data-ok]');
  const after = await read();
  expect(after).toHaveLength(2);
  expect(after[0]).toEqual(before[0]);
  expect(after[1].id).not.toEqual(before[0].id);
  await expect(page.locator('#assetTableBody')).toContainText('Imported cash');
});

test('legacy profiles without IDs keep the reviewed selection', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await page.click('nav [data-target="settings"]');
  await expandCard(page, 'Import Data');
  await page.setInputFiles('#importFile', {
    name: 'legacy.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ profiles: [{ name: 'Skip', assets: [] }, { name: 'Keep', assets: [] }] })),
  });
  await expect(page.locator('#importProfileOptions')).toContainText('Keep');
  await page.click('#importProfileToggle');
  await page.locator('#importProfileOptions label').filter({ hasText: 'Skip' }).click();
  await page.click('#importProfileToggle');
  await page.click('[data-action="import-data"]');
  await expect(page.locator('.import-review li')).toHaveCount(1);
  await expect(page.locator('.import-review li')).toContainText('Keep');
});

test('preview selected changes, merge by ID and undo after a reload', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('wealthtrack:profiles')!));
  const example = JSON.parse(fs.readFileSync('examples/financial-import.json', 'utf8'));
  const local = { ...example.profiles[0], name: 'Local' };
  await page.evaluate(profile => localStorage.setItem('wealthtrack:profiles', JSON.stringify([profile])), local);
  await page.reload();
  const original = await read();
  const incoming = example.profiles[0];
  incoming.assets[0] = { ...incoming.assets[0], name: 'Other name', value: 250, return: 3.5, valuationDate: '2026-01-02' };
  incoming.snapshots = [{ name: 'January', date: '2026-01-01T00:00:00Z', value: 100, assets: [{ name: 'Saver', value: 100 }] }];
  await page.click('nav [data-target="settings"]');
  await expandCard(page, 'Import Data');
  await page.setInputFiles('#importFile', {
    name: 'merge.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(example)),
  });
  await expect(page.locator('#importProfileOptions')).toContainText('Example');
  await page.selectOption('#importMode', 'merge');
  await page.click('[data-action="import-data"]');
  const review = page.locator('.import-review');
  await expect(review).toContainText('WealthTrack 1.2.28');
  await expect(review).toContainText('After selection £250.00');
  await expect(review.getByRole('checkbox', { name: /Growth/ })).not.toBeChecked();
  await review.getByRole('checkbox', { name: /January/ }).check();
  expect(await read()).toEqual(original);
  await page.click('#modal [data-confirm]');
  await page.click('#modal [data-ok]');
  expect((await read())[0]).toMatchObject({ name: 'Local', assets: [{ name: 'Example saver', value: 250, return: 3 }],
    snapshots: [{ name: 'January' }] });
  await page.reload();
  await page.click('nav [data-target="settings"]');
  await expandCard(page, 'Import Data');
  await expect(page.locator('#importRecoverySummary')).toContainText('2 changes applied');
  await page.click('#undoImport');
  await page.click('#modal [data-confirm]');
  await expect.poll(read).toEqual(original);
  expect(await page.evaluate(() => localStorage.getItem('wealthtrack:importRecovery'))).toBeNull();
});

test('a failed recovery write prevents replacement', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await page.click('nav [data-target="settings"]');
  await expandCard(page, 'Import Data');
  await page.setInputFiles('#importFile', 'examples/financial-import.json');
  await expect(page.locator('#importProfileOptions')).toContainText('Example');
  await page.selectOption('#importMode', 'replace');
  await page.click('[data-action="import-data"]');
  const original = await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === 'wealthtrack:importRecovery') throw new DOMException('Full', 'QuotaExceededError');
      set.call(this, name, value);
    };
    return localStorage.getItem('wealthtrack:profiles');
  });
  await page.click('#modal [data-confirm]');
  await expect(page.locator('#modal')).toContainText('No changes made');
  expect(await page.evaluate(() => localStorage.getItem('wealthtrack:profiles'))).toBe(original);
});

test('on a phone, replacement saves a removable recovery point without affecting the restored profile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await setupE2ETest(page);
  await page.goto('/');
  await page.evaluate(() => (window as any).navigateTo('settings'));
  await expandCard(page, 'Import Data');
  await page.setInputFiles('#importFile', 'examples/financial-import.json');
  await expect(page.locator('#importProfileOptions')).toContainText('Example');
  await page.selectOption('#importMode', 'replace');
  await page.click('[data-action="import-data"]');
  await expect(page.locator('.import-review')).toContainText('Removed profiles: Default');
  expect(await page.locator('.import-review').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.click('#modal [data-confirm]');
  await page.click('#modal [data-ok]');
  await page.evaluate(() => (window as any).navigateTo('settings'));
  await expandCard(page, 'Import Data');
  await page.click('#removeRecovery');
  await page.click('#modal [data-confirm]');
  await expect(page.locator('#importRecovery')).toBeHidden();
  const result = await page.evaluate(() => ({
    recovery: localStorage.getItem('wealthtrack:importRecovery'),
    name: JSON.parse(localStorage.getItem('wealthtrack:profiles')!)[0].name,
  }));
  expect(result).toEqual({ recovery: null, name: 'Example' });
});
