import { test, expect } from '@playwright/test';
import { setupE2ETest } from './test-helpers';

test('one profile write and goal forecast per switch, neither on sort', async ({ page }) => {
  await setupE2ETest(page);
  await page.addInitScript(() => {
    localStorage.setItem('wealthtrack:profiles', JSON.stringify([1, 2].map(id => ({
      id, name: 'Profile ' + id, assets: [{ name: 'Fund', value: id * 100, dateAdded: 1700000000000 }],
    }))));
  });
  await page.goto('/');
  const counts = await page.evaluate(() => {
    const app = window as typeof window & {
      switchProfile(id: number): void;
      refreshGoalForecast(): unknown;
    };
    let writes = 0;
    let forecasts = 0;
    const save = Storage.prototype.setItem;
    const project = app.refreshGoalForecast;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'wealthtrack:profiles') writes++;
      save.call(this, key, value);
    };
    app.refreshGoalForecast = () => { forecasts++; return project(); };
    app.switchProfile(2);
    const switched = { writes, forecasts };
    forecasts = writes = 0;
    document.querySelector<HTMLElement>('#assetTableHeader th[data-sort]')!.click();
    return { switched, sorted: { writes, forecasts } };
  });
  expect(counts).toEqual({ switched: { writes: 1, forecasts: 1 }, sorted: { writes: 0, forecasts: 0 } });
});

test('renaming an imported saver preserves its metadata without rebuilding the forecast', async ({ page }) => {
  await setupE2ETest(page);
  const saver = {
    name: 'Saver', assetKey: '7d26c443-2780-43b9-8a22-f67800001234', value: 500,
    return: 4, lowGrowth: 3, highGrowth: 5, originalDeposit: 100, frequency: 'monthly',
    depositLimit: 12, cashAtMaturity: false, dateAdded: 1700000000000,
    dataSource: 'imported', valuationDate: '2026-01-01',
  };
  await page.addInitScript(asset => {
    localStorage.setItem('wealthtrack:profiles', JSON.stringify([{ id: 1, name: 'Test', assets: [asset] }]));
  }, saver);
  await page.goto('/');
  const result = await page.evaluate(() => {
    const app = window as typeof window & {
      showEditAsset(index: number): void;
      refreshGoalForecast(): unknown;
    };
    let forecasts = 0;
    const project = app.refreshGoalForecast;
    app.refreshGoalForecast = () => { forecasts++; return project(); };
    app.showEditAsset(0);
    document.querySelector<HTMLInputElement>('#editAssetName')!.value = 'New name';
    document.querySelector<HTMLFormElement>('#editAssetFormModal')!.requestSubmit();
    const asset = JSON.parse(localStorage.getItem('wealthtrack:profiles')!)[0].assets[0];
    return { asset, forecasts };
  });
  expect(result.asset).toMatchObject({ ...saver, name: 'New name' });
  expect(result.forecasts).toBe(0);
});
