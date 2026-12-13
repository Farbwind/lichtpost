(() => {
  const dataEl = document.getElementById('lp-data');
  if (!dataEl) return;
  const items = JSON.parse(dataEl.textContent);
  const byId = new Map(items.map((it) => [it.i, it]));
  const wall = document.querySelector('.wall');
  const gid = wall.dataset.gallery;
  const canDl = wall.dataset.dl === '1';
  const canRate = wall.dataset.rate === '1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tileEls = [...document.querySelectorAll('.tile')];
  const tileById = new Map(tileEls.map((t) => [t.dataset.id, t]));
  const nf = new Intl.NumberFormat('de-DE');
  const bytes = (n) => {
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
    return `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: i > 1 && n < 10 ? 1 : 0 }).format(n)} ${u[i]}`;
  };

  // Bilder sanft einblenden, sobald sie geladen sind
  for (const img of document.querySelectorAll('.tile img')) {
    if (img.complete && img.naturalWidth) img.classList.add('is-loaded');
    else {
      img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
      img.addEventListener('error', () => img.classList.add('is-loaded'), { once: true });
    }
  }

  // Download-Knopf oben erscheint, sobald der große Knopf aus dem Bild scrollt
  const bigZip = document.querySelector('.label-actions [data-zip]');
  if (bigZip && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => document.body.classList.toggle('show-bar-zip', !e.isIntersecting && e.boundingClientRect.top < 0)).observe(bigZip);
  } else document.body.classList.add('show-bar-zip');

  // Rückmeldung beim ZIP: der Server packt erst, dann startet der Download
  function busy(btn, label, text) {
    btn.classList.add('is-busy');
    const l = btn.querySelector(label);
    const old = l ? l.textContent : '';
    if (l) l.textContent = text;
    setTimeout(() => { btn.classList.remove('is-busy'); if (l) l.textContent = old; }, 5000);
  }
  document.querySelectorAll('[data-zip]').forEach((a) => a.addEventListener('click', () => {
    document.querySelectorAll('[data-zip]').forEach((b) => busy(b, '[data-zip-label]', 'Download startet'));
  }));

  /* ---------- Auswahl ---------- */

  const selKey = `lp-auswahl-${gid}`;
  const selected = new Set();
  try { JSON.parse(localStorage.getItem(selKey) || '[]').forEach((id) => byId.has(id) && selected.add(id)); } catch {}
  const selbar = document.querySelector('[data-selbar]');

  function renderSelection() {
    for (const t of tileEls) {
      const on = selected.has(t.dataset.id);
      t.classList.toggle('is-selected', on);
      t.querySelector('.tile-sel')?.setAttribute('aria-pressed', on);
    }
    document.body.classList.toggle('is-selecting', selected.size > 0);
    if (selbar) {
      selbar.hidden = selected.size === 0;
      selbar.querySelector('[data-sel-count]').textContent = nf.format(selected.size);
      selbar.querySelector('[data-sel-word]').textContent = selected.size === 1 ? 'Bild' : 'Bilder';
      const size = [...selected].reduce((s, id) => s + (byId.get(id)?.s || 0), 0);
      selbar.querySelector('[data-sel-size]').textContent = `(${bytes(size)})`;
      selbar.querySelector('[data-sel-input]').value = [...selected].join(',');
    }
    const n = document.querySelector('[data-n="auswahl"]');
    if (n) n.textContent = selected.size;
    try { localStorage.setItem(selKey, JSON.stringify([...selected])); } catch {}
    if (dlg.open) renderLbState();
    if (filter === 'auswahl') applyFilter();
  }
  function toggleSelect(id) {
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    renderSelection();
  }
  document.querySelectorAll('.tile-sel').forEach((b) =>
    b.addEventListener('click', () => toggleSelect(b.closest('.tile').dataset.id))
  );
  selbar?.querySelector('[data-sel-clear]').addEventListener('click', () => { selected.clear(); renderSelection(); });
  selbar?.addEventListener('submit', () => busy(selbar.querySelector('[data-sel-zip]'), 'span', 'Download startet'));

  /* ---------- Bewertung ---------- */

  function renderStars(it) {
    const t = tileById.get(it.i);
    const el = t?.querySelector('.tile-stars');
    if (el) {
      el.textContent = it.r ? '★'.repeat(it.r) : '';
      el.hidden = !it.r;
    }
    const n = document.querySelector('[data-n="bewertet"]');
    if (n) n.textContent = items.filter((x) => x.r).length;
  }
  items.forEach(renderStars);

  async function rate(it, n) {
    if (!canRate) return;
    const before = it.r;
    it.r = it.r === n ? 0 : n; // gleiche Zahl noch einmal = Bewertung entfernen
    renderStars(it);
    renderLbState();
    try {
      const res = await fetch(`/g/${gid}/bewertung/${it.i}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `sterne=${it.r}`,
      });
      if (!res.ok) throw new Error();
    } catch {
      it.r = before;
      renderStars(it);
      renderLbState();
    }
    if (filter === 'bewertet') applyFilter();
  }

  /* ---------- Filter ---------- */

  let filter = 'alle';
  const emptyNote = document.querySelector('[data-empty]');
  function applyFilter() {
    let shown = 0;
    for (const t of tileEls) {
      const it = byId.get(t.dataset.id);
      const ok = filter === 'alle' || (filter === 'bewertet' && it.r > 0) || (filter === 'auswahl' && selected.has(it.i));
      t.hidden = !ok;
      if (ok) shown++;
    }
    if (emptyNote) emptyNote.hidden = shown > 0;
  }
  document.querySelectorAll('[data-filter]').forEach((b) =>
    b.addEventListener('click', () => {
      filter = b.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach((x) => {
        x.classList.toggle('is-on', x === b);
        x.setAttribute('aria-pressed', x === b);
      });
      applyFilter();
    })
  );

  /* ---------- Bildansicht ---------- */

  const dlg = document.querySelector('.lb');
  const stage = dlg.querySelector('.lb-stage');
  const view = dlg.querySelector('.lb-img');
  const count = dlg.querySelector('.lb-count');
  const name = dlg.querySelector('.lb-name');
  const dl = dlg.querySelector('.lb-dl');
  const selBtn = dlg.querySelector('.lb-sel');
  const zoomBtn = dlg.querySelector('.lb-zoom');
  const starBtns = [...dlg.querySelectorAll('[data-star]')];
  let order = items.map((_, i) => i); // Reihenfolge der gerade sichtbaren Bilder
  let pos = 0;
  const cur = () => items[order[pos]];

  function renderLbState() {
    const it = cur();
    if (!it) return;
    starBtns.forEach((b) => {
      const on = Number(b.dataset.star) <= it.r;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', Number(b.dataset.star) === it.r);
    });
    if (selBtn) {
      const on = selected.has(it.i);
      selBtn.classList.toggle('is-on', on);
      selBtn.setAttribute('aria-pressed', on);
      selBtn.setAttribute('aria-label', on ? 'Bild abwählen' : 'Bild auswählen');
    }
  }

  function fit() {
    const it = cur();
    const cs = getComputedStyle(stage);
    const maxW = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const maxH = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const s = Math.min(maxW / it.w, maxH / it.h, 1.6);
    view.style.width = `${Math.round(it.w * s)}px`;
    view.style.height = `${Math.round(it.h * s)}px`;
  }

  const preload = (p) => {
    const it = items[order[(p + order.length) % order.length]];
    if (it) new Image().src = it.p;
  };

  function show(p) {
    pos = (p + order.length) % order.length;
    const it = cur();
    resetZoom(false);
    view.style.background = it.c;
    view.src = it.t; // Vorschaubild ist schon im Cache, große Ansicht folgt
    const big = new Image();
    big.src = it.p;
    big.decode().then(() => { if (cur() === it && !it.big) view.src = it.p; }).catch(() => {});
    count.textContent = `${pos + 1} / ${order.length}`;
    name.textContent = it.n;
    if (dl) {
      dl.href = it.d;
      dl.setAttribute('aria-label', `${it.n} herunterladen`);
    }
    fit();
    renderLbState();
    preload(pos + 1);
    preload(pos - 1);
    history.replaceState(null, '', `#bild-${order[pos] + 1}`);
  }

  function open(index, fromImg) {
    order = tileEls.map((t, i) => (t.hidden ? -1 : i)).filter((i) => i >= 0);
    if (!order.includes(index)) order = items.map((_, i) => i);
    dlg.showModal();
    dlg.focus();
    document.documentElement.style.overflow = 'hidden';
    show(order.indexOf(index));
    if (!fromImg || reduced) return;
    // Das Bild wächst aus seiner Position im Raster in die große Ansicht
    const a = fromImg.getBoundingClientRect();
    const b = view.getBoundingClientRect();
    if (!b.width) return;
    view.animate(
      [
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` },
        { transform: 'none' },
      ],
      { duration: 520, easing: 'cubic-bezier(.16, 1, .3, 1)' }
    );
  }

  function close() {
    if (dlg.open) dlg.close();
  }
  dlg.addEventListener('close', () => {
    resetZoom(false);
    document.documentElement.style.overflow = '';
    history.replaceState(null, '', location.pathname + location.search);
    const t = tileEls[order[pos]];
    t?.querySelector('.tile-open')?.focus({ preventScroll: true });
    t?.scrollIntoView({ block: 'nearest' });
  });

  tileEls.forEach((t, i) =>
    t.querySelector('.tile-open').addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      // Sobald etwas ausgewählt ist, wählt ein Klick aus statt zu öffnen
      if (selected.size > 0 && canDl) return toggleSelect(t.dataset.id);
      open(i, t.querySelector('img'));
    })
  );

  dlg.querySelector('.lb-prev').addEventListener('click', () => show(pos - 1));
  dlg.querySelector('.lb-next').addEventListener('click', () => show(pos + 1));
  dlg.querySelector('.lb-close').addEventListener('click', close);
  selBtn?.addEventListener('click', () => toggleSelect(cur().i));
  starBtns.forEach((b) => b.addEventListener('click', () => rate(cur(), Number(b.dataset.star))));
  stage.addEventListener('click', (e) => { if (e.target === stage && !moved) close(); });
  dlg.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight') show(pos + 1);
    else if (e.key === 'ArrowLeft') show(pos - 1);
    else if (e.key === '+' || e.key === '=') zoomCenter(z.s * 1.6, true);
    else if (e.key === '-') zoomCenter(z.s / 1.6, true);
    else if (canRate && /^[0-5]$/.test(e.key)) rate(cur(), Number(e.key) || cur().r);
    else if (canDl && (e.key === 'x' || e.key === 'X')) toggleSelect(cur().i);
  });
  addEventListener('resize', () => { if (dlg.open) { resetZoom(false); fit(); } });

  /* ---------- Zoom ---------- */

  const z = { s: 1, x: 0, y: 0 };
  const maxScale = () => {
    const it = cur();
    const base = view.offsetWidth || 1;
    return Math.max(3, Math.min(8, (it.w / base) * 1.5));
  };

  function base() {
    const r = view.getBoundingClientRect();
    return { left: r.left - z.x, top: r.top - z.y, w: r.width / z.s, h: r.height / z.s };
  }

  function clamp(b) {
    const sr = stage.getBoundingClientRect();
    const W = b.w * z.s, H = b.h * z.s;
    if (W <= sr.width) z.x = sr.left + sr.width / 2 - (b.left + W / 2);
    else z.x = Math.min(sr.left - b.left, Math.max(sr.right - W - b.left, z.x));
    if (H <= sr.height) z.y = sr.top + sr.height / 2 - (b.top + H / 2);
    else z.y = Math.min(sr.top - b.top, Math.max(sr.bottom - H - b.top, z.y));
  }

  function apply(animate) {
    view.style.transition = animate && !reduced ? 'transform .35s cubic-bezier(.16, 1, .3, 1)' : 'none';
    view.style.transform = z.s === 1 ? '' : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
    const zoomed = z.s > 1.01;
    dlg.classList.toggle('is-zoomed', zoomed);
    zoomBtn.setAttribute('aria-pressed', zoomed);
    zoomBtn.setAttribute('aria-label', zoomed ? 'Verkleinern' : 'Vergrößern');
    if (zoomed) loadOriginal();
  }

  function zoomAt(cx, cy, s, animate) {
    const b = base();
    const ns = Math.max(1, Math.min(maxScale(), s));
    if (ns === 1) return resetZoom(animate);
    const px = cx - b.left, py = cy - b.top;
    z.x = px - (px - z.x) * (ns / z.s);
    z.y = py - (py - z.y) * (ns / z.s);
    z.s = ns;
    clamp(b);
    apply(animate);
  }
  function zoomCenter(s, animate) {
    const r = view.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, s, animate);
  }
  function resetZoom(animate) {
    z.s = 1; z.x = 0; z.y = 0;
    apply(animate);
  }
  const fullSize = () => Math.max(2.5, Math.min(maxScale(), cur().w / (view.offsetWidth || 1)));

  // Beim Hineinzoomen das Original nachladen, damit Details scharf bleiben
  function loadOriginal() {
    const it = cur();
    if (!it.o || it.big) return;
    it.big = 'laedt';
    const img = new Image();
    img.src = it.o;
    img.decode().then(() => {
      it.big = true;
      if (cur() === it) view.src = it.o;
    }).catch(() => { it.big = false; });
  }

  zoomBtn.addEventListener('click', () => (z.s > 1.01 ? resetZoom(true) : zoomCenter(fullSize(), true)));

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0025));
    zoomAt(e.clientX, e.clientY, z.s * factor, false);
  }, { passive: false });

  // Zeiger: ein Finger/Maus verschiebt (gezoomt) oder wischt (nicht gezoomt), zwei Finger zoomen
  const pts = new Map();
  let start = null, pinch = null, moved = false, lastTap = 0;

  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pts.size === 1) start = { x: e.clientX, y: e.clientY, zx: z.x, zy: z.y, t: Date.now() };
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: z.s };
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.s * (d / pinch.d), false);
      moved = true;
      return;
    }
    if (pts.size === 1 && start) {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (z.s > 1.01) {
        const b = base();
        z.x = start.zx + dx;
        z.y = start.zy + dy;
        clamp(b);
        apply(false);
      }
    }
  });

  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size > 0 || !start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    const quick = Date.now() - start.t < 400;
    if (!moved && quick && e.target !== stage) {
      // Doppeltippen oder Doppelklick auf das Bild: hinein- oder herauszoomen
      if (Date.now() - lastTap < 320) {
        lastTap = 0;
        if (z.s > 1.01) resetZoom(true);
        else zoomAt(e.clientX, e.clientY, fullSize(), true);
      } else lastTap = Date.now();
    } else if (z.s <= 1.01 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      show(pos + (dx < 0 ? 1 : -1));
    }
    start = null;
    setTimeout(() => (moved = false), 0);
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);

  renderSelection();
  applyFilter();

  // Direktlink auf ein Bild: …/g/abc#bild-12
  const m = location.hash.match(/^#bild-(\d+)$/);
  if (m && items[m[1] - 1]) open(Number(m[1]) - 1);
})();
