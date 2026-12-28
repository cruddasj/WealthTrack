import { test, expect } from '@playwright/test';

test.describe('Welcome and first-time guidance', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.clear();
    });
    await page.goto('/');
  });

  test('shows welcome guidance for first-time users and supports navigation from brand home', async ({
    page
  }) => {
    await expect(page.locator('#welcome')).toHaveClass(/active/);
    await expect(page.locator('#welcome h2')).toContainText('Welcome to WealthTrack');
    await expect(page.locator('#startNowBtn')).toBeInViewport();

    await page.locator('nav button[data-target="data-entry"]').click();
    await expect(page.locator('#data-entry')).toHaveClass(/active/);

    const modal = page.locator('#modal');
    if (await modal.isVisible()) {
        await page.locator('button[data-action="close-modal"]').click({ force: true }).catch(() => {});
    }

    // Brand home might be in mobile menu
    const isMobile = await page.evaluate(() => window.innerWidth < 768);
    if (isMobile) {
      await page.locator('#menu-toggle').click();
      await page.waitForTimeout(500); // Wait for menu
    }
    // Safari sometimes reports elements as outside viewport when they are conditionally visible
    await page.locator('#brandHome').dispatchEvent('click');
    await expect(page.locator('#data-entry')).toHaveClass(/active/);

    const welcomeSeen = await page.evaluate(() =>
      window.localStorage.getItem('wealthtrack:welcomeSeen')
    );
    expect(welcomeSeen).toBe('1');
  });

  test('hides and restores first-time content from layout settings', async ({ page }) => {
    await page.locator('nav button[data-target="settings"]').click();
    await expect(page.locator('#settings')).toHaveClass(/active/);

    const layoutCard = page
      .locator('.card')
      .filter({ has: page.locator('h3, h4', { hasText: 'Layout Settings' }) })
      .first();
    if (await layoutCard.evaluate((el) => el.classList.contains('collapsed'))) {
      await layoutCard.locator('h3, h4', { hasText: 'Layout Settings' }).first().click({ force: true });
    }

    const guidanceToggle = page.locator('label:has(#welcomeToggle) .toggle-track');
    await guidanceToggle.click();
    await expect(page.locator('nav button[data-target="welcome"]')).toHaveClass(/hidden/);

    await guidanceToggle.click();
    await expect(page.locator('nav button[data-target="welcome"]')).not.toHaveClass(/hidden/);
  });
});

test('mobile first balance opens directly and unlocks a forecast without a goal', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(page.locator('#welcome button').last()).toBeInViewport();
  await page.click('#startNowBtn');
  await expect(page.locator('#assetName')).toBeFocused();
  await expect(page.locator('#setupSteps')).toContainText('0/3');
  await page.fill('#assetName', 'Savings');
  await page.fill('#assetValue', '8000');
  await expect(page.locator('#assetForm details').first()).toHaveAttribute('id', 'returns');
  await page.click('#returns summary');
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#lowGrowth')).toBeVisible();
  await expect(page.locator('#assetTableBody tr')).toHaveCount(0);
  await page.fill('#lowGrowth', '-2');
  await page.fill('#highGrowth', '6');
  await page.fill('#assetReturn', '4');
  await expect(page.locator('#returns summary')).toContainText('-2% / 4% / 6%');
  const form = await page.locator('#assetForm').boundingBox();
  const goal = await page.locator('#data-entry .card').last().boundingBox();
  expect(form!.y + form!.height).toBeLessThan(goal!.y);
  await page.click('#assetForm button[type=submit]');
  await expect(page.locator('#setupSteps')).toContainText('1/3');
  await page.click('#setupSteps [data-action="setup-forecast"]');
  await expect(page.locator('#ForecastCard')).not.toHaveClass(/collapsed/);
  await expect(page.locator('#forecasts')).toBeVisible();
  await page.locator('#modal button[data-action="close-modal"]').last().click();
  await page.click('[data-view="data-entry"]');
  await page.locator('#setupSteps').getByText('Dismiss').click();
  await page.reload();
  await expect(page.locator('#setupSteps')).toBeHidden();
  await page.goto('/');
  await expect(page.locator('#overviewCards')).toContainText('£8,000.00');
  await page.locator('#overviewCards').getByText('Set a goal').click();
  await expect(page.locator('#goalValue')).toBeVisible();
});

test('welcome opens the existing import controls', async ({ page }) => {
  await page.goto('/');
  await page.click('[data-action="open-import"]');
  await expect(page.locator('label[for="importFile"]').first()).toBeInViewport();
});

test('overview distinguishes net worth changes from saved forecast comparisons', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:welcomeSeen', '1');
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Saver', value: 10000, dateAdded: Date.now(), return: 5, frequency: 'monthly', originalDeposit: 100 },
    ]));
    localStorage.setItem('wealthtrack:liabilities', JSON.stringify([{ name: 'Debt', value: 1000, dateAdded: Date.now() }]));
    localStorage.setItem('wealthtrack:goalValue', '12000');
    localStorage.setItem('wealthtrack:snapshots', JSON.stringify([
      { name: 'Opening', date: '2020-01-01', netWorth: 8500, assets: [], forecast: [
        { date: '2020-01-01', value: 8500 }, { date: '2099-01-01', value: 8500, growth: 0 },
      ] },
      { name: 'Historic', date: '2021-01-01', netWorth: 8900, assets: [] },
    ]));
  });
  await page.goto('/');
  const cards = page.locator('#overviewCards button');
  await expect(cards).toHaveCount(5);
  await expect(cards.nth(0)).toContainText('£9,000.00');
  await expect(cards.nth(0)).toContainText('+£100.00');
  await expect(cards.nth(1)).toContainText('75% · Expected');
  await expect(cards.nth(2)).toContainText('£100.00 out');
  await expect(cards.nth(3)).toContainText('+£500.00 ahead');
  await expect(cards.nth(4)).toContainText('Historic');
  await cards.nth(3).click();
  await expect(page.locator('#progressCheckSelect')).toHaveValue('2020-01-01');
  await expect(page.locator('#progressCheckResult')).toContainText('+£500.00');
});
