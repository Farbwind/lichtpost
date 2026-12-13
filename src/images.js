import path from 'node:path';
import sharp from 'sharp';

sharp.cache(false);

// Erzeugt Vorschaubild (Raster) und Ansicht (Lightbox) als WebP.
// Das Original bleibt unverändert und wird so ausgeliefert, wie es hochgeladen wurde.
export async function processImage(src, dir, id) {
  const meta = await sharp(src, { failOn: 'none' }).metadata();
  let { width, height } = meta;
  if (!width || !height) throw new Error('Keine Bilddatei');
  if (meta.orientation && meta.orientation >= 5) [width, height] = [height, width];

  const base = sharp(src, { failOn: 'none' }).rotate();
  await base
    .clone()
    .resize({ width: 1200, height: 900, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(path.join(dir, 'thumb', id + '.webp'));
  await base
    .clone()
    .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 86 })
    .toFile(path.join(dir, 'preview', id + '.webp'));

  const { dominant } = await sharp(src, { failOn: 'none' }).resize(64, 64, { fit: 'inside' }).stats();
  const color = '#' + [dominant.r, dominant.g, dominant.b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return { width, height, color };
}
