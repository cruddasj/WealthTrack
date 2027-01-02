/** @jest-environment node */
const { readFileSync } = require('node:fs');
const sharp = require('sharp');

const { icons } = JSON.parse(readFileSync('manifest.webmanifest', 'utf8'));

test.each(['any', 'maskable'])('%s launch icons include high-density sizes', purpose => {
  const sizes = icons.filter(icon => icon.purpose === purpose).map(icon => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512', '1024x1024', '1536x1536', '2048x2048']));
});

test.each(icons)('$src matches its advertised size and keeps the mark inside the safe area', async icon => {
  const image = sharp(icon.src);
  const size = parseInt(icon.sizes, 10);
  const maskable = icon.purpose === 'maskable';
  expect(await image.metadata()).toMatchObject({
    format: 'png', width: size, height: size, hasAlpha: !maskable,
  });

  // White on black for maskable tiles, white on transparent for normal icons.
  const data = await image.extractChannel(maskable ? 0 : 'alpha').raw().toBuffer();
  let left = size, right = 0, maxRadiusSquared = 0;
  let ink = 0;
  const shades = new Set();
  for (let i = 0; i < data.length; i++) {
    if (!data[i]) continue;
    const x = i % size;
    const y = Math.floor(i / size);
    left = Math.min(left, x);
    right = Math.max(right, x);
    const dx = x + 0.5 - size / 2;
    const dy = y + 0.5 - size / 2;
    maxRadiusSquared = Math.max(maxRadiusSquared, dx * dx + dy * dy);
    ink += data[i] / 255;
    shades.add(data[i]);
  }
  expect(shades.size).toBeGreaterThan(128);
  const width = right - left + 1;
  expect(width / size).toBeCloseTo(maskable ? 0.50 : 0.70, 1);
  expect(maxRadiusSquared).toBeLessThan((size * (maskable ? 0.34 : 0.46)) ** 2);
  // Measure white coverage relative to the mark, independent of its padding.
  // The original fine lines filled only about 13.5% of this square.
  expect(ink / (width * width)).toBeGreaterThan(0.17);
});
