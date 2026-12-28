import { fillGrowth } from './test-helpers';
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
      date: hit ? new Date(hit.x).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : null,
      end: points.findIndex((p: any) => +p.x === chart.scales.x.max),
    };
  });
  const original = await chartState();
  expect(original.end).toBeGreaterThan(12);
  await expect(page.locator('#forecastOverview .wealth-headline')).toHaveText(original.date);
  await page.getByRole('button', { name: '1Y', exact: true }).click();
  expect(await chartState()).toEqual({ end: 12, date: null });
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
  await fillGrowth(page, 0);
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
  await expect(page.locator('#allocationCentre')).toHaveText(/^Total£.*1 asset$/);
  await page.setViewportSize({ width: 360, height: 800 });
  await expect.poll(() => page.locator('#assetBreakdownChart').evaluate(canvas => {
    const chart = (window as any).Chart.getChart(canvas);
    const ring = chart.getDatasetMeta(0).data[0];
    const centre = document.querySelector('#allocationCentre')!.getBoundingClientRect();
    const row = document.querySelector('#assetBreakdownLegend button')!.getBoundingClientRect();
    const y = canvas.getBoundingClientRect().top + ring.y;
    return Math.abs(centre.top + centre.height / 2 - y) < 1 && row.top - y - ring.outerRadius >= 35;
  })).toBe(true);
  await row.click();
  await expect(row).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#allocationCentre')).toHaveText('Total£0.000/1 asset');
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
  await expect(page.locator('#changeNote')).toContainText('15/01/2026');
  await page.selectOption('#changeYear', '2025');
  await expect(page.locator('#changeBars')).toBeHidden();
});

test('mobile forecast fits the selected period and labels the goal line', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:goalValue', '1500000');
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Fund', dateAdded: Date.now(), value: 1315000, return: 10, lowGrowth: 9, highGrowth: 11 },
    ]));
  });
  await page.goto('/');
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Wealth');
  await page.setViewportSize({ width: 1024, height: 800 });
  const badge = page.locator('#forecastGoalLabel');
  await expect(badge).toHaveText('£1.5m goal');
  const check = () => page.locator('#wealthChart').evaluate(canvas => {
    const chart = (window as any).Chart.getChart(canvas);
    const ctx = chart.ctx;
    const moveTo = ctx.moveTo;
    let startY: number;
    ctx.moveTo = function (x: number, y: number) {
      startY = y;
      return moveTo.call(this, x, y);
    };
    const lineTo = ctx.lineTo;
    const guides: number[] = [];
    ctx.lineTo = function (x: number, y: number) {
      if (y === chart.chartArea.bottom && ctx.getLineDash().join() === '2,4') {
        guides.push(chart.data.datasets.findIndex((dataset: any, i: number) =>
          dataset.borderColor === ctx.strokeStyle &&
          chart.getDatasetMeta(i).data[dataset.goalIndex]?.x === x &&
          chart.getDatasetMeta(i).data[dataset.goalIndex].y === startY));
      }
      return lineTo.call(this, x, y);
    };
    const gradient = ctx.createRadialGradient;
    const halos: number[] = [];

    ctx.createRadialGradient = function (...args: number[]) {
      halos.push(args[5]);
      return gradient.apply(this, args);
    };
    const draw = ctx.fillText;
    const labels: string[] = [];
    let badgeY = Infinity;
    ctx.fillText = function (text: string, x: number, y: number) {
      labels.push(text.trim());
      if (text === '£1.5m') badgeY = y;
      return draw.call(this, text, x, y);
    };
    try {
      chart.draw();
    } finally {
      ctx.moveTo = moveTo;
      ctx.lineTo = lineTo;
      ctx.createRadialGradient = gradient;
      ctx.fillText = draw;
    }
    const tabs = document.querySelector('.forecast-ranges')!.getBoundingClientRect();
    const plot = canvas.getBoundingClientRect();
    const y = chart.scales.y;
    return {
      fullLabel: labels.includes('£1.5m goal'),
      guides, halos, min: y.min, max: y.max, gap: plot.top - tabs.bottom,
      offset: Math.abs(badgeY - y.getPixelForValue(1500000)),
      breakdown: labels.includes('Forecast breakdown:'),
      breakdownOnTop: labels.indexOf('£1.5m goal') >= 0 &&
        labels.indexOf('Forecast breakdown:') > labels.indexOf('£1.5m goal'),
    };
  });
  await expect.poll(async () => (await check()).fullLabel).toBe(true);
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(badge).toHaveText('£1.5m goal');
  await expect.poll(async () => (await check()).offset).toBeLessThan(1);
  const goal = await check();
  expect(goal.fullLabel).toBe(false);
  expect(goal.halos).toEqual([]);
  const guides = async () => (await check()).guides;
  await expect.poll(guides).toEqual([0, 1, 2]);
  const low = page.getByRole('button', { name: /^Low growth/i });
  await low.click();
  await expect.poll(guides).toEqual([0]);
  const high = page.locator('#forecastGoalsDates').getByText('High growth');
  await high.click();
  await expect.poll(guides).toEqual([0, 2]);
  await low.click();
  await expect.poll(guides).toEqual([2]);
  await high.click();
  await expect.poll(guides).toEqual([0, 1, 2]);
  expect(goal.min).toBeGreaterThanOrEqual(1300000);
  expect(goal.min).toBeLessThanOrEqual(1315000);
  expect(goal.gap).toBeGreaterThanOrEqual(24);
  const activateTooltip = () => page.locator('#wealthChart').evaluate(canvas => {
    const chart = (window as any).Chart.getChart(canvas);
    chart.tooltip.setActiveElements([{ datasetIndex: 1, index: 5 }], { x: 0, y: 0 });
    chart.update('none');
  });
  await activateTooltip();
  expect((await check()).breakdown).toBe(false);
  await page.setViewportSize({ width: 1024, height: 800 });
  await activateTooltip();
  await expect.poll(async () => (await check()).breakdownOnTop).toBe(true);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.locator('.forecast-ranges').getByText('3Y').click();
  await expect.poll(guides).toEqual([0, 1, 2]);
  expect(await page.locator('#wealthChart').evaluate(canvas => {
    const chart = (window as any).Chart.getChart(canvas);
    return chart.data.datasets.slice(0, 3).map((ds, i) =>
      chart.getDatasetMeta(i).data[ds.goalIndex].options.radius);
  })).toEqual([2, 2, 2]);
  await page.locator('.forecast-ranges').getByText('1Y').click();
  await expect.poll(async () => (await check()).max).toBeLessThan(goal.max);
  expect((await check()).halos).toEqual([]);
  expect(await guides()).toEqual([]);
  await expect.poll(async () => (await check()).offset).toBeLessThan(1);
  await page.click('#ForecastCard summary');
  await page.locator('#forecastExtras').getByText('Wealth Goal').click();
  await expect(badge).toBeHidden();
});

test('a falling forecast stays in view without a goal', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Fund', dateAdded: Date.now(), value: 10000, return: 0, lowGrowth: -10, highGrowth: 5 },
    ]));
  });
  await page.goto('/');
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Wealth');
  await page.locator('.forecast-ranges').getByText('1Y').click();
  await expect(page.locator('#forecastGoalLabel')).toBeHidden();
  const bounds = await page.locator('#wealthChart').evaluate(canvas => {
    const chart = (window as any).Chart.getChart(canvas);
    return { min: chart.scales.y.min, low: chart.data.datasets[0].data[12].y };
  });
  expect(bounds.low).toBeLessThan(10000);
  expect(bounds.min).toBeLessThanOrEqual(bounds.low);
});

test('older snapshots contribute to change and the year control clears the text on mobile', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:snapshots', JSON.stringify([
      { name: 'Assets', date: '2024-02-10', value: 100, assets: [] },
      { name: 'Assets later', date: '2024-03-10', value: 120, assets: [] },
      { name: 'Legacy', date: '2025-12-15', value: 150, assets: [],
        forecast: [{ date: '2025-12-01', value: 95 }, { date: '2026-01-01', value: 200 }] },
      { name: 'Current', date: '2026-01-15', value: 180, netWorth: 100, assets: [] },
    ]));
  });
  await page.goto('/');
  await page.click('nav [data-target="snapshots"]');
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.locator('#changeTotal')).toHaveText('+£5.00');
  await expect(page.locator('#changePeriod')).toContainText('15/12/2025');
  await expect(page.locator('#snapshotUl li').first()).toContainText('+£5.00');
  const gap = await page.locator('#changeYear').evaluate(select =>
    document.querySelector('#changePeriod')!.getBoundingClientRect().top - select.getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(16);
  await page.selectOption('#changeYear', '2024');
  await expect(page.locator('#changeTitle')).toHaveText('Asset change');
  await expect(page.locator('#changeTotal')).toHaveText('+£20.00');
  await expect(page.locator('#changeNote')).toContainText('debt balances');
});

test('short goal deadlines do not truncate fixed forecast ranges', async ({ page }) => {
  await setupE2ETest(page);
  await page.goto('/');
  await expandCard(page, /^Assets$/);
  await page.fill('#assetName', 'Fund');
  await page.fill('#assetValue', '10000');
  await fillGrowth(page, 5);
  await page.click('button:has-text("Add Asset")');
  await expandCard(page, /^Goal$/);
  await page.fill('#goalValue', '20000');
  await page.fill('#goalYear', String(new Date().getFullYear() + 1));
  await page.click('#goalBtn');
  await page.click('button[data-ok]');
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Wealth');
  const range = page.locator('.forecast-ranges');
  const read = () => page.locator('#wealthChart').evaluate(canvas => {
    const chart = (window as any).Chart.getChart(canvas);
    const points = chart.data.datasets[1].data;
    return { months: points.length - 1, end: chart.scales.x.max, last: +points.at(-1).x, value: points.at(-1).y };
  });
  const goal = await read();
  expect(goal.months).toBeLessThan(36);
  for (const years of [1, 3, 5, 10]) {
    await range.getByText(years + 'Y', { exact: true }).click();
    const data = await read();
    expect(data.months).toBe(years * 12);
    expect(data.end).toBe(data.last);
    expect(data.value).toBeCloseTo(10000 * 1.05 ** years, 2);
    const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
    await expect(page.locator('#forecastOverview .wealth-headline')).toHaveText(money.format(data.value));
    await expect(page.locator('#forecastOverview')).toContainText('+' + money.format(data.value - 10000) + ' vs today');
  }
  await range.getByText('Goal', { exact: true }).click();
  expect(await read()).toEqual(goal);
  await expect(page.locator('#forecastOverview .wealth-headline')).toHaveText('Not reached');
});

test('history shows every snapshot in the selected year, ordered by date', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    const snapshots = ['2027-01-01', '2026-12-23', '2026-04-18', '2025-12-01',
      '2026-04-04', '2026-01-02', '2026-07-10', '2026-05-11'].map(date => ({
      name: date, date: date + 'T12:00:00Z', value: 100, assets: [{ name: 'Cash', value: 100 }],
    }));
    localStorage.setItem('wealthtrack:snapshots', JSON.stringify(snapshots));
  });
  await page.goto('/');
  await page.click('nav [data-target="snapshots"]');
  await expandCard(page, 'Snapshot History');
  const labels = () => page.locator('#snapshotChart').evaluate(canvas => (window as any).Chart.getChart(canvas).data.labels);
  await page.selectOption('#changeYear', '2026');
  expect(await labels()).toEqual(['02/01/2026', '04/04/2026', '18/04/2026', '11/05/2026', '10/07/2026', '23/12/2026']);
  await expect(page.locator('#snapshotUl li')).toHaveCount(5);
  await page.click('#snapshotSeeMore');
  await expect(page.locator('#snapshotUl li')).toHaveCount(8);
  await expect(page.locator('#snapshotUl li').first()).toContainText('2027-01-01');
  expect(await labels()).toHaveLength(6);
  await page.selectOption('#changeYear', '2025');
  expect(await labels()).toEqual(['01/12/2025']);
  await expect(page.locator('#snapshotUl li')).toHaveCount(1);
  await expect(page.locator('#snapshotSeeMore')).toHaveText('See more');
});

test('a deposit jumping over the goal keeps its month and actual balance on point tap', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:goalValue', '10500');
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Saver', dateAdded: Date.now(), value: 10000, return: 0, lowGrowth: 0, highGrowth: 0,
        frequency: 'monthly', originalDeposit: 1000 },
    ]));
  });
  await page.goto('/');
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Wealth');
  const canvas = page.locator('#wealthChart');
  const marker = await canvas.evaluate(el => {
    const chart = (window as any).Chart.getChart(el);
    chart.stop();
    chart.update('none');
    const expected = chart.data.datasets[1];
    return { index: expected.goalIndex, x: chart.getDatasetMeta(1).data[1].x,
      y: chart.getDatasetMeta(1).data[1].y, balance: expected.data[1].y };
  });
  expect(marker.index).toBe(1);
  expect(marker.balance).toBe(11000);
  await canvas.click({ position: { x: marker.x, y: marker.y } });
  const tooltip = () => canvas.evaluate(el => {
    const tip = (window as any).Chart.getChart(el).tooltip;
    return tip.body?.flatMap(row => [...row.lines, ...row.after]).join(' ');
  });
  await expect.poll(tooltip).toContain('Expected Growth: £11,000.00');
  expect(await tooltip()).toContain('Wealth goal: £10,500.00');
  expect(await tooltip()).toContain('Above goal: £500.00');
});

test('net worth bars include sparse snapshots and every April capture on mobile', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    const records = [
      ['2026-12-24', 170], ['2026-04-10', 140], ['2025-12-02', 50], ['2026-01-01', 110],
      ['2026-04-08', 150], ['2026-04-17', 140], ['2025-12-24', 100], ['2027-01-01', 190],
    ].map(([date, netWorth]) => ({ date, name: date, netWorth, value: 200, assets: [] }));
    localStorage.setItem('wealthtrack:snapshots', JSON.stringify(records));
  });
  await page.goto('/');
  await page.click('nav [data-target="snapshots"]');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.selectOption('#changeYear', '2026');
  const bars = page.locator('#changeBars button');
  await expect(bars).toHaveText(['1 Jan', '8 Apr', '10 Apr', '17 Apr', '24 Dec']);
  await expect(page.locator('#changeTotal')).toHaveText('+£70.00');
  const more = page.locator('#snapshotSeeMore');
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await expect(more).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.locator('#snapshotUl li')).toHaveCount(5);
  await more.click();
  await expect(more).toHaveText('Show less');
  await expect(more).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.locator('#snapshotUl li')).toHaveCount(8);
  const oldest = page.locator('#snapshotUl li').last();
  await expect(oldest).toContainText('2025-12-02');
  await oldest.getByRole('button', { name: 'Actions' }).click();
  await expect(oldest.getByRole('button', { name: 'Delete' })).toHaveAttribute('data-index', '2');
  await oldest.getByRole('button', { name: 'Actions' }).click();
  await more.click();
  await expect(page.locator('#snapshotUl li')).toHaveCount(5);
  await expect(page.locator('#changeYear')).toHaveValue('2026');
  await bars.nth(1).click();
  await expect(page.locator('#changeNote')).toHaveText('01/01/2026 – 08/04/2026 · +£40.00');
  await expect(bars.nth(2)).toHaveClass('loss');
  await expect(bars.nth(3)).toHaveClass('flat');
  await bars.last().click();
  await expect(page.locator('#changeNote')).toHaveText('17/04/2026 – 24/12/2026 · +£30.00');
  await page.selectOption('#changeYear', '2027');
  await expect(bars).toHaveCount(1);
  await expect(page.locator('#changeTotal')).toHaveText('+£20.00');
});

test('a legacy Shopping asset uses the same automatic icon in edit, table and allocation', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'SIPP', dateAdded: 1700000000000, value: 100, portfolioIcon: 'Shopping' },
    ]));
  });
  await page.goto('/');
  await page.click('nav [data-target="data-entry"]');
  await expandCard(page, /^Assets$/);
  await expect(page.locator('#assetTableBody .fa-umbrella')).toBeVisible();
  await page.click('[data-action="edit-asset"]');
  await expect(page.locator('#editAssetIcon :checked')).toHaveValue('Auto');
  await expect(page.locator('#editAssetIcon .icon-preview')).toContainText('Pension');
  await expect(page.locator('#editAssetIcon')).not.toContainText('Shopping');
  await page.click('#modal [data-close]');
  await page.click('nav [data-target="portfolio-analysis"]');
  await expect(page.locator('#assetBreakdownLegend .fa-umbrella')).toHaveCount(1);
});

test('balance legends match holdings across differently ordered charts and filtered years', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:assets', JSON.stringify([
      { name: 'Reserve', portfolioIcon: 'Bonds', value: 100, dateAdded: Date.now(), return: 0 },
      { name: 'Home', value: 300, dateAdded: Date.now() - 1, return: 0 },
    ]));
    localStorage.setItem('wealthtrack:snapshots', JSON.stringify([
      { date: '2025-12-15', name: 'Old', value: 100, assets: [{ name: 'Reserve', value: 100, portfolioIcon: 'Savings' }] },
      { date: '2026-01-15', name: 'First', value: 200, assets: [{ name: 'Reserve', value: 200 }] },
      { date: '2026-04-15', name: 'Second', value: 400, assets: [{ name: 'Home', value: 100 }, { name: 'Reserve', value: 300 }] },
    ]));
  });
  await page.goto('/');
  await page.click('nav [data-target="portfolio-analysis"]');
  await expandCard(page, 'Portfolio Allocation');
  const reserve = (id: string) => page.locator('#' + id + ' button').filter({ hasText: 'Reserve' });
  const colour = await reserve('assetBreakdownLegend').evaluate(el => (el as HTMLElement).style.getPropertyValue('--slice'));
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Portfolio');
  await page.fill('#futurePortfolioDate', (new Date().getFullYear() + 1) + '-01-01');
  const future = reserve('futurePortfolioLegend');
  await expect(future.locator('.fa-ticket')).toHaveCount(1);
  await expect(future.locator('small')).toHaveText('25%');
  expect(await future.evaluate(el => (el as HTMLElement).style.getPropertyValue('--slice'))).toBe(colour);
  await future.click();
  await expect(future).toHaveAttribute('aria-pressed', 'false');
  await expect(future).toBeFocused();
  await future.press('Enter');
  await expect(future).toHaveAttribute('aria-pressed', 'true');
  await page.click('nav [data-target="snapshots"]');
  await expandCard(page, 'Snapshot History');
  await page.setViewportSize({ width: 320, height: 740 });
  await page.selectOption('#changeYear', '2026');
  const history = reserve('snapshotHistoryLegend');
  await expect(page.locator('#snapshotHistoryLegend p')).toContainText('15/04/2026');
  await expect(history.locator('.fa-ticket')).toHaveCount(1);
  await expect(history.locator('strong')).toContainText('£300.00');
  await expect(history.locator('small')).toHaveText('75%');
  expect(await history.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await history.evaluate(el => (el as HTMLElement).style.getPropertyValue('--slice'))).toBe(colour);
  await history.click();
  await expect(history).toHaveAttribute('aria-pressed', 'false');
  expect(await page.locator('#snapshotChart').evaluate(el => {
    const chart = (window as any).Chart.getChart(el);
    return [chart.data.datasets[0].backgroundColor, chart.isDatasetVisible(0), chart.isDatasetVisible(1)];
  })).toEqual([colour, false, true]);
  await page.selectOption('#changeYear', '2025');
  await expect(history.locator('.fa-piggy-bank')).toHaveCount(1);
  await expect(history.locator('small')).toHaveText('100%');
});
