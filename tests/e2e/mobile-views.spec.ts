import { test, expect } from '@playwright/test';
import { setupE2ETest, expandCard } from './test-helpers';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    const assets = Array.from({ length: 22 }, (_, i) => ({
      name: 'Fund ' + String(22 - i).padStart(2, '0'), dateAdded: Date.now() - i,
      value: 100, return: 5, lowGrowth: 2, highGrowth: 8,
    }));
    localStorage.setItem('wealthtrack:assets', JSON.stringify(assets));
    localStorage.setItem('wealthtrack:snapshots', JSON.stringify([
      { name: 'Later', date: '2026-12-24', netWorth: 120, value: 140, liabilities: [{ name: 'Mortgage', value: 20 }], assets: [{ name: 'Fund', value: 140 }] },
      { name: 'Earlier', date: '2025-12-24', netWorth: 100, value: 130,
        assets: [{ name: 'Cash', value: 30 }, { name: 'Fund', value: 100 }] },
    ]));
  });
  await page.goto('/');
});

test('dock and scrollable forecast breakdown on touch screens', async ({ page }) => {
  await page.locator('[data-view="forecasts"]').tap();
  await expect(page.locator('[data-view="forecasts"]')).toHaveAttribute('aria-current', 'page');
  await expandCard(page, 'Future Wealth');
  await page.locator('.forecast-ranges').getByText('1Y').tap();
  const chart = page.locator('#wealthChart');
  await chart.scrollIntoViewIfNeeded();
  const point = await chart.evaluate(el => {
    const chart = (window as any).Chart.getChart(el);
    chart.stop();
    chart.update('none');
    const {x, y} = chart.getDatasetMeta(1).data[7];
    return {x, y};
  });
  await chart.tap({ position: point });
  await expect(page.locator('#forecastSheet')).toBeVisible();
  await expect(page.locator('#sheetScenario')).toHaveText('Expected Growth');
  const list = page.locator('#sheetRows');
  await page.locator('#forecastSheet').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  const close = (await page.locator('#closeSheet svg').boundingBox())!;
  const heading = (await page.locator('#sheetDate').boundingBox())!;
  expect(Math.abs(close.y + close.height / 2 - heading.y - heading.height / 2)).toBeLessThan(1);
  expect(await list.evaluate(el => el.getBoundingClientRect().right -
    el.firstElementChild!.getBoundingClientRect().right)).toBeGreaterThanOrEqual(8);
  await expect(list).toContainText('Fund 01');
  await expect(list).toContainText('Fund 22');
  expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  expect((await page.locator('#forecastSheet').boundingBox())!.height).toBeLessThanOrEqual(600);
  const selectedY = (await chart.boundingBox())!.y + point.y;
  expect(selectedY).toBeLessThan((await page.locator('#forecastSheet').boundingBox())!.y);
  expect(selectedY).toBeGreaterThan((await page.locator('#mobileHeader').boundingBox())!.height);
  const chartTop = (await chart.boundingBox())!.y;
  const month = await page.locator('#sheetDate').textContent();
  const total = await page.locator('#sheetTotal').textContent();
  await page.locator('#nextMonth').tap();
  await expect(page.locator('#sheetDate')).not.toHaveText(month!);
  await expect(page.locator('#sheetTotal')).not.toHaveText(total!);
  expect((await chart.boundingBox())!.y).toBe(chartTop);
  const gain = (1.05 ** (8 / 12) - 1);
  await expect(page.locator('#sheetDelta')).toHaveText(`+£${(2200 * gain).toFixed(2)} vs today`);
  await expect(list.locator('small').first()).toHaveText(`+£${(100 * gain).toFixed(2)}`);
  await expect(list.locator('small')).toHaveCount(22);
  await page.locator('#prevMonth').tap();
  await expect(page.locator('#sheetDate')).toHaveText(month!);
  expect((await chart.boundingBox())!.y).toBe(chartTop);
  await page.locator('#nextMonth').tap();
  await list.evaluate(el => {
    const finger = (clientX: number) => new Touch({ identifier: 1, target: el, clientX, clientY: 50 });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [finger(30)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [finger(150)] }));
  });
  await expect(page.locator('#sheetDate')).toHaveText(month!);
  await expect(page.locator('#sheetTotal')).toHaveText(total!);
  expect((await chart.boundingBox())!.y).toBe(chartTop);
  await page.locator('#closeSheet').tap();
  await expect(page.locator('#forecastSheet')).toBeHidden();
  await page.locator('.view-tools summary').tap();
  const tools = page.locator('.view-tools');
  expect((await tools.locator('p').first().boundingBox())!.width).toBeGreaterThan((await tools.boundingBox())!.width - 2);
});

test('compare snapshots in either order and return to history', async ({ page }) => {
  await page.locator('[data-view="snapshots"]').tap();
  await expandCard(page, 'Snapshot History');
  await page.locator('#historyTabs').getByText('Compare').tap();
  await expect(page.locator('#pairSummary')).toContainText('Mortgage (debt)');
  await page.selectOption('#pairTo', '2025-12-24');
  await expect(page.locator('#pairFrom')).toHaveValue('2025-12-24');
  await expect(page.locator('#pairTo')).toHaveValue('2026-12-24');
  const summary = page.locator('#pairSummary');
  await expect(summary).toContainText('+£20.00');
  await expect(summary).toContainText('20%');
  await expect(summary.locator('strong.gain')).toHaveText(['+£40.00', '+£10.00']);
  await expect(summary.locator('strong.loss')).toHaveText('-£30.00');
  await expect(summary).toContainText('Combined debts');
  await page.locator('#pairDetails summary').tap();
  const rows = page.locator('#pairDetails table[data-summary-column] tbody tr:visible');
  await page.selectOption('#pairDetails select', 'name');
  await expect(rows.first()).toContainText('Cash');
  await page.selectOption('#pairDetails select', 'gain');
  await expect(rows.first()).toContainText('Fund');
  await page.fill('#pairDetails input', 'cash');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Cash');
  await page.selectOption('#pairTo', 'current');
  await expect(summary).toContainText('+£2,100.00');
  await page.locator('#historyTabs').getByText('History').tap();
  await expect(page.locator('#snapshotUl')).toBeVisible();
  const saved = page.locator('#snapshotUl li').first();
  const title = (await saved.locator('strong').boundingBox())!;
  const actions = (await saved.locator('[data-snapshot-toggle]').boundingBox())!;
  expect(Math.abs(title.y + title.height / 2 - actions.y - actions.height / 2)).toBeLessThan(1);
  await page.locator('[data-view="portfolio-analysis"]').tap();
  await expect(page.locator('#portfolio-analysis')).toHaveClass(/active/);
  await expect(page.locator('#allocationCentre')).toHaveText(/^Total£.*22 assets$/);
  const holding = page.locator('#assetBreakdownLegend button').first();
  await holding.tap();
  await expect(page.locator('#allocationCentre')).toHaveText('Total£2,100.0021/22 assets');
  await expect(holding).toHaveCSS('text-decoration-line', 'none');
  await expect(holding).toHaveCSS('opacity', '0.55');
  await holding.tap();
  await expect(page.locator('#allocationCentre')).toHaveText('Total£2,200.0022 assets');
});

test('future and current portfolios share the full doughnut palette', async ({ page }) => {
  const colours = (id: string) => page.locator(id).evaluate(canvas =>
    (window as any).Chart.getChart(canvas).data.datasets[0].backgroundColor);
  await page.locator('[data-view="portfolio-analysis"]').tap();
  await expandCard(page, 'Portfolio Allocation');
  const current = await colours('#assetBreakdownChart');
  expect(current).toHaveLength(22);
  await page.locator('[data-view="forecasts"]').tap();
  await expandCard(page, 'Future Portfolio');
  await page.fill('#futurePortfolioDate', `${new Date().getFullYear() + 1}-01-01`);
  await expect(page.locator('#futurePortfolioChart')).toBeVisible();
  expect(await colours('#futurePortfolioChart')).toEqual(current);
  const centre = page.locator('#futureCentre');
  await expect(centre).toContainText('22 assets');
  const total = await centre.locator('strong').innerText();
  await page.locator('#futurePortfolioLegend button').first().tap();
  await expect(centre).toContainText('21/22 assets');
  await expect(centre.locator('strong')).not.toHaveText(total);
});

test('forecast sheet slides down on swipe and close unless motion is reduced', async ({ page }) => {
  const sheet = page.locator('#forecastSheet');
  for (const action of ['swipe', 'button', 'reduced']) {
    await page.emulateMedia({ reducedMotion: action === 'reduced' ? 'reduce' : 'no-preference' });
    const result = await sheet.evaluate(async (dialog: HTMLDialogElement, action) => {
      dialog.showModal();
      await Promise.all(dialog.getAnimations().map(animation => animation.finished));
      if (action === 'swipe') {
        const handle = dialog.querySelector('#sheetHandle')!;
        const touch = (clientY: number) => new Touch({ identifier: 1, target: handle, clientY });
        handle.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(100)] }));
        handle.dispatchEvent(new TouchEvent('touchend', { changedTouches: [touch(165)] }));
      } else {
        dialog.querySelector<HTMLButtonElement>('#closeSheet')!.click();
      }
      const effect = dialog.getAnimations()[0]?.effect as KeyframeEffect;
      return { open: dialog.open, end: effect?.getKeyframes().at(-1)?.transform };
    }, action);
    if (action === 'reduced') expect(result.open).toBe(false);
    else expect(result).toEqual({ open: true, end: 'translateY(100%)' });
    await expect(sheet).toBeHidden();
  }
});

test('mobile calculator icons inherit heading colours and reset fills its card', async ({ page }) => {
  await page.click('#menu-toggle');
  await page.click('nav [data-target="calculators"]');
  const icons = page.locator('.calc-group i');
  await expect(icons).toHaveCount(4);
  expect(await icons.evaluateAll(items => items.every(icon =>
    getComputedStyle(icon).color === getComputedStyle(icon.parentElement!).color))).toBe(true);
  await page.click('#menu-toggle');
  await page.click('nav [data-target="settings"]');
  await expandCard(page, 'Reset App');
  const reset = page.locator('#settings [data-action="clear-data"]');
  await expect(reset).toBeVisible();
  expect(await reset.evaluate(el => el.clientWidth >= el.previousElementSibling!.clientWidth - 2)).toBe(true);
});

test('light Net worth uses white and input cards can cast shadows into the gutters', async ({ page }) => {
  await page.locator('html').evaluate(el => el.classList.remove('dark'));
  const worth = page.locator('#overviewCards button').first();
  await expect(worth).toHaveCSS('background-image', 'none');
  await expect(worth).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(worth.locator('i').first()).toHaveCSS('color', 'rgb(83, 96, 112)');
  await page.click('#mobileDock [data-view="data-entry"]');
  await expect(page.locator('#data-entry')).toHaveCSS('overflow-x', 'visible');
  await expect(page.locator('#data-entry')).toHaveCSS('overflow-y', 'visible');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('milestone badges stay beside the heading at the right edge', async ({ page }) => {
  await page.tap('[data-view="forecasts"]');
  await expandCard(page, 'Suggested Milestones');
  const heading = page.locator('#forecastRecommendationsBody .metric-heading').last();
  await expect(heading).toBeVisible();
  for (const width of [360, 320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const label of ['Conservative', 'Optimistic stretch']) {
      const badge = heading.locator('span');
      await badge.evaluate((el, text) => { el.textContent = text; }, label);
      const row = (await heading.boundingBox())!;
      const pill = (await badge.boundingBox())!;
      expect(pill.x + pill.width).toBeCloseTo(row.x + row.width, 0);
      expect(pill.height).toBeLessThan(25);
      expect(pill.y + pill.height / 2).toBeCloseTo(row.y + row.height / 2, 0);
    }
  }
});

test('card icons leave calculator groups and keyboard controls intact', async ({ page }) => {
  const headings = page.locator(':is(#data-entry, #forecasts, #portfolio-analysis, #snapshots, #settings) .card > h3');
  await expect(headings.first()).toHaveAttribute('role', 'button');
  expect(await headings.evaluateAll(nodes => nodes.every(node =>
    node.querySelectorAll(':scope > i').length === 1 &&
    node.querySelector(':scope > .card-icon[aria-hidden="true"]') &&
    node.querySelector(':scope > .chev')))).toBe(true);
  await expect(page.locator('#calculators .card-icon')).toHaveCount(0);
  await expect(page.locator('#calculators .calc-group i')).toHaveCount(4);
  await page.locator('[data-view="forecasts"]').tap();
  const title = page.getByRole('button', { name: 'Scenario Modelling', exact: true });
  await expect(title.locator('.card-icon')).toHaveCSS('color', 'rgb(17, 24, 39)');
  const expanded = await title.getAttribute('aria-expanded');
  await title.press('Enter');
  await expect(title).toHaveAttribute('aria-expanded', String(expanded !== 'true'));
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.locator('#forecasts .card > h3:visible').evaluateAll(nodes =>
      nodes.every(node => node.scrollWidth <= node.clientWidth))).toBe(true);
  }
});

test('card colour follows the profile and can return to the theme default', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('wealthtrack:profiles', JSON.stringify([
      { id: 1, name: 'First', darkMode: true }, { id: 2, name: 'Second', darkMode: true },
    ]));
    localStorage.setItem('wealthtrack:activeProfile', '1');
  });
  await page.reload();
  await page.click('#menu-toggle');
  await page.click('nav [data-target="settings"]');
  const layout = await expandCard(page, 'Layout Settings');
  const icon = layout.locator('.card-icon');
  const picker = page.locator('#cardIconColour');
  await expect(icon).toHaveCSS('color', 'rgb(255, 255, 255)');
  for (const [value, index] of [
    ['blue', 1], ['aqua', 2], ['amber', 3], ['rose', 4], ['sage', 5], ['purple', 15], ['green', 0],
  ] as const) {
    await picker.selectOption(value);
    const expected = await page.evaluate(i => {
      const chart = window as typeof window & { portfolioColour(index: number): string };
      const sample = document.createElement('span');
      sample.style.color = chart.portfolioColour(i);
      return sample.style.color;
    }, index);
    await expect(icon).toHaveCSS('color', expected);
  }
  await expect(icon).toHaveCSS('color', 'rgb(49, 213, 162)');
  await page.reload();
  await expect(picker).toHaveValue('green');
  await expect(icon).toHaveCSS('color', 'rgb(49, 213, 162)');
  const switchTo = (id: number) => page.evaluate(id =>
    (window as typeof window & { switchProfile(id: number): void }).switchProfile(id), id);
  await switchTo(2);
  await expect(picker).toHaveValue('default');
  await expect(icon).toHaveCSS('color', 'rgb(255, 255, 255)');
  await switchTo(1);
  await expect(picker).toHaveValue('green');
  await picker.selectOption('default');
  await expect(icon).toHaveCSS('color', 'rgb(255, 255, 255)');
});
