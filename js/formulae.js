/* IAL Prep — the formula sheet beside the questions (questions.html).

   The sheet Pearson gives in each unit's exam (data/formulae.json, written by
   tools/build-formula-sheets.py): Physics' "List of data, formulae and relationships", Chemistry's
   Data Booklet (or the Periodic Table alone, for the units whose papers print only that), Maths'
   Mathematical Formulae and Statistical Tables. Biology exams give none, so it has none.

   The Formula sheet button on the bank's bottom bar (or L) opens it as a panel on the right, the
   way the sheet sits beside the paper in the exam: docked beside the questions on a wide screen
   (body.fx-docked, which moves the questions over), over them on a tablet or phone and in
   Whiteboard mode (where its button is on the whiteboard's bar, js/board.js). It shows the
   sheet for the unit of the question being worked on, or of the Unit tab lit (js/topicbank.js calls
   follow()), and a row of the subject's units to look at another. Maths shows the unit's own pages
   first, then the other units' pages the booklet says it may also use. */
(function () {
  'use strict';

  const KEY_OPEN = 'ialqb_fx_open';     // sessionStorage: '1' while the panel is open
  const KEY_ZOOM = 'ialqb_fx_zoom';     // localStorage: the page size, 1 to 2
  const ZOOMS = [1, 1.25, 1.5, 2];
  const docked = window.matchMedia('(min-width: 1200px)');

  let data = null;
  let subject = '';
  let sheets = null;          // { unit key: entry } for this subject
  let unit = '';              // the unit shown
  let wanted = [];            // the units follow() asked for, best first
  let lastFollow = '';
  let panel = null;
  let open = false;
  let changed = () => {};

  const $ = (sel, root) => (root || document).querySelector(sel);
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const store = (kind, key, value) => {
    try { if (value == null) window[kind].removeItem(key); else window[kind].setItem(key, value); } catch (e) { /* storage blocked */ }
  };
  const read = (kind, key) => { try { return window[kind].getItem(key); } catch (e) { return null; } };
  const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  // "Unit 1" for the sciences, "P1" for Maths.
  const unitName = (k) => (subject === 'maths' ? k : 'Unit ' + k);

  let zoom = (() => { const z = parseFloat(read('localStorage', KEY_ZOOM)); return ZOOMS.indexOf(z) >= 0 ? z : 1; })();

  /* ---------- The buttons: on the bottom bar, and on the whiteboard's bar (js/board.js) ---------- */
  function paintBtn() {
    document.querySelectorAll('#fx-btn, .wb-fx').forEach((b) => {
      b.hidden = !sheets;
      if (!sheets) return;
      const s = sheets[unit] || sheets[Object.keys(sheets)[0]];
      b.querySelector('.tb-fx-t, .wb-fx-t').textContent = s.label;
      b.setAttribute('aria-expanded', String(open));
      b.setAttribute('aria-pressed', String(open));
      b.title = 'The ' + s.label.toLowerCase() + ' you get in the ' + s.code + ' exam, beside the questions (L)';
      // The whiteboard's button shows only its icon on a narrow screen, so it keeps its name here.
      if (b.classList.contains('wb-fx')) b.setAttribute('aria-label', s.label);
    });
  }

  /* ---------- The panel ---------- */
  function build() {
    panel = el('aside', 'fx');
    panel.id = 'formula';
    panel.setAttribute('aria-labelledby', 'fx-title');
    panel.hidden = true;
    panel.innerHTML =
      '<div class="fx-head">' +
        '<h2 id="fx-title" class="ctl-label">Formula sheet</h2>' +
        '<div class="fx-zoom" role="group" aria-label="Page size">' +
          '<button type="button" class="fx-z" data-z="-1" aria-label="Smaller pages"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h10"/></svg></button>' +
          '<span class="fx-z-v" aria-live="polite"></span>' +
          '<button type="button" class="fx-z" data-z="1" aria-label="Larger pages"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h10M10 5v10"/></svg></button>' +
        '</div>' +
        '<button type="button" class="fx-close" aria-label="Close the formula sheet"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>' +
      '</div>' +
      '<div class="fx-units" role="group" aria-label="Unit"></div>' +
      '<div class="fx-what"></div>' +
      '<div class="fx-pages" tabindex="0" aria-label="Pages of the sheet"></div>';
    document.body.appendChild(panel);
    panel.querySelector('.fx-close').addEventListener('click', () => toggle(false));
    panel.querySelectorAll('.fx-z').forEach((b) => b.addEventListener('click', () => {
      const i = Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + parseInt(b.dataset.z, 10)));
      zoom = ZOOMS[i];
      store('localStorage', KEY_ZOOM, zoom === 1 ? null : String(zoom));
      paintZoom();
    }));
    panel.querySelector('.fx-units').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-u]');
      if (!b || b.dataset.u === unit) return;
      show(b.dataset.u);   // kept until the unit being worked on changes
    });
  }

  function paintZoom() {
    if (!panel) return;
    panel.style.setProperty('--fx-zoom', String(zoom));
    panel.classList.toggle('is-zoomed', zoom > 1);
    panel.querySelector('.fx-z-v').textContent = Math.round(zoom * 100) + '%';
    panel.querySelector('.fx-z[data-z="-1"]').disabled = zoom === ZOOMS[0];
    panel.querySelector('.fx-z[data-z="1"]').disabled = zoom === ZOOMS[ZOOMS.length - 1];
  }

  function pageImg(p, s, i, n, widest) {
    const im = el('img', 'fx-page');
    im.src = p.img;
    im.width = p.size[0];
    im.height = p.size[1];
    im.loading = i < 2 ? 'eager' : 'lazy';
    im.decoding = 'async';
    im.alt = s.code + ' ' + s.title + ', page ' + (i + 1) + ' of ' + n;
    // Every page of a sheet at the same print size, the widest filling the panel: a page cut
    // narrower (less printed on it) is drawn narrower.
    im.style.setProperty('--fx-pw', (p.size[0] / widest).toFixed(4));
    return im;
  }

  function show(k) {
    if (!sheets || !sheets[k]) return;
    const same = k === unit && panel && panel.dataset.unit === k;
    unit = k;
    paintBtn();
    if (!panel || same) return;
    const s = sheets[k];
    panel.dataset.unit = k;
    $('#fx-title', panel).textContent = s.label;
    // The subject's units, the one shown lit.
    const row = $('.fx-units', panel);
    row.textContent = '';
    Object.keys(sheets).forEach((u) => {
      const b = el('button', 'fx-unit', unitName(u));
      b.type = 'button';
      b.dataset.u = u;
      b.setAttribute('aria-pressed', String(u === k));
      b.title = sheets[u].code + ': ' + sheets[u].label;
      row.appendChild(b);
    });
    row.hidden = Object.keys(sheets).length < 2;
    // What it is, and the PDF.
    const what = $('.fx-what', panel);
    what.textContent = '';
    const t = el('p', 'fx-t');
    t.append(el('span', 'fx-code', s.code), ' ', el('b', null, s.title));
    what.appendChild(t);
    what.appendChild(el('p', 'fx-about', s.about));
    const links = el('p', 'fx-links');
    const pdf = el('a', 'ctl-btn fx-pdf');
    pdf.href = s.pdf;
    pdf.target = '_blank';
    pdf.rel = 'noopener';
    pdf.append(el('span', null, 'PDF to save or print'), el('small', null, kb(s.bytes)));
    links.appendChild(pdf);
    if (s.whole) {
      const w = el('a', 'fx-whole', 'Whole booklet');
      w.href = s.whole;
      w.target = '_blank';
      w.rel = 'noopener';
      w.title = 'Every unit’s pages, ' + kb(s.wholeBytes);
      links.appendChild(w);
    }
    what.appendChild(links);
    // The pages.
    const host = $('.fx-pages', panel);
    host.textContent = '';
    const own = s.pages || [];
    const also = s.also || [];
    const n = own.length + also.length;
    const widest = Math.max.apply(null, own.concat(also).map((p) => p.size[0]));
    own.forEach((p, i) => host.appendChild(pageImg(p, s, i, n, widest)));
    if (also.length) {
      host.appendChild(el('h3', 'fx-also', 'Also used in ' + k + ': the ' + s.alsoUnits + ' formulae'));
      also.forEach((p, i) => host.appendChild(pageImg(p, s, own.length + i, n, widest)));
    }
    host.scrollTop = 0;
    host.scrollLeft = 0;
  }

  // Docked on a wide screen, except in the bank's Whiteboard mode (body.tb-focus): there it floats over
  // the page. The whiteboard's writing is kept against each card's width (js/board.js), so docking,
  // which narrows the cards, moved the writing off what it was written over (and shrank the questions).
  function layout() {
    document.body.classList.toggle('fx-open', open);
    document.body.classList.toggle('fx-docked', open && docked.matches && !document.body.classList.contains('tb-focus'));
    changed(open);
  }

  function toggle(force) {
    if (!sheets) return false;
    const want = typeof force === 'boolean' ? force : !open;
    if (want === open) return open;
    if (want && !panel) { build(); paintZoom(); }
    open = want;
    store('sessionStorage', KEY_OPEN, open ? '1' : null);
    if (open) {
      if (!sheets[unit]) unit = pick();
      panel.dataset.unit = '';
      show(unit);
      panel.hidden = false;
      requestAnimationFrame(() => panel.classList.add('is-in'));
    } else if (panel) {
      panel.classList.remove('is-in');
      panel.hidden = true;
    }
    paintBtn();
    layout();
    return open;
  }

  // The unit to show: the first follow() asked for that has a sheet, else the first unit.
  function pick() {
    const hit = wanted.find((k) => sheets[k]);
    return hit || Object.keys(sheets)[0];
  }

  // keys: the units of what is being worked on, best first (the question's paper, its Unit in the
  // tree, the Unit tab lit). The panel changes when that unit changes, not on every new question.
  function follow(keys) {
    wanted = (keys || []).filter(Boolean).map(String);
    if (!sheets) return;
    const k = pick();
    if (k === lastFollow) return;
    lastFollow = k;
    show(k);
  }

  function setup(s, opts) {
    subject = s;
    changed = (opts && opts.onChange) || changed;
    const go = (d) => {
      data = d;
      const subj = d && d[subject];
      sheets = subj && subj.units && Object.keys(subj.units).length ? subj.units : null;
      if (sheets) unit = pick();
      paintBtn();
      if (sheets && read('sessionStorage', KEY_OPEN) === '1') toggle(true);
      return !!sheets;
    };
    if (data) return Promise.resolve(go(data));
    return fetch('data/formulae.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then(go);
  }

  docked.addEventListener('change', layout);

  window.IALQB_FORMULA = { setup: setup, follow: follow, toggle: toggle, isOpen: () => open, paint: paintBtn, layout: layout };
})();
