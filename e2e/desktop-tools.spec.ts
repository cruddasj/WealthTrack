import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test.use({ viewport: { width: 1280, height: 800 } });
test.beforeEach(async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:assets', JSON.stringify(['Pension', 'Savings'].map((name, i) => ({
      name, value: (i + 1) * 1000, dateAdded: Date.now(), return: 5, lowGrowth: 1, highGrowth: 9,
    }))));
  });
  await page.goto('/');
});

test('shortcuts focus a form or search and retain the full category total', async ({ page }) => {
  const shortcuts = page.locator('#inputShortcuts');
  await shortcuts.getByText('Income').click();
  await expect(page.locator('#incomeName')).toBeFocused();
  const assets = shortcuts.getByRole('button', { name: /Assets/ });
  await expect(assets).toContainText('£3,000.00');
  await assets.click();
  const search = page.getByRole('searchbox', { name: 'Search assets' });
  await expect(search).toBeFocused();
  await search.fill('PENS');
  await expect(page.locator('#assetTableBody tr:visible')).toHaveText([/Pension/]);
  await expect(page.locator('.selected-input .input-tools strong')).toHaveText('£1,000.00');
  await expect(assets).toContainText('£3,000.00');
  await search.clear();
  await expect(page.locator('#assetTableBody tr:visible')).toHaveCount(2);
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(shortcuts).toBeHidden();
});

test('browse a forecast by keyboard or point and dismiss it', async ({ page }) => {
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Wealth');
  await page.locator('.forecast-ranges').getByText('1Y').click();
  const explore = page.getByRole('button', { name: 'Explore months' });
  await page.setViewportSize({ width: 1024, height: 600 });
  await explore.press('Enter');
  const sheet = page.locator('#forecastSheet');
  await expect(sheet).toBeVisible();
  await expect(page.locator('#prevMonth')).toBeDisabled();
  const chart = page.locator('#wealthChart');
  await expect.poll(() => chart.evaluate(el => {
    const y = el.getBoundingClientRect().top + (window as any).Chart.getChart(el).getDatasetMeta(1).data[0].y;
    return y >= 0 && y <= window.innerHeight;
  })).toBe(true);
  const date = page.locator('#sheetDate');
  const start = await date.innerText();
  await page.keyboard.press('ArrowRight');
  await expect(date).not.toHaveText(start);
  await page.keyboard.press('ArrowLeft');
  await expect(date).toHaveText(start);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(explore).toBeFocused();
  await chart.scrollIntoViewIfNeeded();
  const point = await chart.evaluate(el => {
    const chart = (window as any).Chart.getChart(el);
    chart.stop();
    chart.update('none');
    const { x, y } = chart.getDatasetMeta(1).data[9];
    return { x, y };
  });
  await chart.click({ position: point });
  await expect(sheet).toBeVisible();
  await expect(page.locator('#sheetRows')).toContainText('Savings');
  const bounds = (await sheet.boundingBox())!;
  expect(bounds.x + bounds.width).toBeLessThan((await chart.boundingBox())!.x + point.x);
  await page.mouse.click(980, 300);
  await expect(sheet).toBeHidden();
});

test('allocation rows sit beside the chart and highlight the matching segment', async ({ page }) => {
  await page.click('nav [data-target="portfolio-analysis"]');
  await expandCard(page, 'Portfolio Allocation');
  const ring = page.locator('#assetBreakdownChart');
  const rows = page.locator('#assetBreakdownLegend button');
  const active = () => ring.evaluate(el => (window as any).Chart.getChart(el).getActiveElements().map((p: { index: number }) => p.index));
  const bounds = (await ring.boundingBox())!;
  expect((await rows.first().boundingBox())!.x).toBeGreaterThan(bounds.x + bounds.width);
  await rows.first().hover();
  await expect.poll(active).toEqual([0]);
  await page.mouse.move(0, 0);
  await expect.poll(active).toEqual([]);
  await rows.last().focus();
  await expect.poll(active).toEqual([1]);
  await page.keyboard.press('Enter');
  await expect(rows.last()).toHaveAttribute('aria-pressed', 'false');
});
