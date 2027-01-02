import { setupE2ETest, expandCard } from "./test-helpers";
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
    const offlineIcons = await page.evaluate(async () => {
      const { icons } = await (await fetch('manifest.webmanifest')).json();
      return Promise.all(icons.map(async ({ src, sizes }) => {
        const image = await createImageBitmap(await (await fetch(src)).blob());
        const matches = sizes === image.width + 'x' + image.height;
        image.close();
        return matches;
      }));
    });
    expect(offlineIcons.length).toBeGreaterThan(0);
    expect(offlineIcons.every(Boolean)).toBe(true);
  } finally {
    await context.setOffline(false);
  }
});

test.describe('Settings update check', () => {
  test.beforeEach(async ({ page }) => {
    await setupE2ETest(page);
    await page.goto('/');
    await page.locator('nav [data-target="settings"]').click();
    await expandCard(page, 'Version');
  });

  test('confirms the running build with the active worker and published version', async ({ page }) => {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const request = page.waitForRequest(/version\.json\?check=/);
    await page.locator('[data-action="update-app"]').click();
    expect((await request).url()).toMatch(/check=\d+/);
    await expect(page.locator('#modal-body')).toContainText('already using the latest version');
  });

  test('reports offline separately', async ({ page, context }) => {
    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await page.locator('[data-action="update-app"]').click();
    await expect(page.locator('#modal-body')).toContainText('offline');
  });

  for (const [scenario, message] of [
    ['background', 'Version 99.0.0 is installed'],
    ['delayed', 'Version 99.0.0 is installed'],
    ['stale', 'may still be publishing'],
    ['failed worker', 'couldn’t check for updates'],
    ['failed manifest', 'couldn’t check for updates'],
  ]) {
    test(scenario, async ({ page }) => {
      await page.evaluate(mode => {
        const running = document.querySelector('[data-app-version]')!.textContent!.trim();
        let installed = mode === 'background' ? '99.0.0' : running;
        let attempts = 0;
        const original = window.fetch;
        window.fetch = (url, options) => {
          if (!String(url).includes('version.json?check=')) return original(url, options);
          if (mode === 'failed manifest') return Promise.resolve(new Response('', { status: 503 }));
          const version = mode === 'failed worker' || (mode === 'stale' && attempts > 0)
            ? running : '99.0.0';
          return Promise.resolve(Response.json({ version }));
        };
        const controller = {
          state: 'activated',
          postMessage(_: unknown, ports: MessagePort[]) {
            ports[0].postMessage({ type: 'VERSION', version: installed });
          },
        };
        const registration = {
          active: controller,
          async update() {
            attempts++;
            if (mode === 'failed worker') throw new Error('Worker unavailable');
            if (mode === 'delayed' && attempts === 2) installed = '99.0.0';
          },
        };
        Object.defineProperty(navigator, 'serviceWorker', {
          value: { controller, getRegistration: async () => registration },
        });
      }, scenario);
      const button = page.locator('[data-action="update-app"]');
      await button.click();
      await expect(page.locator('#modal-body')).toContainText(message, { timeout: 12000 });
      await expect(button).toBeEnabled();
      await expect(page.locator('[data-app-version]')).not.toHaveText('99.0.0');
    });
  }
});

test('restored mobile page with pre-review markup still initialises Inputs and More', async ({ page }) => {
  await setupE2ETest(page);
  await page.setViewportSize({ width: 360, height: 800 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.querySelector<HTMLTemplateElement>('#tpl-guarantee')!.content.querySelector('[data-instructions]')?.remove();
      document.querySelector<HTMLTemplateElement>('#tpl-edit-liability')!.content.querySelector('#editLiabilityRateEnd')?.remove();
      document.querySelectorAll('#quickBalances,#receiptsCard,#upcomingCard,#liabilityRateEnd').forEach(node => node.remove());
    });
  });
  await page.goto('/');
  await page.click('#mobileDock [data-view="data-entry"]');
  await expect(page.locator('#inputAdd')).toHaveText('+ Add asset');
  await page.click('#inputTabs [data-category="income"]');
  await page.click('#inputAdd');
  await expect(page.locator('#incomeName')).toBeVisible();
  await page.click('#menu-toggle');
  await page.click('nav [data-target="settings"]');
  await expect(page.locator('#settings')).toBeVisible();
  await page.click('#menu-toggle');
  await page.click('nav [data-target="calculators"]');
  await expect(page.locator('#calculators')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the active worker keeps the installed page and scripts together until the next release', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const versions = await page.evaluate(async () => {
    const name = (await caches.keys()).find(key => key.startsWith('wealthtrack-cache-'))!;
    const cache = await caches.open(name);
    const paths = ['./', './index.html', './src/js/app.js', './assets/styles.css'];
    for (const path of paths) await cache.put(path, new Response('installed ' + path));
    return Promise.all(paths.map(async path => (await fetch(path + '?resume=1')).text()));
  });
  expect(versions).toEqual(['installed ./', 'installed ./index.html', 'installed ./src/js/app.js', 'installed ./assets/styles.css']);
});
