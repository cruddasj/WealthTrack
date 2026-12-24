import { test, expect } from '@playwright/test';

test('service worker serves the compiled entry points offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const paths = ['src/js/utilities.js', 'src/js/forecast.js', 'src/js/app.js'];
  const readScripts = () => page.evaluate(async files => Promise.all(files.map(async file => {
    const response = await fetch(file);
    return response.text();
  })), paths);
  const online = await readScripts();
  for (const script of online) expect(script).toContain('// Generated from src/ts/');
  await context.setOffline(true);
  try {
    expect(await readScripts()).toEqual(online);
  } finally {
    await context.setOffline(false);
  }
});
