import express from 'express';
import multer from 'multer';
import archiver from 'archiver';
import path from 'node:path';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { config } from './config.js';
import * as store from './store.js';
import { processImage } from './images.js';
import * as views from './views.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

await store.init();
const SECRET = await store.secret(config.secret);
if (!config.adminPassword) console.warn('[lichtpost] ADMIN_PASSWORD ist nicht gesetzt, der Verwaltungsbereich bleibt gesperrt.');

const brand = {
  hasCss: fs.existsSync(path.join(store.dirs.brand, 'custom.css')),
  logo: ['logo.svg', 'logo.png', 'logo.webp'].find((f) => fs.existsSync(path.join(store.dirs.brand, f))) || '',
};
views.setup({ config, brand });

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback, linklocal, uniquelocal');

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  // Suchmaschinen und KI-Crawler: nichts aufnehmen, auch keine Bilder und Downloads
  res.set('X-Robots-Tag', 'noindex, nofollow, noimageindex, noarchive, nosnippet');
  next();
});

// Crawlen der ganzen Seite verbieten
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').set('Cache-Control', 'public, max-age=86400').send('User-agent: *\nDisallow: /\n');
});

const fontDir = (pkg) => path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'files');
app.use('/static', express.static(path.join(ROOT, 'public'), { maxAge: '7d' }));
app.use('/fonts', express.static(fontDir('@fontsource/bodoni-moda'), { maxAge: '365d', immutable: true }));
app.use('/fonts', express.static(fontDir('@fontsource/schibsted-grotesk'), { maxAge: '365d', immutable: true }));
app.use('/brand', express.static(store.dirs.brand, { maxAge: '1h' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

/* ---------- Hilfen ---------- */

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    try {
      out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {}
  }
  return out;
}

const hmac = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
const sign = (v) => `${v}.${hmac(v)}`;
function unsign(signed) {
  if (!signed) return null;
  const i = signed.lastIndexOf('.');
  if (i < 0) return null;
  const v = signed.slice(0, i);
  const a = Buffer.from(signed);
  const b = Buffer.from(sign(v));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? v : null;
}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 32).toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [salt, hash] = (stored || '').split(':');
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(pw, salt, 32);
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// Einfache Bremse gegen Passwort-Raten: 8 Fehlversuche je 15 Minuten
const fails = new Map();
const WINDOW = 15 * 60 * 1000;
const isLimited = (key) => {
  const f = fails.get(key);
  return f && f.n >= 8 && Date.now() - f.t < WINDOW;
};
const noteFail = (key) => {
  const f = fails.get(key);
  if (!f || Date.now() - f.t > WINDOW) fails.set(key, { n: 1, t: Date.now() });
  else f.n++;
};

// Hinter dem Cloudflare-Tunnel steht die echte Adresse im Kopf CF-Connecting-IP
const clientIp = (req) => req.get('cf-connecting-ip') || req.ip;

const isAdmin = (req) => {
  const v = unsign(parseCookies(req).lp_admin);
  if (!v) return false;
  const [kind, exp] = v.split(':');
  return kind === 'admin' && Number(exp) > Date.now();
};

const unlockCookie = (g) => `lp_${g.id}`;
const unlockValue = (g) => `${g.id}:${g.passwordHash.slice(0, 24)}`;

function access(req, g) {
  if (isAdmin(req)) return 'ok';
  if (g.expiresAt && new Date(`${g.expiresAt}T23:59:59`) < new Date()) return 'expired';
  if (g.passwordHash && unsign(parseCookies(req)[unlockCookie(g)]) !== unlockValue(g)) return 'locked';
  return 'ok';
}

const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
const sorted = (g) => [...g.images].sort((a, b) => collator.compare(a.name, b.name));
const publicUrl = (req, g) => `${config.baseUrl || `${req.protocol}://${req.get('host')}`}/g/${g.id}`;

function fixName(name) {
  // Browser senden UTF-8, der Upload-Parser liest Latin-1: Umlaute reparieren
  const fixed = Buffer.from(name, 'latin1').toString('utf8');
  const clean = (fixed.includes('�') ? name : fixed).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return clean.slice(0, 180) || 'bild';
}

function sha256(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

const ALLOWED = new Set(['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.avif', '.gif']);

/* ---------- Middleware ---------- */

async function loadGallery(req, res, next) {
  const g = await store.get(req.params.id);
  if (!g) return res.status(404).send(views.notFound());
  req.gallery = g;
  next();
}

function requireAdmin(req, res, next) {
  if (!isAdmin(req)) {
    if (req.method === 'GET') return res.redirect('/admin');
    return res.status(401).json({ error: 'Bitte neu anmelden.' });
  }
  const origin = req.get('origin');
  if (req.method !== 'GET' && origin) {
    try {
      if (new URL(origin).host !== req.get('host')) return res.status(403).send('Anfrage von fremder Seite abgelehnt.');
    } catch {
      return res.status(403).send('Anfrage abgelehnt.');
    }
  }
  next();
}

function requireAccess(req, res, next) {
  if (access(req, req.gallery) !== 'ok') return res.status(403).send('Kein Zugriff');
  next();
}

function findImage(req, res, next) {
  const img = req.gallery.images.find((i) => i.id === req.params.img);
  if (!img) return res.status(404).send('Bild nicht gefunden');
  req.image = img;
  next();
}

/* ---------- Öffentliche Seiten ---------- */

app.get('/api/health', (req, res) => res.json({ ok: true, version: config.version }));

app.get('/', (req, res) => {
  if (config.brandUrl) return res.redirect(config.brandUrl);
  res.send(views.home());
});

app.get('/g/:id', loadGallery, (req, res) => {
  const g = req.gallery;
  const state = access(req, g);
  if (state === 'expired') return res.status(410).send(views.expired(g));
  if (state === 'locked') return res.send(views.gate(g, req.query.falsch === '1'));
  res.send(views.gallery(g, sorted(g), { admin: isAdmin(req) }));
});

app.post('/g/:id/unlock', loadGallery, (req, res) => {
  const g = req.gallery;
  const key = `g:${clientIp(req)}`;
  if (isLimited(key)) return res.status(429).send(views.gate(g, false, true));
  if (g.passwordHash && checkPassword(String(req.body.password || ''), g.passwordHash)) {
    res.cookie(unlockCookie(g), sign(unlockValue(g)), {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure,
      maxAge: 30 * 24 * 3600 * 1000,
      path: '/',
    });
    return res.redirect(303, `/g/${g.id}`);
  }
  noteFail(key);
  res.redirect(303, `/g/${g.id}?falsch=1`);
});

function sendVariant(kind) {
  return (req, res) => {
    res.set('Cache-Control', 'private, max-age=2592000, immutable');
    res.type('image/webp');
    res.sendFile(store.filePath(req.gallery, req.image, kind));
  };
}
app.get('/g/:id/t/:img', loadGallery, requireAccess, findImage, sendVariant('thumb'));
app.get('/g/:id/p/:img', loadGallery, requireAccess, findImage, sendVariant('preview'));

app.get('/g/:id/d/:img', loadGallery, requireAccess, findImage, async (req, res) => {
  const g = req.gallery;
  if (!g.allowDownload && !isAdmin(req)) return res.status(403).send('Downloads sind für diese Galerie ausgeschaltet.');
  if (!isAdmin(req)) store.update(g.id, (x) => void x.downloads.single++).catch(() => {});
  res.download(store.filePath(g, req.image, 'original'), req.image.name);
});

// Original zum Hineinzoomen, nur wenn Downloads erlaubt sind (wird nicht gezählt)
const INLINE = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif']);
app.get('/g/:id/o/:img', loadGallery, requireAccess, findImage, (req, res) => {
  if (!req.gallery.allowDownload && !isAdmin(req)) return res.status(403).send('Nicht erlaubt');
  if (!INLINE.has(req.image.ext)) return res.status(415).send('Format nicht anzeigbar');
  res.set('Cache-Control', 'private, max-age=2592000, immutable');
  res.sendFile(store.filePath(req.gallery, req.image, 'original'));
});

// Sterne vergeben: sterne=0 entfernt die Bewertung
app.post('/g/:id/bewertung/:img', loadGallery, requireAccess, findImage, async (req, res) => {
  const g = req.gallery;
  if (!g.allowRating && !isAdmin(req)) return res.status(403).json({ error: 'Bewertung ist ausgeschaltet.' });
  const origin = req.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Abgelehnt' });
    } catch {
      return res.status(403).json({ error: 'Abgelehnt' });
    }
  }
  const n = Math.max(0, Math.min(5, parseInt(req.body.sterne, 10) || 0));
  await store.update(g.id, (x) => {
    x.ratings ||= {};
    if (n) x.ratings[req.image.id] = n;
    else delete x.ratings[req.image.id];
  });
  res.json({ ok: true, sterne: n });
});

// ZIP: alle Bilder, eine Auswahl (POST bilder=id,id,…) oder ab einer Sternzahl (?sterne=3)
app.get('/g/:id/zip', loadGallery, requireAccess, (req, res) => sendZip(req, res, null));
app.post('/g/:id/zip', loadGallery, requireAccess, (req, res) =>
  sendZip(req, res, new Set(String(req.body.bilder || '').split(',').filter(Boolean)))
);

function sendZip(req, res, only) {
  const g = req.gallery;
  if (!g.allowDownload && !isAdmin(req)) return res.status(403).send('Downloads sind für diese Galerie ausgeschaltet.');
  let images = sorted(g);
  let suffix = '';
  if (only) {
    images = images.filter((i) => only.has(i.id));
    suffix = ' (Auswahl)';
  }
  const minStars = parseInt(req.query.sterne, 10);
  if (minStars > 0) {
    images = images.filter((i) => (g.ratings?.[i.id] || 0) >= minStars);
    suffix = ` (ab ${minStars} ${minStars === 1 ? 'Stern' : 'Sternen'})`;
  }
  if (!images.length) return res.redirect(303, `/g/${g.id}`);
  if (!isAdmin(req)) store.update(g.id, (x) => void x.downloads.zip++).catch(() => {});

  res.attachment(`${g.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'Galerie'}${suffix}.zip`);
  // Fotos sind schon komprimiert: nur einpacken, nicht noch einmal packen
  const archive = archiver('zip', { store: true });
  archive.on('error', (err) => res.destroy(err));
  req.on('close', () => archive.abort());
  archive.pipe(res);

  const used = new Set();
  for (const img of images) {
    let name = /\.[a-z0-9]{2,5}$/i.test(img.name) ? img.name : img.name + img.ext;
    const base = name;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = base.replace(/(\.[^.]+)?$/, `-${k}$1`);
    used.add(name.toLowerCase());
    archive.file(store.filePath(g, img, 'original'), { name, date: new Date(img.uploadedAt) });
  }
  archive.finalize();
}

/* ---------- Verwaltung ---------- */

app.get('/admin', async (req, res) => {
  if (!isAdmin(req)) return res.send(views.login({ disabled: !config.adminPassword }));
  const galleries = await store.list();
  res.send(views.dashboard(galleries, (g) => publicUrl(req, g)));
});

app.post('/admin/login', (req, res) => {
  const key = `a:${clientIp(req)}`;
  if (isLimited(key)) return res.status(429).send(views.login({ error: 'Zu viele Versuche. Bitte in 15 Minuten noch einmal.' }));
  if (config.adminPassword && safeEqual(String(req.body.password || ''), config.adminPassword)) {
    const exp = Date.now() + 14 * 24 * 3600 * 1000;
    res.cookie('lp_admin', sign(`admin:${exp}`), {
      httpOnly: true,
      sameSite: 'strict',
      secure: req.secure,
      maxAge: 14 * 24 * 3600 * 1000,
      path: '/',
    });
    return res.redirect(303, '/admin');
  }
  noteFail(key);
  res.status(401).send(views.login({ error: 'Das Passwort stimmt nicht.' }));
});

app.post('/admin/logout', (req, res) => {
  res.clearCookie('lp_admin', { path: '/' });
  res.redirect(303, '/admin');
});

app.post('/admin/g', requireAdmin, async (req, res) => {
  const g = await store.create({ title: String(req.body.title || '').trim().slice(0, 140) });
  res.redirect(303, `/admin/g/${g.id}`);
});

app.get('/admin/g/:id', requireAdmin, loadGallery, (req, res) => {
  res.send(views.edit(req.gallery, sorted(req.gallery), publicUrl(req, req.gallery), req.query.gespeichert === '1'));
});

app.post('/admin/g/:id', requireAdmin, loadGallery, async (req, res) => {
  const b = req.body;
  const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '');
  await store.update(req.gallery.id, (g) => {
    g.title = String(b.title || '').trim().slice(0, 140) || 'Ohne Titel';
    g.subtitle = String(b.subtitle || '').trim().slice(0, 200);
    g.eventDate = date(b.eventDate);
    g.expiresAt = date(b.expiresAt);
    g.message = String(b.message || '').trim().slice(0, 2000);
    g.allowDownload = b.allowDownload === 'on';
    g.allowRating = b.allowRating === 'on';
    if (b.removePassword === 'on') g.passwordHash = '';
    else if (String(b.password || '').trim()) g.passwordHash = hashPassword(String(b.password).trim());
  });
  res.redirect(303, `/admin/g/${req.gallery.id}?gespeichert=1`);
});

app.post('/admin/g/:id/loeschen', requireAdmin, loadGallery, async (req, res) => {
  await store.remove(req.gallery.id);
  res.redirect(303, '/admin');
});

const upload = multer({
  dest: store.dirs.tmp,
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1, fields: 5 },
});

app.post('/admin/g/:id/upload', requireAdmin, loadGallery, upload.single('file'), async (req, res) => {
  const f = req.file;
  if (!f) return res.status(400).json({ error: 'Keine Datei erhalten.' });
  const name = fixName(f.originalname);
  const ext = path.extname(name).toLowerCase();
  if (!ALLOWED.has(ext)) {
    await fsp.rm(f.path, { force: true });
    return res.status(415).json({ error: `${name}: Dieses Format wird nicht unterstützt (JPG, PNG, WebP, TIFF, AVIF).` });
  }
  // Der Browser schickt eine SHA-256-Prüfsumme mit. Weicht sie ab, ist die Datei
  // unterwegs beschädigt worden und der Browser schickt sie noch einmal.
  const want = String(req.get('x-sha256') || '').toLowerCase();
  if (want) {
    const got = await sha256(f.path);
    if (got !== want) {
      await fsp.rm(f.path, { force: true });
      return res.status(409).json({ error: `${name}: kam beschädigt an.`, retry: true });
    }
  }
  const g = req.gallery;
  const dir = store.galleryDir(g.id);
  const id = store.newId(12);
  let info;
  try {
    info = await processImage(f.path, dir, id);
  } catch {
    await fsp.rm(f.path, { force: true });
    return res.status(422).json({ error: `${name}: Die Datei lässt sich nicht als Bild lesen.` });
  }
  await fsp.rename(f.path, path.join(dir, 'original', id + ext));
  const image = { id, name, ext, size: f.size, ...info, uploadedAt: new Date().toISOString() };
  await store.update(g.id, (x) => {
    x.images.push(image);
    if (!x.cover) x.cover = id;
  });
  res.json(image);
});

// Bewertete Dateinamen als Liste, z. B. für die Suche in Lightroom
app.get('/admin/g/:id/bewertungen.txt', requireAdmin, loadGallery, (req, res) => {
  const g = req.gallery;
  const min = Math.max(1, parseInt(req.query.sterne, 10) || 1);
  const lines = sorted(g)
    .filter((i) => (g.ratings?.[i.id] || 0) >= min)
    .map((i) => `${i.name}\t${'*'.repeat(g.ratings[i.id])}`);
  res.type('text/plain; charset=utf-8');
  res.attachment(`${g.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'Galerie'} Bewertungen.txt`);
  res.send(lines.join('\n') + '\n');
});

app.post('/admin/g/:id/bewertungen-loeschen', requireAdmin, loadGallery, async (req, res) => {
  await store.update(req.gallery.id, (g) => void (g.ratings = {}));
  res.redirect(303, `/admin/g/${req.gallery.id}`);
});

app.post('/admin/g/:id/titelbild/:img', requireAdmin, loadGallery, findImage, async (req, res) => {
  await store.update(req.gallery.id, (g) => void (g.cover = req.image.id));
  res.json({ ok: true });
});

app.post('/admin/g/:id/bild-loeschen/:img', requireAdmin, loadGallery, findImage, async (req, res) => {
  const g = req.gallery;
  const img = req.image;
  const updated = await store.update(g.id, (x) => {
    x.images = x.images.filter((i) => i.id !== img.id);
    if (x.ratings) delete x.ratings[img.id];
    if (x.cover === img.id) x.cover = x.images[0]?.id || '';
  });
  for (const kind of ['original', 'preview', 'thumb']) await fsp.rm(store.filePath(g, img, kind), { force: true });
  res.json({ ok: true, cover: updated.cover });
});

/* ---------- Fehler ---------- */

app.use((req, res) => res.status(404).send(views.notFound()));

app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? `Die Datei ist größer als ${config.maxUploadMb} MB.` : 'Upload fehlgeschlagen.';
    return res.status(413).json({ error: msg });
  }
  console.error(err);
  if (res.headersSent) return res.destroy();
  if (req.path.startsWith('/admin/g/') && req.method === 'POST') return res.status(500).json({ error: 'Serverfehler, bitte noch einmal versuchen.' });
  res.status(err.status || 500).send(views.notFound('Da ist etwas schiefgelaufen.'));
});

app.listen(config.port, () => console.log(`[lichtpost] läuft auf Port ${config.port}`));
