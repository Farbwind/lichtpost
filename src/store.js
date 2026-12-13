// Ablage: jede Galerie ist ein Ordner mit gallery.json und den Unterordnern
// original/, preview/ und thumb/. Keine Datenbank nötig, Backup = Ordner kopieren.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA = path.resolve(process.env.DATA_DIR || './data');
export const dirs = {
  galleries: path.join(DATA, 'galleries'),
  tmp: path.join(DATA, 'tmp'),
  brand: path.join(DATA, 'brand'),
};

export async function init() {
  for (const d of Object.values(dirs)) await fs.mkdir(d, { recursive: true });
  // Reste abgebrochener Uploads entfernen
  for (const f of await fs.readdir(dirs.tmp)) await fs.rm(path.join(dirs.tmp, f), { force: true, recursive: true });
}

export async function secret(fromEnv) {
  if (fromEnv) return fromEnv;
  const file = path.join(DATA, 'secret');
  try {
    return (await fs.readFile(file, 'utf8')).trim();
  } catch {
    const s = crypto.randomBytes(32).toString('hex');
    await fs.writeFile(file, s, { mode: 0o600 });
    return s;
  }
}

const ALPHA = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newId(len = 12) {
  let s = '';
  for (const b of crypto.randomBytes(len)) s += ALPHA[b % ALPHA.length];
  return s;
}

export const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9]{6,40}$/.test(id);
export const galleryDir = (id) => path.join(dirs.galleries, id);

export function filePath(g, img, kind) {
  if (kind === 'original') return path.join(galleryDir(g.id), 'original', img.id + img.ext);
  return path.join(galleryDir(g.id), kind, img.id + '.webp');
}

const cache = new Map();

async function read(id) {
  if (cache.has(id)) return cache.get(id);
  try {
    const g = JSON.parse(await fs.readFile(path.join(galleryDir(id), 'gallery.json'), 'utf8'));
    cache.set(id, g);
    return g;
  } catch {
    return null;
  }
}

async function write(g) {
  const file = path.join(galleryDir(g.id), 'gallery.json');
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(g, null, 2));
  await fs.rename(tmp, file);
  cache.set(g.id, g);
}

export const get = (id) => (validId(id) ? read(id) : Promise.resolve(null));

// Änderungen pro Galerie nacheinander ausführen, damit parallele Uploads
// sich nicht gegenseitig die Bildliste überschreiben.
const locks = new Map();
export function update(id, fn) {
  const prev = locks.get(id) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const g = await read(id);
      if (!g) throw Object.assign(new Error('Galerie nicht gefunden'), { status: 404 });
      const copy = structuredClone(g);
      await fn(copy);
      copy.updatedAt = new Date().toISOString();
      await write(copy);
      return copy;
    });
  locks.set(id, next);
  next
    .finally(() => {
      if (locks.get(id) === next) locks.delete(id);
    })
    .catch(() => {});
  return next;
}

export async function create({ title }) {
  const id = newId(12);
  const dir = galleryDir(id);
  for (const sub of ['original', 'preview', 'thumb']) await fs.mkdir(path.join(dir, sub), { recursive: true });
  const now = new Date().toISOString();
  const g = {
    id,
    title: title || 'Neue Galerie',
    subtitle: '',
    eventDate: '',
    message: '',
    passwordHash: '',
    expiresAt: '',
    allowDownload: true,
    allowRating: false,
    ratings: {},
    cover: '',
    images: [],
    downloads: { zip: 0, single: 0 },
    createdAt: now,
    updatedAt: now,
  };
  await write(g);
  return g;
}

export async function list() {
  const ids = await fs.readdir(dirs.galleries).catch(() => []);
  const all = await Promise.all(ids.filter(validId).map(read));
  return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function remove(id) {
  if (!validId(id)) return;
  await fs.rm(galleryDir(id), { recursive: true, force: true });
  cache.delete(id);
}
