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

test('overview links the active profile to its settings', async ({ page }) => {
  await expect(page.locator('#overviewProfile')).toContainText('Default');
  await page.click('#overviewProfile');
  await expect(page.locator('#profileSelect')).toBeInViewport();
  await expect(page.locator('#settings .card:has(#profileSelect) h3')).toBeFocused();
});

test('shortcuts focus card headings and retain the full category total', async ({ page }) => {
  await page.click('nav [data-target="data-entry"]');
  const shortcuts = page.locator('#inputShortcuts');
  await expect(shortcuts.locator('button .fa-chevron-right')).toHaveCount(4);
  for (const button of await shortcuts.getByRole('button').all()) {
    await button.hover();
    for (const part of ['span', 'strong', 'i']) {
      await expect(button.locator(part)).toHaveCSS('cursor', 'pointer');
    }
  }
  await shortcuts.getByText('Expenses').click();
  await expect(page.locator('.input-panel:has(#expenseForm) h3')).toBeFocused();
  await shortcuts.getByText('Liabilities').click();
  await expect(page.locator('.input-panel:has(#liabilityForm) h3')).toBeFocused();
  await shortcuts.getByText('Income').click();
  await expect(page.locator('.input-panel:has(#incomeForm) h3')).toBeFocused();
  const assets = shortcuts.getByRole('button', { name: /Assets/ });
  await expect(assets).toContainText('£3,000.00');
  await assets.click();
  const search = page.getByRole('searchbox', { name: 'Search assets' });
  const card = page.locator('.input-panel').filter({ has: search });
  await expect(card.locator('h3')).toBeFocused();
  await expect.poll(async () => Math.round((await card.boundingBox())!.y)).toBe(24);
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
  await expect(page.locator('#sheetDelta')).toHaveText('£0.00 vs today');
  const chart = page.locator('#wealthChart');
  await expect.poll(() => chart.evaluate(el => {
    const y = el.getBoundingClientRect().top + (window as any).Chart.getChart(el).getDatasetMeta(1).data[0].y;
    return y >= 0 && y <= window.innerHeight;
  })).toBe(true);
  const date = page.locator('#sheetDate');
  const chartTop = (await chart.boundingBox())!.y;
  const start = await date.innerText();
  await page.keyboard.press('ArrowRight');
  await expect(date).not.toHaveText(start);
  expect((await chart.boundingBox())!.y).toBe(chartTop);
  await page.keyboard.press('ArrowLeft');
  await expect(date).toHaveText(start);
  expect((await chart.boundingBox())!.y).toBe(chartTop);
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
  await ring.scrollIntoViewIfNeeded();
  await expect.poll(() => ring.evaluate(el => {
    const arc = (window as any).Chart.getChart(el).getDatasetMeta(0).data[0];
    return arc.outerRadius > 0 && arc.endAngle === arc.getProps(['endAngle'], true).endAngle;
  })).toBe(true);
  const point = await ring.evaluate(el => {
    const arc = (window as any).Chart.getChart(el).getDatasetMeta(0).data[0];
    return arc.getCenterPoint(true);
  });
  await ring.hover({ position: point });
  const centre = page.locator('#allocationCentre');
  const tooltip = page.locator('#allocationTooltip');
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText('Savings');
  await expect(centre).toBeVisible();
  await expect(centre).toHaveText('Total£3,000.002 assets');
  const box = (await centre.boundingBox())!;
  expect(box.y + box.height).toBeLessThan((await tooltip.boundingBox())!.y);
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await rows.first().hover();
  await expect.poll(active).toEqual([0]);
  await page.mouse.move(0, 0);
  await expect.poll(active).toEqual([]);
  await rows.last().focus();
  await expect.poll(active).toEqual([1]);
  await page.keyboard.press('Enter');
  await expect(rows.last()).toHaveAttribute('aria-pressed', 'false');
});

test('each growth scenario compares a full year with today, even after stepping back', async ({ page }) => {
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Wealth');
  await page.locator('.forecast-ranges').getByText('1Y').click();
  for (const [scenario, total, pension, savings] of [
    ['Expected', '150', '50', '100'],
    ['Low growth', '30', '10', '20'],
    ['High growth', '270', '90', '180'],
  ]) {
    await page.locator('#forecastGoalsDates').getByText(scenario).click();
    await expect(page.locator('#forecastOverview')).toContainText(`+£${total}.00 vs today`);
    await page.locator('#forecastBrowse button').click();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
    await expect(page.locator('#nextMonth')).toBeDisabled();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#sheetDelta')).toHaveText(`+£${total}.00 vs today`);
    await expect(page.locator('#sheetRows small')).toHaveText([`+£${pension}.00`, `+£${savings}.00`]);
    await page.keyboard.press('Escape');
    await page.locator('#forecastGoalsDates').getByText(scenario).click();
  }
  await expect(page.locator('#forecastGoalsDates [aria-pressed=true]')).toHaveCount(3);
});

test('today excludes simulated shocks and transferring a saver to cash is not a gain', async ({ page }) => {
  await page.evaluate(() => {
    const profiles = JSON.parse(localStorage.getItem('wealthtrack:profiles')!);
    const past = new Date(2020, 0, 1).getTime();
    profiles[0].assets = [{
      name: 'Saver', dateAdded: past, startDate: past, value: 1000, return: 0,
      frequency: 'monthly', originalDeposit: 100, depositLimit: 12, cashAtMaturity: true,
    }];
    profiles[0].simEvents = [{ name: 'Shock', amount: -50, date: past }];
    profiles[0].liabilities = [{
      name: 'Loan', dateAdded: Date.now(), value: 500, interest: 0, frequency: 'monthly', originalPayment: 20,
    }];
    localStorage.setItem('wealthtrack:profiles', JSON.stringify(profiles));
  });
  await page.reload();
  await page.click('nav [data-target="forecasts"]');
  await expandCard(page, 'Future Wealth');
  await page.locator('#forecastBrowse button').click();
  await expect(page.locator('#sheetDelta')).toHaveText('-£50.00 vs today');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const row = (name: string) => page.locator('#sheetRows .sheet-row').filter({ hasText: name }).locator('small');
  await expect(row('Cash from matured accounts')).toHaveText('£0.00');
  await expect(row('One-off events')).toHaveText('-£50.00');
  await expect(row('Loan')).toHaveText('+£40.00');
  await expect(page.locator('#sheetDelta')).toHaveText('-£10.00 vs today');
});

test('desktop sidebar stays visible and jumps into a collapsed card', async ({ page }) => {
  await page.click('nav [data-target="data-entry"]');
  await page.evaluate(() => window.scrollTo(0, 900));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect((await page.locator('#sidebar').boundingBox())!.y).toBe(0);
  await page.click('nav [data-target="calculators"]');
  await expect(page.locator('nav [aria-current="page"]')).toContainText('Calculators');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const card = await expandCard(page, 'Compound Interest');
  await card.locator('h3').click();
  await expect(card).toHaveClass(/collapsed/);
  const preference = () => card.evaluate(el => localStorage.getItem(el.dataset.collapseKey!));
  expect(await preference()).toBe('1');
  await page.click('#cardJump summary');
  await page.locator('#cardJump button').filter({ hasText: 'Compound Interest' }).click();
  await expect(card.locator('h3')).toBeFocused();
  await expect(card).not.toHaveClass(/collapsed/);
  expect(await preference()).toBe('1');
});

test('calculator search keeps the filter on mobile and clears back to all cards', async ({ page }) => {
  await page.click('nav [data-target="calculators"]');
  const search = page.getByRole('searchbox', { name: 'Search calculators' });
  await search.fill('take-home');
  await expect(page.locator('#calculators .card:visible')).toHaveCount(1);
  await page.click('#cardJump summary');
  await expect(page.locator('#cardJump button')).toHaveText(['UK Take Home Pay']);
  await search.fill('missing');
  await expect(page.locator('#calculatorTools [role=status]')).toHaveText('No matching calculators.');
  await search.clear();
  await expect(page.locator('#calculators .card:visible')).toHaveCount(9);
  await search.fill('compound');
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(search).toBeVisible();
  await expect(page.locator('#calculators .card:visible')).toHaveCount(1);
  await search.fill('missing');
  await expect(page.locator('#calculatorTools [role=status]')).toHaveText('No matching calculators.');
  await search.clear();
  await expect(page.locator('#cardJump')).toBeHidden();
  await expect(page.locator('#calculators .card:visible')).toHaveCount(9);
});

test('sort income without changing the entry opened for editing', async ({ page }) => {
  await page.click('nav [data-target="data-entry"]');
  await expandCard(page, 'Income');
  for (const [name, amount] of [['Bonus', '200'], ['Salary', '3000']]) {
    await page.fill('#incomeName', name);
    await page.fill('#incomeAmount', amount);
    await page.click('#incomeForm button[type="submit"]');
  }
  const sort = page.getByLabel('Sort income');
  const rows = page.locator('#incomeTableBody tr');
  await sort.selectOption('high');
  await expect(rows).toHaveText([/Salary/, /Bonus/]);
  await sort.selectOption('low');
  await expect(rows).toHaveText([/Bonus/, /Salary/]);
  await sort.selectOption('high');
  await rows.first().locator('[data-action="edit-income"]').click();
  await expect(page.locator('#editIncomeName')).toHaveValue('Salary');
});

test('jump from a filtered asset list without clearing work', async ({ page }) => {
  await page.click('nav [data-target="data-entry"]');
  await page.locator('#inputShortcuts').getByText('Assets').click();
  await page.fill('#assetName', 'Draft');
  await page.getByLabel('Search assets').fill('Pens');
  const jump = page.locator('.entry-jump[aria-controls="assetForm"]');
  await jump.click();
  await expect(page.locator('.input-panel:has(#assetForm) h3')).toBeFocused();
  await expect(page.locator('#assetName')).toHaveValue('Draft');
  await expect(page.locator('#assetTableBody tr:visible')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(jump).toBeHidden();
});

test('compare all three growth assumptions in one row on wide screens', async ({ page }) => {
  await page.click('nav [data-target="data-entry"]');
  await expandCard(page, 'Assets');
  const rates = page.locator('#returns input[type="number"]:visible');
  await expect(rates).toHaveCount(3);
  await expect(rates.first()).toBeVisible();
  const tops = await rates.evaluateAll(fields => fields.map(field => field.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
});

test('dark sidebar selection matches the Net worth card', async ({ page }) => {
  const root = page.locator('html');
  const active = page.locator('#sidebar [aria-current="page"]');
  const card = page.locator('#overviewCards button').first();
  const white = 'rgb(255, 255, 255)';
  await root.evaluate(el => el.classList.add('dark'));
  await expect(active).toHaveCSS('border-radius', '12px');
  await expect(active).toHaveCSS('box-shadow', /inset/);
  const glow = /rgba\(255, 255, 255, 0\.1\).*2px 10px/;
  await expect(card).toHaveCSS('box-shadow', glow);
  await expect(page.locator('#overviewCards button').last()).toHaveCSS('box-shadow', glow);
  await expect(active.locator('i')).toHaveCSS('color', white);
  await expect(card.locator('i').first()).toHaveCSS('color', white);
  const gradient = await card.evaluate(el => getComputedStyle(el).backgroundImage);
  expect(gradient).toContain('linear-gradient(110deg');
  await expect(active).toHaveCSS('background-image', gradient);
  await root.evaluate(el => el.classList.remove('dark'));
  await expect(card).not.toHaveCSS('background-image', gradient);
  await expect(card).not.toHaveCSS('box-shadow', glow);
  await expect(active).not.toHaveCSS('background-image', gradient);
  await expect(active).toHaveCSS('background-color', 'rgba(128, 128, 128, 0.15)');
  await expect(active).toHaveCSS('box-shadow', 'none');
  await page.click('#sidebarToggle');
  await expect(active).toHaveCSS('border-radius', '12px');
  await expect(active.locator('i')).toHaveCSS('color', await active.evaluate(el => getComputedStyle(el).color));
  await page.setViewportSize({ width: 390, height: 800 });
  await root.evaluate(el => el.classList.add('dark'));
  await expect(card).toHaveCSS('background-image', gradient);
  await expect(card).toHaveCSS('box-shadow', glow);
  await expect(page.locator('#mobileDock [aria-current]')).not.toHaveCSS('color', white);
});

test('compact sidebar remembers desktop preference and leaves mobile navigation intact', async ({ page }) => {
  const toggle = page.locator('#sidebarToggle');
  const sidebar = page.locator('#sidebar');
  const inputs = sidebar.locator('[data-target="data-entry"]');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar).toHaveCSS('width', '82px');
  await expect(inputs).toHaveAttribute('title', 'Financial Inputs');
  await expect(inputs).toHaveCSS('width', '47px');
  await expect(page.locator('#brandLogo')).toHaveCSS('width', '34px');
  await expect(page.locator('#brandLogo')).toHaveCSS('height', '34px');
  await inputs.click();
  await expect(inputs).toHaveAttribute('aria-current', 'page');
  await page.reload();
  await expect(toggle).toHaveAccessibleName('Expand sidebar');
  await expect(page.locator('#brandTitle')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(toggle).toBeHidden();
  await expect(sidebar).not.toHaveClass(/is-compact/);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(sidebar).toHaveClass(/is-compact/);
  await toggle.click();
  await expect(page.locator('#brandTitle')).toBeVisible();
  await expect(sidebar).toHaveCSS('width', '254px');
  await expect(page.locator('#cardJump')).toBeVisible();
});

test('desktop scrollbars are slim on the page and inside panels', async ({ page, browserName }) => {
  const widths = () => page.evaluate(() =>
    ['html', '#sidebar', '#assetBreakdownTableContainer'].map(selector => {
      const element = document.querySelector(selector)!;
      return CSS.supports('selector(::-webkit-scrollbar)')
        ? getComputedStyle(element, '::-webkit-scrollbar').width
        : getComputedStyle(element).scrollbarWidth;
    })
  );
  const slim = browserName === 'firefox' ? 'thin' : '6px';
  expect(await widths()).toEqual([slim, slim, slim]);
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await widths()).not.toContain(slim);
});

test('dark desktop shortcuts share the same hover and keyboard border', async ({ page }) => {
  await page.locator('html').evaluate(el => el.classList.add('dark'));
  const green = 'rgb(66, 219, 169)';
  for (const selector of ['#overviewCards', '#inputShortcuts']) {
    if (selector === '#inputShortcuts') await page.click('nav [data-target="data-entry"]');
    const cards = page.locator(selector + ' button:enabled');
    await expect(cards.first()).toBeVisible();
    for (const card of await cards.all()) {
      const border = await card.evaluate(async el => {
        await Promise.all(el.getAnimations().map(animation => animation.finished));
        return getComputedStyle(el).borderTopColor;
      });
      expect(border).not.toBe(green);
      await card.hover();
      await expect(card).toHaveCSS('cursor', 'pointer');
      await expect(card).toHaveCSS('border-top-color', green);
      await page.mouse.move(0, 0);
      await expect(card).toHaveCSS('border-top-color', border);
    }
    await cards.first().focus();
    await page.keyboard.press('Tab');
    await expect(cards.nth(1)).toBeFocused();
    await expect(cards.nth(1)).toHaveCSS('border-top-color', green);
  }
});

test('Overview fits a short laptop window without hiding content', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(page.locator('#overviewCards button')).toHaveCount(5);
  await expect(page.locator('#overviewCards button').last()).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(600);

  await page.locator('#overviewCards button:last-child strong').evaluate(el => {
    el.textContent = 'Long snapshot name '.repeat(30);
  });
  const last = page.locator('#overviewCards button:last-child small');
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
});

test('the WealthTrack name and logo toggle the sidebar without leaving the page', async ({ page }) => {
  await page.click('nav [data-target="settings"]');
  await page.click('#brandTitle');
  await expect(page.locator('#sidebar')).toHaveCSS('width', '82px');
  await expect(page.locator('#brandHome')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#settings')).toHaveClass(/active/);
  await page.click('#brandLogo');
  await expect(page.locator('#sidebar')).toHaveCSS('width', '254px');
  await expect(page.locator('#settings')).toHaveClass(/active/);
});

test('compact theme icon is centred and shows focus only for keyboard navigation', async ({ page }) => {
  await page.click('#sidebarToggle');
  await expect(page.locator('#sidebar')).toHaveCSS('width', '82px');
  const label = page.locator('.sidebar-theme label');
  const moon = label.locator('i');
  const control = (await label.boundingBox())!;
  const icon = (await moon.boundingBox())!;
  expect(Math.abs(icon.x + icon.width / 2 - control.x - control.width / 2)).toBeLessThan(1);
  expect(Math.abs(icon.y + icon.height / 2 - control.y - control.height / 2)).toBeLessThan(1);
  const toggle = page.locator('#themeToggle');
  const checked = await toggle.isChecked();
  await moon.click();
  await expect(toggle).toBeChecked({ checked: !checked });
  await expect(label).toHaveCSS('outline-style', 'none');
  await expect(moon).toHaveCSS('outline-style', 'none');
  await page.locator('#sidebarToggle').focus();
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await expect(moon).toHaveCSS('outline-style', 'solid');
});

test('desktop form actions fit their labels while mobile import stays full width', async ({ page }) => {
  await page.click('nav [data-target="settings"]');
  await expandCard(page, 'Import Data');
  const review = page.locator('[data-action="import-data"]');
  const field = page.locator('#importMode');
  await expect(review).toBeVisible();
  await expect(review).toHaveCSS('padding-left', '24px');
  const button = (await review.boundingBox())!;
  const input = (await field.boundingBox())!;
  expect(button.x).toBeCloseTo(input.x, 0);
  expect(button.width).toBeGreaterThanOrEqual(160);
  expect(button.width).toBeLessThan(input.width);
  expect(button.height).toBeGreaterThanOrEqual(48);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(async () => (await review.boundingBox())!.width)
    .toBeCloseTo((await field.boundingBox())!.width, 0);
});

test('Overview shortcuts reveal the destination immediately with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#overviewCards button').filter({ hasText: 'Net worth' }).click();
  const card = page.locator('.input-panel:has(#assetForm)');
  await expect(card.locator('h3')).toBeFocused();
  await expect(card.locator('h3')).toHaveAttribute('aria-expanded', 'true');
  expect(Math.round((await card.boundingBox())!.y)).toBe(24);
});

test('light theme shortcut cards share a neutral hover state', async ({ page }) => {
  await page.locator('html').evaluate(el => el.classList.remove('dark'));
  for (const selector of ['#overviewCards', '#inputShortcuts']) {
    if (selector === '#inputShortcuts') await page.click('nav [data-target="data-entry"]');
    const card = page.locator(selector + ' button').first();
    await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(card).toHaveCSS('background-image', 'none');
    await expect(card).toHaveCSS('border-top-color', 'rgb(229, 231, 235)');
    await card.hover();
    await expect(card).toHaveCSS('background-color', 'rgb(243, 244, 246)');
    await expect(card).toHaveCSS('border-top-color', 'rgb(209, 213, 219)');
    await page.mouse.move(0, 0);
    await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  }
});

test('desktop modal actions fill each row and share space equally', async ({ page }) => {
  const checked = await page.evaluate(() => {
    const body = document.querySelector('#modal-body')!;
    document.querySelector('#modal')!.classList.remove('modal-hidden');
    const results = [];
    for (const template of document.querySelectorAll<HTMLTemplateElement>('template[id^="tpl-"]')) {
      body.replaceChildren(template.content.cloneNode(true));
      for (const group of body.querySelectorAll('div:has(> .btn)')) {
        const buttons = [...group.querySelectorAll(':scope > .btn')];
        const gap = parseFloat(getComputedStyle(group).columnGap);
        const width = group.getBoundingClientRect().width;
        buttons.forEach((button, index) => {
          const single = index % 2 === 0 && index === buttons.length - 1;
          results.push({ id: template.id, actual: button.getBoundingClientRect().width,
            expected: single ? width : (width - gap) / 2 });
        });
      }
    }
    return results;
  });
  expect(new Set(checked.map(row => row.id)).size).toBeGreaterThanOrEqual(11);
  for (const row of checked) {
    expect(row.actual, row.id).toBeGreaterThan(0);
    expect(row.actual, row.id).toBeCloseTo(row.expected, 0);
  }
});
