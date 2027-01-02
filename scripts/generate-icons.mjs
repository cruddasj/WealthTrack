import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const manifest = JSON.parse(await readFile('manifest.webmanifest', 'utf8'));
const source = await readFile('assets/icons/app-logo.svg', 'utf8');
await mkdir('assets/icons/launch', { recursive: true });

// Render the vector once at twice the largest output width. Downsample each
// icon directly from this master to keep fine lines smooth at small sizes.
const width = 2 * Math.max(...manifest.icons.map(icon => parseInt(icon.sizes, 10)));
// Reinforce thin chart lines before resizing, without changing the in-app logo.
const svg = source.replace('<svg ', `<svg fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" width="${width}" height="${width}" `);
const master = await sharp(Buffer.from(svg)).png().toBuffer();

for (const { src, sizes, purpose } of manifest.icons) {
  const size = parseInt(sizes, 10);
  const maskable = purpose === 'maskable';
  // Leave space around the diagonal tips even after a circular crop.
  const inset = Math.round(size * (1 - (maskable ? 0.50 : 0.70)) / 2);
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
