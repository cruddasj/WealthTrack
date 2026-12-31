import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test.describe('Menu Navigation', () => {
  test.beforeEach(async ({ page }) => {
    // Disable onboarding and welcome via localStorage
    await page.addInitScript(() => {
      window.localStorage.setItem('wealthtrack:welcomeSeen', '1');
      window.localStorage.setItem('wealthtrack:onboardDataSeen', '1');
      window.localStorage.setItem('wealthtrack:forecastTipSeen', '1');
      window.localStorage.setItem('wealthtrack:welcomeDisabled', '0'); // KEEP IT ENABLED
    });

    // Go to the starting URL
    await page.goto('/');
    // Check we loaded correctly
    await expect(page).toHaveTitle(/WealthTrack/);
  });

  test('Navigate through main menu sections', async ({ page }) => {
    async function dismissModals() {
      const closeModalBtn = page.locator('.modal-close');
      if (await closeModalBtn.isVisible()) {
        await closeModalBtn.click();
      }
    }

    // Wait for the modal if present and dismiss it if it blocks
    await dismissModals();

    // Close mobile menu if present and opened to avoid intercepting clicks
    const menuToggle = page.locator('#menu-toggle');
    if (await menuToggle.isVisible()) {
      await menuToggle.click({ force: true });
    }

    // Wait for any initial animations
    await page.waitForTimeout(1000);

    // Go to Welcome
    await page.locator('nav').locator('button', { hasText: 'Welcome' }).click();
    await expect(page.locator('#welcome')).toHaveClass(/active/);
    await dismissModals();

    // Wait for the animation to complete
    await page.waitForTimeout(1000);

    // Go to Data Entry (Financial Inputs)
    await page.locator('nav').locator('button', { hasText: 'Financial Inputs' }).click();
    await expect(page.locator('#data-entry')).toHaveClass(/active/);
    await dismissModals();

    // Wait for the animation to complete
    await page.waitForTimeout(1000);

    // Go to Calculators
    await page.locator('nav').locator('button', { hasText: 'Calculators' }).click();
    await expect(page.locator('#calculators')).toHaveClass(/active/);
    await dismissModals();

    // Go to Settings
    await page.locator('nav').locator('button', { hasText: 'Settings & Data' }).click();
    await expect(page.locator('#settings')).toHaveClass(/active/);
    await dismissModals();
  });

  test('Mobile menu overlay keeps content visible with blur', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    const menuToggle = page.locator('#menu-toggle');
    await expect(menuToggle).toBeVisible();
    await menuToggle.click();

    const overlay = page.locator('#overlay');
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveClass(/backdrop-blur-sm/);

    const overlayStyles = await overlay.evaluate((element) => {
      const computed = window.getComputedStyle(element);
      return {
        backgroundColor: computed.backgroundColor,
        backdropFilter: computed.backdropFilter,
        webkitBackdropFilter: computed.webkitBackdropFilter
      };
    });

    expect(overlayStyles.backgroundColor).not.toBe('rgb(0, 0, 0)');
    expect(
      overlayStyles.backdropFilter.includes('blur(') ||
        overlayStyles.webkitBackdropFilter.includes('blur(')
    ).toBe(true);
  });

  test('Mobile menu navigation functionality', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    const sidebar = page.locator('#sidebar');
    const menuToggle = page.locator('#menu-toggle');

    // Initially hidden (off-screen)
    await expect(sidebar).toHaveClass(/-translate-x-full/);

    // Open menu
    await menuToggle.click();
    await expect(sidebar).not.toHaveClass(/-translate-x-full/);

    // Navigate to Settings & Data
    await page.locator('nav').locator('button', { hasText: 'Settings & Data' }).click();
    await expect(page.locator('#settings')).toHaveClass(/active/);

    // Menu should close after navigation
    await expect(sidebar).toHaveClass(/-translate-x-full/);
  });
});

test('phone navigation and profile dialogs fit a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await setupE2ETest(page);
  await page.goto('/');
  await page.evaluate(() => {
    document.body.style.setProperty('--mobile-safe-area-top', '20px');
    window.dispatchEvent(new Event('resize'));
  });
  const header = await page.locator('#mobileHeader').boundingBox();
  await expect(page.locator('body')).toHaveCSS('--mobile-header-offset', header!.height + 'px');
  const menu = page.getByRole('button', { name: 'Main menu' });
  await expect(menu).toBeVisible();
  await page.locator('[data-category="income"]').click();
  await page.locator('#inputAdd').click();
  const field = page.locator('#incomeName');
  await expect(field).toBeVisible();
  expect((await field.boundingBox())!.width).toBeGreaterThan(250);
  await expect(field).toHaveCSS('font-size', '16px');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#sidebar button', { hasText: 'Settings' }).click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expandCard(page, 'Profiles');
  await page.locator('#addProfileBtnMobile').click();
  const close = page.getByRole('button', { name: 'Close dialog' });
  await expect(close).toBeVisible();
  for (const button of [menu, close]) {
    const bounds = await button.boundingBox();
    expect(bounds!.width).toBeGreaterThanOrEqual(44);
    expect(bounds!.height).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 568, height: 320 });
  const panel = page.locator('.modal-panel');
  await expect(panel).toBeInViewport({ ratio: 1 });
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await close.click();
  await expect(panel).toBeHidden();
});

test('page headings match Financial Inputs across viewport sizes', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  for (const width of [320, 360, 375, 390, 430, 767, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const reference = await page.locator('#data-entry > h2').evaluate(el => getComputedStyle(el).fontSize);
    const sizes = await page.locator('.content-section > h2').evaluateAll(headings =>
      headings.map(el => getComputedStyle(el).fontSize));
    expect(new Set(sizes)).toEqual(new Set([reference]));
    if (width >= 768) {
      await expect(page.locator('#inputAdd')).toBeHidden();
      continue;
    }
    expect(parseFloat(reference)).toBeGreaterThanOrEqual(24);
    for (const tab of await page.locator('#inputTabs button').all()) {
      await tab.click();
      const title = (await page.locator('#data-entry > h2').boundingBox())!;
      const add = (await page.locator('#inputAdd').boundingBox())!;
      expect(title.height).toBeLessThan(parseFloat(reference) * 1.3);
      expect(add.x + add.width).toBeLessThanOrEqual(width);
      expect(add.height).toBeGreaterThanOrEqual(44);
      const goal = (await page.locator('.input-goal').boundingBox())!;
      const tabs = (await page.locator('#inputTabs').boundingBox())!;
      const panel = (await page.locator('.selected-input').boundingBox())!;
      expect(goal.y).toBeGreaterThanOrEqual(title.y + title.height);
      expect(tabs.y).toBeGreaterThanOrEqual(goal.y + goal.height);
      expect(add.y).toBeGreaterThanOrEqual(tabs.y + tabs.height);
      expect(panel.y).toBeGreaterThanOrEqual(add.y + add.height);
      expect(add.width).toBeCloseTo(tabs.width);
      await expect(page.locator('#inputAdd')).toHaveText('+ Add ' + await tab.getAttribute('data-category'));
    }
  }
});
