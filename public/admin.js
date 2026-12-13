(() => {
  // Link kopieren
  for (const btn of document.querySelectorAll('[data-copy]')) {
    btn.addEventListener('click', async () => {
      const input = document.querySelector(btn.dataset.copy);
      try {
        await navigator.clipboard.writeText(input.value);
      } catch {
        input.select();
        document.execCommand('copy');
      }
      const old = btn.textContent;
      btn.textContent = 'Kopiert';
      setTimeout(() => (btn.textContent = old), 1800);
    });
  }

  // Rückfrage vor dem Löschen
  for (const form of document.querySelectorAll('[data-confirm]')) {
    form.addEventListener('submit', (e) => {
      if (!confirm(form.dataset.confirm)) e.preventDefault();
    });
  }

  // Bewertungen: nach Sternen filtern, Dateinamen kopieren, Links anpassen
  const rateTools = document.querySelector('[data-rate-tools]');
  if (rateTools) {
    const names = JSON.parse(rateTools.querySelector('[data-rate-names]').textContent);
    const select = rateTools.querySelector('[data-rate-filter]');
    const minStars = () => Number(select.value) || 0;
    select.addEventListener('change', () => {
      const n = minStars();
      document.querySelectorAll('.a-tile').forEach((t) => (t.hidden = n > 0 && Number(t.dataset.stars) < n));
      rateTools.querySelectorAll('[data-rate-link]').forEach((a) => (a.href = `${a.dataset.rateLink}?sterne=${Math.max(1, n)}`));
    });
    rateTools.querySelector('[data-copy-names]').addEventListener('click', async (e) => {
      const n = Math.max(1, minStars());
      const list = names.filter(([, s]) => s >= n).map(([name]) => name.replace(/\.[^.]+$/, '')).join(', ');
      try {
        await navigator.clipboard.writeText(list);
      } catch {
        prompt('Dateinamen:', list);
      }
      const btn = e.currentTarget;
      const old = btn.textContent;
      btn.textContent = 'Kopiert';
      setTimeout(() => (btn.textContent = old), 1800);
    });
  }

  const grid = document.querySelector('[data-grid]');
  if (!grid) return;
  const gid = grid.dataset.gallery;
  const tpl = document.querySelector('[data-tile-tpl]').innerHTML;
  const drop = document.querySelector('[data-drop]');
  const input = document.querySelector('[data-file]');
  const status = document.querySelector('[data-status]');
  const bar = document.querySelector('[data-bar]');
  const text = document.querySelector('[data-status-text]');
  const errors = document.querySelector('[data-errors]');
  const countEl = document.querySelector('[data-count]');
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function updateCount() {
    const n = grid.children.length;
    countEl.textContent = `${n} ${n === 1 ? 'Bild' : 'Bilder'}`;
  }

  function addTile(img) {
    const html = tpl.replaceAll('__ID__', img.id).replaceAll('__NAME__', esc(img.name)).replace('#e4e2dd', img.color);
    grid.insertAdjacentHTML('beforeend', html);
    if (!grid.dataset.cover) {
      grid.dataset.cover = img.id;
      grid.lastElementChild.classList.add('is-cover');
    }
    updateCount();
  }

  /* ---------- Upload ---------- */

  let queue = [];
  let total = 0, done = 0, failed = 0, bytesTotal = 0;
  const loaded = new Map();
  let running = 0;

  function render() {
    const sent = [...loaded.values()].reduce((a, b) => a + b, 0);
    bar.style.width = `${bytesTotal ? Math.min(100, (sent / bytesTotal) * 100) : 0}%`;
    const left = total - done - failed;
    text.textContent = left > 0
      ? `${done} von ${total} hochgeladen, ${left} ${left === 1 ? 'läuft' : 'laufen'} noch`
      : `Fertig: ${done} von ${total} hochgeladen${failed ? `, ${failed} nicht` : ''}.`;
  }

  async function hash(file) {
    if (!crypto.subtle) return '';
    const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function send(file, attempt = 1) {
    const sum = await hash(file).catch(() => '');
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      const fd = new FormData();
      fd.append('file', file, file.name);
      xhr.open('POST', `/admin/g/${gid}/upload`);
      if (sum) xhr.setRequestHeader('X-SHA256', sum);
      xhr.upload.onprogress = (e) => { loaded.set(file, e.loaded); render(); };
      xhr.onload = () => {
        let res = {};
        try { res = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status === 409 && res.retry && attempt < 5) {
          loaded.set(file, 0);
          return resolve(send(file, attempt + 1));
        }
        if (xhr.status === 200) {
          done++;
          addTile(res);
        } else {
          failed++;
          errors.insertAdjacentHTML('beforeend', `<li>${esc(res.error || `${file.name}: Upload fehlgeschlagen.`)}</li>`);
        }
        loaded.set(file, file.size);
        render();
        resolve();
      };
      xhr.onerror = () => {
        failed++;
        errors.insertAdjacentHTML('beforeend', `<li>${esc(file.name)}: Verbindung abgebrochen.</li>`);
        loaded.set(file, file.size);
        render();
        resolve();
      };
      xhr.send(fd);
    });
  }

  async function pump() {
    while (queue.length && running < 3) {
      const f = queue.shift();
      running++;
      send(f).then(() => { running--; pump(); });
    }
  }

  function addFiles(files) {
    const list = [...files].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|tiff?|avif|gif)$/i.test(f.name));
    if (!list.length) return;
    if (total === done + failed) {
      total = done = failed = bytesTotal = 0;
      loaded.clear();
      errors.innerHTML = '';
    }
    total += list.length;
    for (const f of list) { bytesTotal += f.size; loaded.set(f, 0); }
    queue.push(...list);
    status.hidden = false;
    render();
    pump();
  }

  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('is-over');
    addFiles(e.dataTransfer.files);
  });
  addEventListener('beforeunload', (e) => { if (total > done + failed) e.preventDefault(); });

  /* ---------- Titelbild, Löschen ---------- */

  grid.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const tile = btn.closest('.a-tile');
    const id = tile.dataset.id;
    if (btn.dataset.act === 'bild-loeschen') {
      if (!confirm('Dieses Bild aus der Galerie löschen?')) return;
      tile.classList.add('is-removing');
    }
    const res = await fetch(`/admin/g/${gid}/${btn.dataset.act}/${id}`, { method: 'POST' });
    if (!res.ok) {
      tile.classList.remove('is-removing');
      alert('Das hat nicht geklappt. Bitte die Seite neu laden und noch einmal versuchen.');
      return;
    }
    const json = await res.json();
    if (btn.dataset.act === 'titelbild') {
      grid.querySelectorAll('.is-cover').forEach((t) => t.classList.remove('is-cover'));
      tile.classList.add('is-cover');
      grid.dataset.cover = id;
    } else {
      tile.remove();
      grid.dataset.cover = json.cover || '';
      grid.querySelectorAll('.is-cover').forEach((t) => t.classList.remove('is-cover'));
      if (json.cover) grid.querySelector(`[data-id="${json.cover}"]`)?.classList.add('is-cover');
      updateCount();
    }
  });
})();
