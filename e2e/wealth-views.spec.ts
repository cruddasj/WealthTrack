import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test('goal range, first crossing and reset use the forecast data', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:goalValue', '12000');
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Savings', dateAdded: Date.now(), value: 10000, return: 5, lowGrowth: 3, highGrowth: 7 },
    ]));
  });
  await page.goto('/');
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Wealth');
  const chartState = () => page.locator('#wealthChart').evaluate(canvas => {
    const chart = (window as any).Chart.getChart(canvas);
    const points = chart.data.datasets[1].data;
    const hit = points.find((p: any) => p.y >= 12000);
    return {
      date: new Date(hit.x).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
      end: points.findIndex((p: any) => +p.x === chart.scales.x.max),
    };
  });
  const original = await chartState();
  expect(original.end).toBeGreaterThan(12);
  await expect(page.locator('#forecastOverview .wealth-headline')).toHaveText(original.date);
  await page.getByRole('button', { name: '1Y', exact: true }).click();
  expect((await chartState()).end).toBe(12);
  await page.click('#wealthChartReset');
  expect(await chartState()).toEqual(original);
});

test('automatic icon responds to the name and an edit persists after reload', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'SIPP');
  await expect(page.locator('#assetIcon .icon-preview')).toContainText('Pension');
  await page.fill('#assetValue', '10000');
  await page.click('button:has-text("Add Asset")');
  await page.click('button[data-action="edit-asset"]');
  await page.locator('#editAssetIcon label').filter({ hasText: 'Property' }).click();
  await page.click('#modal button:has-text("Save Changes")');
  await expect(page.locator('#editAssetIcon')).toBeHidden();
  await page.reload();
  await page.click('nav [data-target="portfolio-analysis"]');
  const row = page.locator('#assetBreakdownLegend button').first();
  await expect(row.locator('.fa-house')).toHaveCount(1);
  await expect(row).toContainText('100%');
  await row.click();
  await expect(row).toHaveAttribute('aria-pressed', 'false');
});

test('snapshot list and annual chart use the correct comparisons', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:snapshots', JSON.stringify([
      { name: 'Latest', date: '2026-01-15', netWorth: 110, value: 135, assets: [] },
      { name: 'Opening', date: '2025-12-15', netWorth: 100, value: 130, assets: [] },
    ]));
  });
  await page.goto('/');
  await page.click('nav [data-target="snapshots"]');
  await expect(page.locator('#snapshotUl li').first()).toContainText('Latest');
  await expect(page.locator('#changeTotal')).toHaveText('+£10.00');
  await page.locator('#changeBars button').first().click();
  await expect(page.locator('#changeNote')).toContainText('Jan 2026');
  await page.selectOption('#changeYear', '2025');
  await expect(page.locator('#changeBars')).toBeHidden();
});
