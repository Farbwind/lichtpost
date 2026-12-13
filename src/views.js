// HTML-Vorlagen. Bewusst ohne Template-Engine: alles steht hier an einem Ort
// und lässt sich direkt anpassen.

let config = {};
let brand = {};
export function setup(o) {
  config = o.config;
  brand = o.brand;
}

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const nf = (opts) => new Intl.NumberFormat('de-DE', opts);
export function bytes(n) {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1000 && i < u.length - 1) {
    n /= 1000;
    i++;
  }
  return `${nf({ maximumFractionDigits: i > 1 && n < 10 ? 1 : 0 }).format(n)} ${u[i]}`;
}
export function date(d) {
  if (!d) return '';
  return new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${d}T12:00:00`));
}
const plural = (n, one, many) => `${nf().format(n)} ${n === 1 ? one : many}`;
const totalSize = (g) => g.images.reduce((s, i) => s + (i.size || 0), 0);

const icon = {
  download:
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 19.5h14"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 4-8 8 8 8"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/></svg>',
  starLine: '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.8 2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7.9-5.6-4-3.9 5.6-.8z"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5.5 12.5 4 4 9-9.5"/></svg>',
  zoom: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5M10.5 7.5v6M7.5 10.5h6" class="zoom-plus"/></svg>',
  trash:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5h10L18 7M9 7V4.5h6V7"/></svg>',
};

function layout({ title, body, bodyClass = '', noindex = true }) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
${noindex ? '<meta name="robots" content="noindex, nofollow, noimageindex, noarchive">' : ''}
<meta name="theme-color" content="#f3f2ef">
<link rel="preload" href="/fonts/bodoni-moda-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/static/lichtpost.css?v=${config.version}">
<style>:root{--accent:${config.accent}}</style>
${brand.hasCss ? `<link rel="stylesheet" href="/brand/custom.css?v=${config.version}">` : ''}
<script>document.documentElement.classList.add('js')</script>
</head>
<body class="${bodyClass}">
${body}
</body>
</html>`;
}

function brandMark() {
  const inner = brand.logo
    ? `<img src="/brand/${esc(brand.logo)}" alt="${esc(config.brandName)}" class="brand-logo">`
    : esc(config.brandName);
  return config.brandUrl
    ? `<a class="brand" href="${esc(config.brandUrl)}">${inner}</a>`
    : `<span class="brand">${inner}</span>`;
}

function footer() {
  const text = config.footerText || `${config.brandName}`;
  return `<footer class="foot"><span>${esc(text)}</span><span>Zugestellt mit Lichtpost</span></footer>`;
}

/* ---------- Galerie ---------- */

export function gallery(g, images, { admin }) {
  const size = totalSize(g);
  const cover = images.find((i) => i.id === g.cover) || images[0];
  const dl = g.allowDownload && images.length > 0;
  const rate = !!g.allowRating && images.length > 0;
  const ratings = g.ratings || {};
  const zipBtn = (cls = '') =>
    dl
      ? `<a class="btn btn-primary ${cls}" href="/g/${g.id}/zip" data-zip>${icon.download}<span data-zip-label>Alle herunterladen</span><span class="btn-meta">${bytes(size)}</span></a>`
      : '';

  const facts = [
    g.eventDate && ['Datum', date(g.eventDate)],
    ['Bilder', nf().format(images.length)],
    dl && ['Größe', `${bytes(size)} als ZIP`],
    g.expiresAt && ['Verfügbar bis', date(g.expiresAt)],
  ].filter(Boolean);

  const hints = [
    dl && 'Einzelne Bilder lädst du über das Pfeilsymbol am Bild herunter. Mit dem Kreis oben links wählst du Bilder aus und lädst nur diese.',
    rate && 'In der großen Ansicht kannst du Bilder mit Sternen bewerten. So sehe ich, welche dir am wichtigsten sind.',
  ].filter(Boolean);

  const tiles = images
    .map((img, i) => {
      const r = (img.width / img.height).toFixed(4);
      return `<li class="tile" data-id="${img.id}" style="--r:${r};--c:${esc(img.color)}">
  <a class="tile-open" href="/g/${g.id}/p/${img.id}" data-index="${i}"><img src="/g/${g.id}/t/${img.id}" width="${img.width}" height="${img.height}" alt="Bild ${i + 1} von ${images.length}" loading="${i < 8 ? 'eager' : 'lazy'}" decoding="async"></a>
  ${dl ? `<button class="tile-sel" type="button" aria-pressed="false" aria-label="${esc(img.name)} auswählen">${icon.check}</button>` : ''}
  ${rate ? `<span class="tile-stars" aria-hidden="true"></span>` : ''}
  ${dl ? `<a class="tile-dl" href="/g/${g.id}/d/${img.id}" download aria-label="${esc(img.name)} herunterladen">${icon.download}</a>` : ''}
</li>`;
    })
    .join('\n');

  const data = images.map((img) => ({
    i: img.id,
    n: img.name,
    w: img.width,
    h: img.height,
    c: img.color,
    s: img.size,
    r: ratings[img.id] || 0,
    t: `/g/${g.id}/t/${img.id}`,
    p: `/g/${g.id}/p/${img.id}`,
    d: dl ? `/g/${g.id}/d/${img.id}` : '',
    o: dl && /^\.(jpe?g|png|webp|avif|gif)$/.test(img.ext) ? `/g/${g.id}/o/${img.id}` : '',
  }));

  const stars = [1, 2, 3, 4, 5]
    .map((n) => `<button class="star" type="button" data-star="${n}" aria-label="${n} ${n === 1 ? 'Stern' : 'Sterne'}">${icon.starLine}</button>`)
    .join('');

  const body = `
${admin ? `<div class="admin-hint">Du siehst diese Galerie als Admin. <a href="/admin/g/${g.id}">Bearbeiten</a></div>` : ''}
<header class="bar">
  ${brandMark()}
  ${zipBtn('bar-zip')}
</header>
<main>
  <section class="intro${cover ? '' : ' intro-empty'}">
    ${
      cover
        ? `<figure class="cover" style="--c:${esc(cover.color)}"><img src="/g/${g.id}/p/${cover.id}" width="${cover.width}" height="${cover.height}" alt="" fetchpriority="high"></figure>`
        : ''
    }
    <div class="label">
      <h1>${esc(g.title)}</h1>
      ${g.subtitle ? `<p class="label-sub">${esc(g.subtitle)}</p>` : ''}
      <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      ${g.message ? `<p class="message">${esc(g.message)}</p>` : ''}
      ${dl || rate ? `<div class="label-actions">${zipBtn('btn-lg')}${hints.map((h) => `<p class="hint">${h}</p>`).join('')}</div>` : ''}
    </div>
  </section>
  <section class="wall" aria-label="Alle Bilder" data-gallery="${g.id}" data-dl="${dl ? 1 : 0}" data-rate="${rate ? 1 : 0}">
    ${
      images.length && (dl || rate)
        ? `<div class="wall-tools" role="group" aria-label="Bilder filtern">
      <button class="filter is-on" type="button" data-filter="alle" aria-pressed="true">Alle <span>${images.length}</span></button>
      ${rate ? '<button class="filter" type="button" data-filter="bewertet" aria-pressed="false">Bewertet <span data-n="bewertet">0</span></button>' : ''}
      ${dl ? '<button class="filter" type="button" data-filter="auswahl" aria-pressed="false">Ausgewählt <span data-n="auswahl">0</span></button>' : ''}
    </div>`
        : ''
    }
    ${images.length ? `<ul class="grid">${tiles}</ul><p class="empty" data-empty hidden>In dieser Ansicht ist noch kein Bild.</p>` : '<p class="empty">Die Bilder sind gleich da. Schau bald wieder vorbei.</p>'}
  </section>
</main>
${
  dl
    ? `<form class="selbar" method="post" action="/g/${g.id}/zip" data-selbar hidden>
  <input type="hidden" name="bilder" data-sel-input>
  <p class="selbar-text" aria-live="polite"><strong data-sel-count>0</strong> <span data-sel-word>Bilder</span> ausgewählt <span class="selbar-size" data-sel-size></span></p>
  <button class="link-btn" type="button" data-sel-clear>Auswahl aufheben</button>
  <button class="btn btn-primary" type="submit" data-sel-zip>${icon.download}<span>Auswahl herunterladen</span></button>
</form>`
    : ''
}
${footer()}
<dialog class="lb" aria-label="Bildansicht" tabindex="-1">
  <div class="lb-stage">
    <img class="lb-img" alt="" draggable="false">
    <button class="icon-btn lb-nav lb-prev" type="button" aria-label="Vorheriges Bild">${icon.prev}</button>
    <button class="icon-btn lb-nav lb-next" type="button" aria-label="Nächstes Bild">${icon.next}</button>
  </div>
  <div class="lb-bar">
    <span class="lb-count" aria-live="polite"></span>
    <span class="lb-name"></span>
    ${rate ? `<span class="lb-stars" role="group" aria-label="Bewertung">${stars}</span>` : ''}
    <button class="icon-btn lb-zoom" type="button" aria-label="Vergrößern" aria-pressed="false">${icon.zoom}</button>
    ${dl ? `<button class="icon-btn lb-sel" type="button" aria-pressed="false" aria-label="Bild auswählen">${icon.check}</button>` : ''}
    ${dl ? `<a class="btn lb-dl" href="#" download>${icon.download}<span>Herunterladen</span></a>` : ''}
    <button class="icon-btn lb-close" type="button" aria-label="Schließen">${icon.close}</button>
  </div>
</dialog>
<script type="application/json" id="lp-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="/static/gallery.js?v=${config.version}" defer></script>`;
  return layout({ title: `${g.title} · ${config.brandName}`, body, bodyClass: 'page-gallery' });
}

export function gate(g, wrong, limited) {
  const body = `
<header class="bar">${brandMark()}</header>
<main class="center">
  <form class="gate" method="post" action="/g/${g.id}/unlock">
    <h1>${esc(g.title)}</h1>
    <p>Diese Galerie ist geschützt. Das Passwort steht in der Nachricht, mit der du den Link bekommen hast.</p>
    <label class="field">
      <span>Passwort</span>
      <input type="password" name="password" autocomplete="current-password" required autofocus>
    </label>
    ${wrong ? '<p class="err" role="alert">Das Passwort passt nicht. Achte auf Groß- und Kleinschreibung.</p>' : ''}
    ${limited ? '<p class="err" role="alert">Zu viele Versuche. Bitte in 15 Minuten noch einmal.</p>' : ''}
    <button class="btn btn-primary btn-lg" type="submit">Galerie öffnen</button>
  </form>
</main>
${footer()}`;
  return layout({ title: `${g.title} · ${config.brandName}`, body, bodyClass: 'page-gate' });
}

export function expired(g) {
  const body = `
<header class="bar">${brandMark()}</header>
<main class="center">
  <div class="gate">
    <h1>Diese Galerie ist nicht mehr online</h1>
    <p>„${esc(g.title)}“ war bis ${esc(date(g.expiresAt))} verfügbar. Wenn du die Bilder noch brauchst, melde dich einfach bei ${esc(config.brandName)}.</p>
  </div>
</main>
${footer()}`;
  return layout({ title: `${g.title} · ${config.brandName}`, body, bodyClass: 'page-gate' });
}

export function notFound(text = 'Diese Seite gibt es nicht.') {
  const body = `
<header class="bar">${brandMark()}</header>
<main class="center"><div class="gate"><h1>${esc(text)}</h1><p>Prüf am besten den Link noch einmal, den du bekommen hast.</p></div></main>
${footer()}`;
  return layout({ title: config.brandName, body, bodyClass: 'page-gate' });
}

export function home() {
  const body = `
<header class="bar">${brandMark()}</header>
<main class="center"><div class="gate"><h1>${esc(config.brandName)}</h1><p>Hier werden Bilder zugestellt. Du brauchst dafür den Link zu deiner Galerie.</p></div></main>
${footer()}`;
  return layout({ title: config.brandName, body, bodyClass: 'page-gate' });
}

/* ---------- Verwaltung ---------- */

function adminBar() {
  return `<header class="bar a-bar">
  <a class="brand" href="/admin">Lichtpost</a>
  <form method="post" action="/admin/logout"><button class="link-btn" type="submit">Abmelden</button></form>
</header>`;
}

export function login({ error, disabled } = {}) {
  const body = `
<main class="center">
  <form class="gate" method="post" action="/admin/login">
    <h1>Lichtpost</h1>
    ${
      disabled
        ? '<p class="err">Es ist kein Admin-Passwort gesetzt. Trag ADMIN_PASSWORD in die .env ein und starte den Container neu.</p>'
        : `<label class="field"><span>Admin-Passwort</span><input type="password" name="password" autocomplete="current-password" required autofocus></label>
    ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}
    <button class="btn btn-primary btn-lg" type="submit">Anmelden</button>`
    }
  </form>
</main>`;
  return layout({ title: 'Lichtpost · Anmelden', body, bodyClass: 'page-gate page-admin' });
}

export function dashboard(galleries, urlFor) {
  const rows = galleries
    .map((g) => {
      const cover = g.images.find((i) => i.id === g.cover);
      const expired = g.expiresAt && new Date(`${g.expiresAt}T23:59:59`) < new Date();
      const chips = [
        g.passwordHash && 'Passwort',
        !g.allowDownload && 'Ohne Download',
        g.ratings && Object.keys(g.ratings).length && `${Object.keys(g.ratings).length} bewertet`,
        expired ? 'Abgelaufen' : g.expiresAt && `bis ${date(g.expiresAt)}`,
      ].filter(Boolean);
      const dls = g.downloads.zip + g.downloads.single;
      return `<li class="g-row">
  <a class="g-thumb" href="/admin/g/${g.id}" style="--c:${esc(cover?.color || '#e4e2dd')}">${cover ? `<img src="/g/${g.id}/t/${cover.id}" alt="" loading="lazy">` : ''}</a>
  <div class="g-main">
    <a class="g-title" href="/admin/g/${g.id}">${esc(g.title)}</a>
    <p class="g-meta">${[g.eventDate && date(g.eventDate), plural(g.images.length, 'Bild', 'Bilder'), g.images.length && bytes(totalSize(g)), plural(dls, 'Download', 'Downloads')].filter(Boolean).join(' · ')}</p>
    ${chips.length ? `<p class="chips">${chips.map((c) => `<span class="chip${c === 'Abgelaufen' ? ' chip-warn' : ''}">${esc(c)}</span>`).join('')}</p>` : ''}
  </div>
  <div class="g-actions">
    <a class="btn" href="${esc(urlFor(g))}" target="_blank" rel="noopener">Ansehen</a>
    <a class="btn btn-primary" href="/admin/g/${g.id}">Bearbeiten</a>
  </div>
</li>`;
    })
    .join('\n');

  const body = `
${adminBar()}
<main class="a-wrap">
  <div class="a-head">
    <h1 class="a-h1">Galerien</h1>
    <form class="new-g" method="post" action="/admin/g">
      <label class="sr-only" for="new-title">Name der neuen Galerie</label>
      <input id="new-title" name="title" placeholder="z. B. Anja & Lukas, Hochzeit" required maxlength="140">
      <button class="btn btn-primary" type="submit">Galerie anlegen</button>
    </form>
  </div>
  ${galleries.length ? `<ul class="g-list">${rows}</ul>` : '<p class="empty">Noch keine Galerie. Gib oben einen Namen ein und leg die erste an.</p>'}
</main>`;
  return layout({ title: 'Lichtpost · Galerien', body, bodyClass: 'page-admin' });
}

export function edit(g, images, url, saved) {
  const tiles = images.map((img) => adminTile(g, img)).join('\n');
  const body = `
${adminBar()}
<main class="a-wrap">
  <p class="back"><a href="/admin">Alle Galerien</a></p>
  <h1 class="a-h1">${esc(g.title)}</h1>
  <div class="share">
    <label class="sr-only" for="share-url">Link zur Galerie</label>
    <input id="share-url" value="${esc(url)}" readonly>
    <button class="btn btn-primary" type="button" data-copy="#share-url">Link kopieren</button>
    <a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Ansehen</a>
  </div>

  <div class="edit-grid">
    <section class="edit-main" aria-label="Bilder">
      <label class="drop" data-drop>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/tiff,image/avif,image/gif" multiple hidden data-file>
        <strong>Bilder hierher ziehen</strong>
        <span>oder klicken, um sie auszuwählen. JPG, PNG, WebP, TIFF, bis ${config.maxUploadMb} MB pro Bild.</span>
      </label>
      <div class="up-status" data-status hidden>
        <div class="progress"><span data-bar></span></div>
        <p data-status-text></p>
        <ul class="up-errors" data-errors></ul>
      </div>
      <p class="a-count" data-count>${plural(images.length, 'Bild', 'Bilder')} · ${bytes(totalSize(g))}</p>
      ${ratingTools(g, images)}
      <ul class="a-grid" data-grid data-gallery="${g.id}" data-cover="${esc(g.cover)}">${tiles}</ul>
      <template data-tile-tpl>${adminTile(g, { id: '__ID__', name: '__NAME__', color: '#e4e2dd' })}</template>
    </section>

    <aside class="edit-side">
      <form class="settings" method="post" action="/admin/g/${g.id}">
        <h2>Einstellungen</h2>
        ${saved ? '<p class="ok" role="status">Gespeichert.</p>' : ''}
        <label class="field"><span>Titel</span><input name="title" value="${esc(g.title)}" required maxlength="140"></label>
        <label class="field"><span>Untertitel</span><input name="subtitle" value="${esc(g.subtitle)}" maxlength="200" placeholder="z. B. Standesamt und Feier im Garten"></label>
        <label class="field"><span>Datum</span><input type="date" name="eventDate" value="${esc(g.eventDate)}"></label>
        <label class="field"><span>Persönliche Nachricht</span><textarea name="message" rows="4" maxlength="2000" placeholder="Steht neben dem Titelbild">${esc(g.message)}</textarea></label>
        <label class="field"><span>${g.passwordHash ? 'Neues Passwort' : 'Passwort (optional)'}</span><input type="text" name="password" autocomplete="off" placeholder="${g.passwordHash ? 'leer lassen = bleibt gleich' : 'ohne Passwort ist der Link offen'}"></label>
        ${g.passwordHash ? '<label class="check"><input type="checkbox" name="removePassword"> Passwortschutz entfernen</label>' : ''}
        <label class="field"><span>Online bis (optional)</span><input type="date" name="expiresAt" value="${esc(g.expiresAt)}"></label>
        <label class="check"><input type="checkbox" name="allowDownload" ${g.allowDownload ? 'checked' : ''}> Download erlauben</label>
        <label class="check"><input type="checkbox" name="allowRating" ${g.allowRating ? 'checked' : ''}> Bewertung mit Sternen erlauben</label>
        <button class="btn btn-primary" type="submit">Speichern</button>
        <p class="stats">${plural(g.downloads.zip, 'ZIP-Download', 'ZIP-Downloads')}, ${plural(g.downloads.single, 'Einzelbild', 'Einzelbilder')} geladen</p>
      </form>
      <form class="danger" method="post" action="/admin/g/${g.id}/loeschen" data-confirm="Galerie „${esc(g.title)}“ mit allen Bildern endgültig löschen?">
        <button class="btn btn-danger" type="submit">Galerie löschen</button>
      </form>
    </aside>
  </div>
</main>
<script src="/static/admin.js?v=${config.version}" defer></script>`;
  return layout({ title: `${g.title} · Lichtpost`, body, bodyClass: 'page-admin' });
}

function ratingTools(g, images) {
  const rated = images.filter((i) => g.ratings?.[i.id]);
  if (!g.allowRating && !rated.length) return '';
  if (!rated.length) return '<p class="rate-box rate-empty">Noch keine Bewertungen. Sobald jemand in der Galerie Sterne vergibt, siehst du sie hier.</p>';
  const counts = [5, 4, 3, 2, 1].map((n) => [n, rated.filter((i) => g.ratings[i.id] === n).length]);
  return `<div class="rate-box" data-rate-tools>
  <p class="rate-sum"><strong>${plural(rated.length, 'Bild', 'Bilder')} bewertet</strong> · ${counts.filter(([, c]) => c).map(([n, c]) => `${c}× ${'★'.repeat(n)}`).join(' · ')}</p>
  <div class="rate-actions">
    <label class="rate-filter">Zeigen
      <select data-rate-filter>
        <option value="0">alle Bilder</option>
        ${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">ab ${'★'.repeat(n)}</option>`).join('')}
      </select>
    </label>
    <button class="btn" type="button" data-copy-names>Dateinamen kopieren</button>
    <a class="btn" href="/admin/g/${g.id}/bewertungen.txt" data-rate-link="/admin/g/${g.id}/bewertungen.txt">Als Liste laden</a>
    <a class="btn btn-primary" href="/g/${g.id}/zip?sterne=1" data-rate-link="/g/${g.id}/zip">Bewertete als ZIP</a>
  </div>
  <script type="application/json" data-rate-names>${JSON.stringify(rated.map((i) => [i.name, g.ratings[i.id]])).replace(/</g, '\\u003c')}</script>
  <form method="post" action="/admin/g/${g.id}/bewertungen-loeschen" data-confirm="Alle Bewertungen dieser Galerie löschen?"><button class="link-btn" type="submit">Bewertungen zurücksetzen</button></form>
</div>`;
}

function adminTile(g, img) {
  const isCover = g.cover === img.id;
  return `<li class="a-tile${isCover ? ' is-cover' : ''}" data-id="${img.id}" data-stars="${g.ratings?.[img.id] || 0}" style="--c:${esc(img.color)}">
  <img src="/g/${g.id}/t/${img.id}" alt="${esc(img.name)}" loading="lazy">
  <span class="a-badge">Titelbild</span>
  ${g.ratings?.[img.id] ? `<span class="a-stars" aria-label="${g.ratings[img.id]} Sterne">${'★'.repeat(g.ratings[img.id])}</span>` : ''}
  <span class="a-name">${esc(img.name)}</span>
  <span class="a-tools">
    <button type="button" class="icon-btn" data-act="titelbild" title="Als Titelbild nehmen" aria-label="${esc(img.name)} als Titelbild nehmen">${icon.star}</button>
    <button type="button" class="icon-btn" data-act="bild-loeschen" title="Löschen" aria-label="${esc(img.name)} löschen">${icon.trash}</button>
  </span>
</li>`;
}
