import { fillGrowth } from './test-helpers';
import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test.describe('Settings & Data', () => {
  test.beforeEach(async ({ page }) => {
    await setupE2ETest(page);
    await page.goto('/');

    // Navigate to Settings
    await page.locator('nav').locator('button', { hasText: 'Settings & Data' }).click();
    await expect(page.locator('#settings')).toHaveClass(/active/);
    await page.waitForTimeout(500);
  });

  test('Profile Management', async ({ page }) => {
    await page.waitForTimeout(1000);
    await expandCard(page, 'Profiles');

    // Add Profile
    await page.click('#addProfileBtn', { force: true });
    await page.fill('input[data-input]', 'Secondary Profile');
    await page.click('button:has-text("OK")');
    await expect(page.locator('#profileSelect')).toContainText('Secondary Profile');

    // Rename Profile
    await page.click('#renameProfileBtn', { force: true });
    await page.fill('input[data-input]', 'Renamed Profile');
    await page.locator('button[data-ok]').click();

    // Wait for the modal to close and the select options to be updated
    await expect(page.locator('#modal')).toBeHidden();
    await expect(page.locator('#profileSelect')).toContainText('Renamed Profile');

    // Wait for the modal from renaming to close fully
    await expect(page.locator('#modal')).toBeHidden();

    // Wait for the select options to be populated with Renamed Profile
    await expect(page.locator('#profileSelect option', { hasText: 'Renamed Profile' })).toHaveCount(1);

    // There is no "Default" profile when we rename it since it was the only profile and we renamed it!
    // We should add a new profile instead to switch to.

    // Add another profile to switch to
    await page.click('#addProfileBtn', { force: true });
    await page.fill('input[data-input]', 'Another Profile');
    await page.locator('button[data-ok]').click();
    await expect(page.locator('#modal')).toBeHidden();

    await expect(page.locator('#profileSelect option', { hasText: 'Another Profile' })).toHaveCount(1);

    // Switch Profile
    await page.locator('#profileSelect').selectOption({ label: 'Renamed Profile' });
    await expect(page.locator('#modal')).toBeVisible({ timeout: 1000 }).catch(() => {});
    if (await page.locator('#modal').isVisible()) {
        await page.locator('button[data-ok]').click();
        await expect(page.locator('#modal')).toBeHidden();
    }
    await page.waitForTimeout(500);

    // Switch back to delete Renamed Profile
    await page.locator('#profileSelect').selectOption({ label: 'Renamed Profile' });
    await expect(page.locator('#modal')).toBeVisible({ timeout: 1000 }).catch(() => {});
    if (await page.locator('#modal').isVisible()) {
        await page.locator('button[data-ok]').click();
        await expect(page.locator('#modal')).toBeHidden();
    }
    await page.waitForTimeout(500);

    // Delete Profile (Renamed Profile)
    await page.click('#deleteProfileBtn', { force: true });
    await page.locator('button[data-confirm]').click();
    await expect(page.locator('#profileSelect')).not.toContainText('Renamed Profile');
  });

  test('UK Tax Settings', async ({ page }) => {
    await expandCard(page, 'UK Tax Settings');

    await page.selectOption('#taxBandSelect', 'higher');
    await page.fill('#taxIncomeAllowance', '500');
    await page.dispatchEvent('#taxIncomeAllowance', 'change'); // Trigger the 'change' event manually if needed

    await expect(page.locator('#taxBandSummary')).toContainText('Higher rate (40%)');
    await expect(page.locator('#taxAllowanceSummary')).toContainText('Savings: £500.00');

    // Verify it persists by reloading
    await page.reload();
    await page.locator('nav').locator('button', { hasText: 'Settings & Data' }).click();
    await page.waitForTimeout(500);
    await expandCard(page, 'UK Tax Settings');
    await expect(page.locator('#taxBandSelect')).toHaveValue('higher');
    await expect(page.locator('#taxIncomeAllowance')).toHaveValue('500');
  });

  test('font choices match Browser Explorer and persist independently of theme', async ({ page }) => {
    await expandCard(page, 'Layout Settings');
    const picker = page.getByLabel('Font', { exact: true });
    const fonts = ['System', 'Roboto', 'Open Sans', 'Lato', 'DM Sans'];
    await expect(picker.locator('option')).toHaveText(fonts);
    await expect(picker).toHaveValue('Open Sans');
    await page.setViewportSize({ width: 320, height: 720 });
    for (const font of fonts) {
      await picker.selectOption(font);
      const family = await picker.evaluate(el => getComputedStyle(el).fontFamily);
      expect(family.split(',')[0].replaceAll('"', '').replace(/ Variable$/, ''))
        .toBe(font === 'System' ? 'system-ui' : font);
      await expect(page.locator('body')).toHaveCSS('font-family', family);
      expect(await page.evaluate(() => (window as any).Chart.defaults.font.family)).toBe(family);
      if (font !== 'System') {
        for (const weight of [400, 700]) {
          expect(await page.evaluate(async ([weight, family]) =>
            (await document.fonts.load(`${weight} 16px ${family}`, 'WealthTrack')).length,
          [weight, family])).toBeGreaterThan(0);
        }
      }
    }
    await page.selectOption('#themeSelect', 'glass');
    await page.reload();
    await expect(picker).toHaveValue('DM Sans');
    await page.evaluate(() => localStorage.setItem('wealthtrack:font', 'Unknown'));
    await page.reload();
    await expect(picker).toHaveValue('Open Sans');
  });

  test('Layout Settings', async ({ page }) => {
    await expandCard(page, 'Layout Settings');

    // Theme choice
    await page.selectOption('#themeSelect', 'inverted');
    await expect(page.locator('html')).toHaveClass(/theme-inverted/);

    // Sticky nav
    const stickyToggle = page.locator('label:has(#mobileNavStickyToggle) .toggle-track');
    await stickyToggle.click();
    await expect(page.locator('body')).toHaveClass(/mobile-header-static/);
    await stickyToggle.click();
    await expect(page.locator('body')).not.toHaveClass(/mobile-header-static/);

    // First-time guidance
    const guidanceToggle = page.locator('label:has(#welcomeToggle) .toggle-track');
    await guidanceToggle.click();
    await expect(page.locator('nav button[data-target="welcome"]')).not.toHaveClass(/hidden/);
    await guidanceToggle.click();
    await expect(page.locator('nav button[data-target="welcome"]')).toHaveClass(/hidden/);
  });

  test('App Reset', async ({ page }) => {
    await expandCard(page, 'Reset App');

    // Add some data first to see if it clears
    await page.locator('nav').locator('button', { hasText: 'Financial Inputs' }).click();
    await page.fill('#assetName', 'Temp Asset');
    await page.fill('#assetValue', '1000');
    await fillGrowth(page, 0);
    await page.click('button:has-text("Add Asset")');

    await page.locator('nav').locator('button', { hasText: 'Settings & Data' }).click();
    await page.waitForTimeout(500);
    await expandCard(page, 'Reset App');

    await page.click('button:has-text("Clear Data")');
    await page.locator('button[data-confirm]').click();

    // App reloads. Check if data is gone.
    await expect(page.locator('#assetTableBody')).not.toContainText('Temp Asset');
  });
});

test('switching profiles and reloading keeps zero rates and disabled scenarios separate', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('wealthtrack:profiles', JSON.stringify([
      { id: 1, name: 'Legacy', goalValue: 1000 },
      { id: 2, name: 'Custom', goalValue: 2000, inflationRate: 0,
        fireWithdrawalRate: 3, scenarioEventsEnabled: false },
    ]));
    localStorage.setItem('wealthtrack:activeProfile', '1');
  });
  await page.reload();
  await page.locator('nav [data-target="settings"]').click();
  await expandCard(page, 'Profiles');
  const select = page.locator('#profileSelect');
  for (const id of ['2', '1', '2']) {
    await select.selectOption(id);
    await page.locator('#modal [data-ok]').click();
    await expect(page.locator('#goalValue')).toHaveValue(id === '2' ? '2000' : '1000');
    await expect(page.locator('#inflationRate')).toHaveValue(id === '2' ? '0' : '2.5');
    await expect(page.locator('#fireWithdrawalRate')).toHaveValue(id === '2' ? '3' : '4');
    await expect(page.locator('#scenarioEventsToggle')).toBeChecked({ checked: id === '1' });
  }
  await page.reload();
  await expect(select).toHaveValue('2');
  await expect(page.locator('#inflationRate')).toHaveValue('0');
  await expect(page.locator('#scenarioEventsToggle')).not.toBeChecked();
});

test.describe('Default profile receipt history', () => {
  const receiptHistory = [{
    month: '2027-01',
    estimates: [{ key: 'closed-saver', name: 'Closed saver', pence: 1000 }],
    payments: [{ key: 'closed-saver', date: '2027-01-10', kind: 'Interest', pence: 1234 }],
  }];

  for (const { label, incomeMonths } of [
    { label: 'with receipts', incomeMonths: receiptHistory },
    { label: 'with empty history', incomeMonths: [] },
    { label: 'without history', incomeMonths: undefined },
  ]) {
    test(`adding a profile preserves Default only when it has data (${label})`, async ({ page }) => {
      await setupE2ETest(page);
      await page.clock.setFixedTime(new Date(2027, 0, 15, 12));
      await page.addInitScript((history) => {
        if (!localStorage.getItem('wealthtrack:profiles')) {
          localStorage.setItem('wealthtrack:profiles', JSON.stringify([
            { id: 1, name: 'Default', assets: [], incomeMonths: history },
          ]));
          localStorage.setItem('wealthtrack:activeProfile', '1');
        }
      }, incomeMonths);
      await page.goto('/');
      await page.locator('nav [data-target="settings"]').click();
      await expandCard(page, 'Profiles');
      await page.click('#addProfileBtn');
      await page.fill('input[data-input]', 'Second profile');
      await page.locator('#modal [data-ok]').click();
      await expect(page.locator('#modal')).toBeHidden();

      const select = page.locator('#profileSelect');
      const keepDefault = !!incomeMonths?.length;
      const names = keepDefault ? ['Default', 'Second profile'] : ['Second profile'];
      await expect(select.locator('option')).toHaveText(names);
      await page.reload();
      await expect(select.locator('option')).toHaveText(names);

      if (keepDefault) {
        await page.locator('nav [data-target="settings"]').click();
        await expandCard(page, 'Profiles');
        await select.selectOption('1');
        await page.locator('#modal [data-ok]').click();
        await page.locator('nav [data-target="portfolio-analysis"]').click();
        await expandCard(page, 'Actual vs estimated income');
        await expect(page.locator('#receiptSummary')).toContainText('Received · £12.34');
        const profile = await page.evaluate(() =>
          JSON.parse(localStorage.getItem('wealthtrack:profiles')!).find(p => p.id === 1));
        expect(profile.incomeMonths).toEqual(receiptHistory);
        expect(profile.assets).toEqual([]);
      }
    });
  }
});
