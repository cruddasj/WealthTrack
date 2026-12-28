import { fillGrowth } from './test-helpers';
import { test, expect } from '@playwright/test';
import { expandCard, setupE2ETest } from './test-helpers';

test.use({ deviceScaleFactor: 3, viewport: { width: 360, height: 800 } });

for (const [section, title, id] of [
  ['forecasts', 'Future Wealth', 'wealthChart'],
  ['snapshots', 'Snapshot History', 'snapshotChart'],
]) {
  test(`${title} keeps its size after rotation and a canvas reset`, async ({ page }) => {
    await setupE2ETest(page);
    await page.goto('/');
    await page.click('#menu-toggle');
    await page.click('nav button:has-text("Financial Inputs")');
    await expandCard(page, /^Assets$/);
    await page.click('#inputAdd');
    await page.fill('#assetName', 'Savings');
    await page.fill('#assetValue', '1234567');
    await fillGrowth(page, 0);
    await page.click('button:has-text("Add Asset")');
    await page.click('#menu-toggle');
    await page.click(`nav button[data-target="${section}"]`);
    if (section === 'snapshots') {
      await expandCard(page, 'Save Snapshot');
      await page.fill('#snapshotName', 'Initial');
      await page.click('#snapshotBtn');
      await page.click('button[data-ok]');
    }
    const card = await expandCard(page, title);
    const canvas = page.locator(`#${id}`);
    await expect(canvas).toBeVisible();

    const fits = () => canvas.evaluate((el: HTMLCanvasElement) => {
      const parent = el.parentElement!;
      const style = getComputedStyle(parent);
      const height = parent.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const scale = el.getContext('2d')!.getTransform();
      return Math.abs(el.clientWidth - parent.clientWidth) <= 1 &&
        Math.abs(el.clientHeight - height) <= 1 &&
        Math.abs(el.width / scale.a - parent.clientWidth) <= 1 &&
        Math.abs(el.height / scale.d - height) <= 1;
    });
    await expect.poll(fits).toBe(true);
    await page.setViewportSize({ width: 800, height: 360 });
    await expect.poll(fits).toBe(true);
    await card.locator('h3').first().click();
    await expect(canvas).toBeHidden();
    await page.setViewportSize({ width: 360, height: 800 });
    await card.locator('h3').first().click();
    await expect(canvas).toBeVisible();
    await expect.poll(fits).toBe(true);

    // Simulate the browser resetting the drawing context without a layout change.
    const scale = await canvas.evaluate((el: HTMLCanvasElement) => {
      const chart = (window as any).Chart.getChart(el);
      chart.stop();
      el.width = el.width;
      chart.draw();
      return el.getContext('2d')!.getTransform().a;
    });
    expect(scale).toBe(3);

    // A restored context should also redraw without waiting for user input.
    await canvas.evaluate((el: HTMLCanvasElement) => {
      el.width = el.width;
      el.dispatchEvent(new Event('contextrestored'));
    });
    await expect.poll(fits).toBe(true);
  });
}
