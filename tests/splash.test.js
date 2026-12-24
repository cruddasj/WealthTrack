const fs = require('node:fs');

test('the installed app launches with a matching black background and theme', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const page = new DOMParser().parseFromString(html, 'text/html');
  const path = page.querySelector('link[rel="manifest"]').getAttribute('href');
  const manifest = JSON.parse(fs.readFileSync(path, 'utf8'));
  expect(manifest.background_color).toBe('#000000');
  expect(manifest.theme_color).toBe(manifest.background_color);
  expect(page.querySelector('meta[name="theme-color"]').content).toBe(manifest.theme_color);
});
