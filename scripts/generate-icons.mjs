import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const manifest = JSON.parse(await readFile('manifest.webmanifest', 'utf8'));
const source = await readFile('assets/icons/app-logo.svg', 'utf8');
await mkdir('assets/icons/launch', { recursive: true });

// Render the vector once at twice the largest output width. Downsample each
// icon directly from this master to keep fine lines smooth at small sizes.
const width = 2 * Math.max(...manifest.icons.map(icon => parseInt(icon.sizes, 10)));
const svg = source.replace('<svg ', `<svg fill="#fff" width="${width}" height="${width}" `);
const master = await sharp(Buffer.from(svg)).png().toBuffer();

for (const { src, sizes, purpose } of manifest.icons) {
  const size = parseInt(sizes, 10);
  const maskable = purpose === 'maskable';
  // The diagonal reaches 248 units from the centre of the 400-unit viewBox.
  // At 63% scale its tips sit inside the maskable safe radius of 40%.
  const inset = Math.round(size * (1 - (maskable ? 0.63 : 0.90)) / 2);
  const logo = await sharp(master)
    .resize({ width: size - 2 * inset, kernel: sharp.kernel.lanczos3 })
    .extend({
      top: inset, right: inset, bottom: inset, left: inset,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png().toBuffer();
  const tile = sharp(logo);
  if (maskable) tile.flatten({ background: manifest.background_color });
  await tile.png({ compressionLevel: 9 }).toFile(src);
}
