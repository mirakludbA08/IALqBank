/* IAL Prep — the Settings page (settings.html). Each choice is saved in localStorage the moment it
   is made, under the keys the rest of the site reads (missing = the default):
     ialqb_theme          'dark' (default) | 'light' | 'system' (follows the device)  js/theme.js
     ialqb_textsize       'normal' (default) | 'large' (reading text bigger).          js/theme.js sets
                          html[data-textsize="large"]; each stylesheet enlarges its own text under it
     ialqb_style          'og' puts the old design on every page ("CRAZY mode", a skin: css/og/)  js/theme.js
     ialqb_zizi           '1' turns on 💋 mode, called zizi in the code (css/zizi.css, js/zizi.js); off unless chosen. js/theme.js
                          switches it live on this page and in other tabs
     ialqb_ms_side        '0' turns off the mark scheme beside the question            js/topicbank.js
     ialqb_tb_source      'past' leaves out the AI practice questions ('' or 'ai' keeps them)
     ialqb_tb_noregional  '1' leaves out Pearson's regional papers                     js/topicbank.js
     ialqb_ink            '0' turns off the answer space under each question           js/ink.js
     ialqb_ink_finger     '1' lets a finger write; removed = a stylus or mouse writes and a finger
                          scrolls                                                      js/ink.js, js/board.js
     ialqb_ink_color      the colour a pen starts with: 'ink' (default) | 'blue' | 'red'
     ialqb_ink_left       '1' puts the pen tools on the left                           js/ink.js, js/board.js
     ialqb_keys           '0' turns off single-key shortcuts                           js/topicbank.js
     ialqb_backup_at      when "Save a copy" last made a file (ISO date); this page only
   After every change the page sends
     window.dispatchEvent(new CustomEvent('ialqb:settings', { detail: { key, value } }))
   with the localStorage key and its new value (null when the key was removed). Other tabs get the
   browser's own 'storage' event.

   On a mouse or trackpad, the panel beside the options describes the one under the pointer or in
   focus, as the game's options screen does. On a touch screen a short line under each option says
   the same (css/settings.css).

   Your progress: "Save a copy" downloads one JSON file, "Load a copy" reads one back. The format:
     { app: 'ialprep', version: 1, saved: ISO date,
       local: { every localStorage key starting "ialqb_": its string value },
       idb: { 'ialqb-ink': { pads: [[key, value], ...] }, 'ialqb_mocks': { pdfs: [] } },
       idbVersion: { database: its version number },
       skipped: { database: { store: [keys of records left out] } } }
   Every object store of the two databases is read whole. Records holding a Blob (the mock paper
   PDFs) are left out, their keys listed under "skipped"; a Date is written { $ialqb: 'date', v },
   binary data { $ialqb: 'bytes', t, v: base64 }. Loading replaces: every "ialqb_" key here is
   removed and the copy's are written; each store of the two databases is emptied (except records
   the copy skipped, if this browser still has them) and filled from the copy. */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const root = document.documentElement;
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => {
    try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; }
  };
  const CTL = () => window.CTL || { typeIn: (n, t) => { n.textContent = t; }, toast() {} };
  const emit = (key, value) => {
    try { window.dispatchEvent(new CustomEvent('ialqb:settings', { detail: { key: key, value: value === undefined ? null : value } })); } catch (e) { /* very old browser */ }
  };
  // Saves a setting and tells the rest of the page.
  const store = (key, value) => { set(key, value); emit(key, get(key)); };

  // A small sketch of a question card: the paper and its mark scheme, side by side or one under
  // the other, as the setting would show them.
  function sketch(side) {
    const lines = (x, y, w, n) => Array.from({ length: n }, (_, i) => '<path d="M' + x + ',' + (y + i * 9) + 'h' + (w - (i % 3 === 2 ? w * 0.35 : 0)) + '"/>').join('');
    if (side) {
      return '<svg viewBox="0 0 320 184" class="st-sketch">' +
        '<rect class="st-sk-card" x="1" y="1" width="318" height="182"/>' +
        '<rect class="st-sk-paper" x="14" y="16" width="160" height="138"/>' + '<g class="st-sk-ink">' + lines(26, 32, 132, 10) + '</g>' +
        '<rect class="st-sk-ms" x="186" y="16" width="120" height="138"/>' + '<g class="st-sk-accent">' + lines(196, 32, 100, 9) + '</g>' +
        '<text x="94" y="172" class="st-sk-label">Question</text><text x="246" y="172" class="st-sk-label">Mark scheme</text>' +
        '</svg>';
    }
    return '<svg viewBox="0 0 320 184" class="st-sketch">' +
      '<rect class="st-sk-card" x="1" y="1" width="318" height="182"/>' +
      '<rect class="st-sk-paper" x="14" y="12" width="292" height="84"/>' + '<g class="st-sk-ink">' + lines(28, 26, 264, 7) + '</g>' +
      '<rect class="st-sk-ms" x="14" y="104" width="292" height="66"/>' + '<g class="st-sk-accent">' + lines(28, 118, 264, 4) + '</g>' +
      '</svg>';
  }

  const INFO = {
    theme: {
      title: 'Mode',
      text: () => 'Dark is the site’s own look. Light mode has a grey background, paper-coloured panels and black type, for bright rooms. Match my device follows the light or dark setting of your phone or computer, and changes when it does. The button in the top bar switches between dark and light too.'
    },
    textsize: {
      title: 'Text size',
      text: () => 'Large makes the reading text bigger across the site: the notes, the question bank’s lists and notes, and these settings. The question and mark scheme pictures stay the size they are.'
    },
    zizi: {
      title: '💋 mode',
      text: () => ($('#s-zizi').checked ? 'On. ' : 'Off. ') + 'An extra look for the whole site: a soft charcoal page (white in light mode), words picked out in blue, mint and yellow marker that sweeps in, section names as scribbled tags, round mint buttons, handwritten headings in the menus and chalk doodles round the home page’s title. Everything works as before, in dark and light mode. Untick it to go back to the usual look.'
    },
    og: {
      title: 'CRAZY mode',
      text: () => ($('#s-og').checked ? 'On. ' : 'Off. ') + 'The site in the look it had before this design: the navy bar, white cards and round buttons. It is the same site underneath, so every page and everything added since comes too, in the old look. Untick it on this Settings page to come back.'
    },
    side: {
      title: 'Mark scheme beside the question',
      text: () => ($('#s-side').checked
        ? 'On. Opening a question’s mark scheme (its button, or the M key) puts it beside the question, so you can read both together; it stays in view while a long question scrolls by, and the filters move behind their button while it is open. On a phone or a narrow window it opens under the question instead.'
        : 'Off. Opening a question’s mark scheme (its button, or the M key) shows it under the question.'),
      figure: () => sketch($('#s-side').checked)
    },
    ai: {
      title: 'Include AI practice questions',
      text: () => 'Shows the practice questions written for the site, and the ones predicted for the next exams, with the past-paper questions. The question bank has the same tick box in its filters.'
    },
    regional: {
      title: 'Leave out regional papers',
      text: () => 'Pearson’s regional versions of a paper (paper A), set since 2025 alongside the main one. Biology’s repeat the main papers question for question, so the bank already leaves those out.'
    },
    ink: {
      title: 'Answer space under each question',
      text: () => ($('#s-ink').checked ? 'On. ' : 'Off. ') + 'A ruled space under each question to write your answer on: a pen and an eraser, three colours, three sizes, undo and redo. It is as long as the question’s marks need; the bar with the arrow under it adds lines. The Answer spaces button on the question bank’s bottom bar (or W) switches it too. What you write is kept in this browser.'
    },
    finger: {
      title: 'Write with a finger',
      text: () => ($('#s-finger').checked ? 'On. A finger writes in the answer spaces and on the whiteboard, as a stylus or a mouse does.' : 'Off. A stylus or a mouse writes in the answer spaces and on the whiteboard, and a finger scrolls and zooms the page as usual, so a hand resting on the screen leaves no marks.') + ' Turn it on if you write with a finger and have no stylus.'
    },
    color: {
      title: 'Default pen colour',
      text: () => 'The colour each pen starts with in the answer spaces and on the whiteboard. Ink is white in dark mode and black in light mode. The pen tools still change the colour at any time.'
    },
    left: {
      title: 'Pen tools on the left',
      text: () => 'Puts the pen tools on the left of the answer spaces and the whiteboard, so a left hand does not cover them while it writes.'
    },
    keys: {
      title: 'Single-key shortcuts',
      text: () => 'Single letters work the question bank: J and K for the next and previous question, D done, R review later, S select for download, M mark scheme, W answer spaces, F whiteboard mode, Q and E the subject before and after, [ and ] the Unit, / search, and ? the full list. Turn them off if they get in the way, for example with voice control. Shortcuts with Ctrl or Cmd still work.'
    },
    progress: {
      title: 'Your progress',
      text: () => 'Save a copy downloads one file, named ialprep-progress and the date, holding your done and review later lists, your writing, your mocks, where you left off and these settings. Load a copy reads such a file back: it shows what the file holds and asks before it replaces anything in this browser. Mock paper PDFs are left out to keep the file small; the mock paper maker makes them again.'
    }
  };

  let shown = '';
  function describe(key, force) {
    if (!INFO[key] || (key === shown && !force)) return;
    shown = key;
    document.querySelectorAll('.st-options [data-key]').forEach((r) => r.classList.toggle('is-hot', r.dataset.key === key));
    const i = INFO[key];
    CTL().typeIn($('#info-title'), i.title);
    $('#info-text').textContent = i.text();
    const fig = $('#info-figure');
    fig.innerHTML = i.figure ? i.figure() : '';
    fig.hidden = !i.figure;
  }

  const saved = (what, value) => CTL().toast('Setting saved', what + ': ' + value, 'Saved in this browser.', 'check');

  /* ---------- Mode ----------
     js/theme.js draws every page in the saved mode. "Match my device" is also followed here, so
     this page is right even where theme.js does not follow the device itself. */
  const lightMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : { matches: false };
  const themePref = () => {
    const T = window.IALQB_THEME;
    const v = T && typeof T.pref === 'function' ? T.pref() : get('ialqb_theme');
    return v === 'light' || v === 'system' ? v : 'dark';
  };
  function followDevice() {
    if (themePref() !== 'system') return;
    const want = lightMQ.matches ? 'light' : 'dark';
    if (root.dataset.theme !== want) root.dataset.theme = want;
  }
  function setTheme(mode) {
    const T = window.IALQB_THEME;
    if (T && typeof T.set === 'function') T.set(mode);
    if (get('ialqb_theme') !== mode) set('ialqb_theme', mode);
    if (mode !== 'system' && root.dataset.theme !== mode) root.dataset.theme = mode;
    followDevice();
    emit('ialqb_theme', get('ialqb_theme'));
  }
  if (lightMQ.addEventListener) lightMQ.addEventListener('change', followDevice);
  else if (lightMQ.addListener) lightMQ.addListener(followDevice);

  /* ---------- Text size ---------- */
  const sizePref = () => (get('ialqb_textsize') === 'large' ? 'large' : 'normal');
  function applySize(v) {
    if (v === 'large') root.dataset.textsize = 'large';
    else root.removeAttribute('data-textsize');
  }
  applySize(sizePref());

  /* ---------- Choice squares (role=radio): arrows move and choose, as a radio group does ---------- */
  function radios(seg, current, pick) {
    const bs = Array.from(seg.querySelectorAll('button'));
    const paint = (v) => bs.forEach((b) => {
      const on = b.dataset.v === v;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    const choose = (b) => {
      if (b.getAttribute('aria-checked') === 'true') return;
      paint(b.dataset.v);
      pick(b.dataset.v, b.textContent.trim());
    };
    seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && seg.contains(b)) choose(b); });
    seg.addEventListener('keydown', (e) => {
      const k = e.key;
      if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].indexOf(k) < 0) return;
      e.preventDefault();
      let i = bs.indexOf(document.activeElement);
      if (i < 0) i = Math.max(0, bs.findIndex((b) => b.getAttribute('aria-checked') === 'true'));
      const j = k === 'Home' ? 0 : k === 'End' ? bs.length - 1
        : (i + (k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length;
      bs[j].focus();
      choose(bs[j]);
    });
    const repaint = () => paint(current());
    repaint();
    return repaint;
  }

  /* ---------- Tick boxes ---------- */
  const TICKS = [
    { id: '#s-side', key: 'side', name: 'Mark scheme beside the question', ls: 'ialqb_ms_side', read: (v) => v !== '0', write: (on) => (on ? null : '0') },
    { id: '#s-ai', key: 'ai', name: 'Include AI practice questions', ls: 'ialqb_tb_source', read: (v) => v !== 'past', write: (on) => (on ? (get('ialqb_tb_source') === 'ai' ? 'ai' : '') : 'past') },
    { id: '#s-regional', key: 'regional', name: 'Leave out regional papers', ls: 'ialqb_tb_noregional', read: (v) => v === '1', write: (on) => (on ? '1' : '') },
    { id: '#s-ink', key: 'ink', name: 'Answer space under each question', ls: 'ialqb_ink', read: (v) => v !== '0', write: (on) => (on ? null : '0') },
    { id: '#s-finger', key: 'finger', name: 'Write with a finger', ls: 'ialqb_ink_finger', read: (v) => v === '1', write: (on) => (on ? '1' : null) },
    { id: '#s-left', key: 'left', name: 'Pen tools on the left', ls: 'ialqb_ink_left', read: (v) => v === '1', write: (on) => (on ? '1' : null) },
    { id: '#s-keys', key: 'keys', name: 'Single-key shortcuts', ls: 'ialqb_keys', read: (v) => v !== '0', write: (on) => (on ? null : '0') },
    // zizi mode: js/theme.js hears the change and switches the look on this page straight away.
    { id: '#s-zizi', key: 'zizi', name: '💋 mode', ls: 'ialqb_zizi', read: (v) => v === '1', write: (on) => (on ? '1' : null) }
  ];
  // Every key a setting on this page writes, for the events after a copy is loaded.
  const SETTING_KEYS = ['ialqb_theme', 'ialqb_textsize', 'ialqb_ink_color'].concat(TICKS.map((t) => t.ls));

  const repaints = [];
  function paintAll() { repaints.forEach((f) => f()); }

  function start() {
    // Mode
    const paintTheme = radios($('#s-theme'), themePref, (v, label) => { setTheme(v); saved('Mode', label); });
    repaints.push(paintTheme);
    followDevice();
    // The top bar's button changes the mode too.
    if (window.IALQB_THEME && window.IALQB_THEME.onChange) window.IALQB_THEME.onChange(() => paintTheme());

    // Text size
    repaints.push(radios($('#s-textsize'), sizePref, (v, label) => {
      store('ialqb_textsize', v === 'large' ? 'large' : 'normal');
      applySize(v);
      saved('Text size', label);
    }));

    // Default pen colour
    repaints.push(radios($('#s-color'), () => { const v = get('ialqb_ink_color'); return v === 'blue' || v === 'red' ? v : 'ink'; }, (v, label) => {
      store('ialqb_ink_color', v);
      saved('Default pen colour', label);
    }));

    // The old design: a skin over every page (js/theme.js puts it on before a page is drawn), so the
    // choice is saved and this page drawn again in it, or back in the new look.
    const og = $('#s-og');
    og.checked = get('ialqb_style') === 'og';
    og.addEventListener('change', () => {
      store('ialqb_style', og.checked ? 'og' : null);
      describe('og', true);
      setTimeout(() => { location.reload(); }, 250);
    });

    TICKS.forEach((t) => {
      const box = $(t.id);
      const paint = () => { box.checked = t.read(get(t.ls)); };
      paint();
      repaints.push(paint);
      box.addEventListener('change', () => {
        store(t.ls, t.write(box.checked));
        describe(t.key, true);
        saved(t.name, box.checked ? 'On' : 'Off');
      });
    });

    // The description panel follows the pointer and the focus.
    const opts = $('.st-options');
    const hot = (e) => { const r = e.target.closest('[data-key]'); if (r && opts.contains(r)) describe(r.dataset.key); };
    opts.addEventListener('mouseover', hot);
    opts.addEventListener('focusin', hot);
    describe('side', true);

    // A change made in another tab.
    window.addEventListener('storage', (e) => {
      if (e.key !== null && e.key.indexOf('ialqb_') !== 0) return;
      paintAll();
      paintSaved();
      applySize(sizePref());
      followDevice();
      if (e.key === 'ialqb_theme' && themePref() !== 'system') root.dataset.theme = themePref();
    });

    progress();
  }

  /* ---------- Your progress: a copy in a file ---------- */
  const PREFIX = 'ialqb_';
  const DBS = ['ialqb-ink', 'ialqb_mocks'];
  const MAX_FILE = 200 * 1048576;
  const BAD = 'That file is not a copy saved from IAL Prep. Choose the .json file that Save a copy made.';

  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const dateWords = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  // Values out of IndexedDB into JSON and back.
  const SKIP = {};
  const BYTES = { Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array };
  function toB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(s) {
    const bin = atob(s);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  function enc(v) {
    if (v === null || typeof v !== 'object') return typeof v === 'number' && !isFinite(v) ? null : v;
    if (typeof Blob !== 'undefined' && v instanceof Blob) return SKIP;
    if (v instanceof Date) return { $ialqb: 'date', v: isNaN(v) ? null : v.toISOString() };
    if (v instanceof ArrayBuffer) return { $ialqb: 'bytes', v: toB64(new Uint8Array(v)) };
    if (ArrayBuffer.isView(v)) return { $ialqb: 'bytes', t: v.constructor.name, v: toB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    if (Array.isArray(v)) {
      const a = new Array(v.length);
      for (let i = 0; i < v.length; i++) {
        const x = v[i];
        a[i] = x === null || typeof x !== 'object' ? (typeof x === 'number' && !isFinite(x) ? null : x) : enc(x);
        if (a[i] === SKIP) return SKIP;
      }
      return a;
    }
    const o = {};
    for (const k of Object.keys(v)) {
      const x = enc(v[k]);
      if (x === SKIP) return SKIP;
      if (x !== undefined) o[k] = x;
    }
    return o;
  }
  function dec(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(dec);
    if (v.$ialqb === 'date' && Object.keys(v).length === 2) return new Date(v.v);
    if (v.$ialqb === 'bytes' && typeof v.v === 'string') {
      const u8 = fromB64(v.v);
      const T = BYTES[v.t];
      if (v.t === 'DataView') return new DataView(u8.buffer);
      return T ? new T(u8.buffer) : u8.buffer;
    }
    const o = {};
    for (const k of Object.keys(v)) o[k] = dec(v[k]);
    return o;
  }

  // Opens a database only if it exists already: a database opened without a version is created
  // empty, and an empty 'ialqb-ink' at version 1 would stop js/ink.js making its store.
  function openExisting(name) {
    return new Promise((resolve) => {
      if (!window.indexedDB) { resolve(null); return; }
      let req;
      let fresh = false;
      try { req = indexedDB.open(name); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = (e) => {
        if (e.oldVersion !== 0) return;
        fresh = true;
        try { req.transaction.abort(); } catch (x) { /* already ending */ }
      };
      req.onsuccess = () => {
        if (!fresh) { resolve(req.result); return; }
        req.result.close();
        resolve(null);
      };
      req.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); resolve(null); };
    });
  }
  function openWithStores(name, version, stores) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(name, version);
      req.onupgradeneeded = () => {
        const d = req.result;
        stores.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); reject(req.error || new Error('open failed')); };
      req.onblocked = () => reject(new Error('blocked'));
    });
  }
  // Every record of every store: { data: { store: [[key, value], ...] }, skipped: { store: [keys] } }
  function readAll(d) {
    const names = Array.from(d.objectStoreNames);
    const data = {};
    const skipped = {};
    if (!names.length) return Promise.resolve({ data: data, skipped: skipped });
    return new Promise((resolve, reject) => {
      const t = d.transaction(names, 'readonly');
      names.forEach((n) => {
        data[n] = [];
        const req = t.objectStore(n).openCursor();
        req.onsuccess = () => {
          const c = req.result;
          if (!c) return;
          const k = enc(c.primaryKey);
          const v = enc(c.value);
          if (v === SKIP) (skipped[n] = skipped[n] || []).push(k);
          else data[n].push([k, v]);
          c.continue();
        };
      });
      t.oncomplete = () => resolve({ data: data, skipped: skipped });
      t.onerror = t.onabort = () => reject(t.error || new Error('read failed'));
    });
  }
  function countAll(d) {
    const names = Array.from(d.objectStoreNames);
    if (!names.length) return Promise.resolve(0);
    return new Promise((resolve) => {
      let n = 0;
      const t = d.transaction(names, 'readonly');
      names.forEach((s) => { const r = t.objectStore(s).count(); r.onsuccess = () => { n += r.result; }; });
      t.oncomplete = () => resolve(n);
      t.onerror = t.onabort = () => resolve(0);
    });
  }

  function localNow() {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(PREFIX) === 0) out[k] = localStorage.getItem(k);
      }
    } catch (e) { /* storage blocked */ }
    return out;
  }

  async function collect(at) {
    const copy = { app: 'ialprep', version: 1, saved: at.toISOString(), local: localNow(), idb: {}, idbVersion: {}, skipped: {} };
    for (const name of DBS) {
      const d = await openExisting(name);
      if (!d) continue;
      try {
        const r = await readAll(d);
        copy.idb[name] = r.data;
        copy.idbVersion[name] = d.version;
        if (Object.keys(r.skipped).length) copy.skipped[name] = r.skipped;
      } finally { d.close(); }
    }
    return copy;
  }

  // What a set of keys holds, in words.
  function tally(local, writing) {
    const parse = (s, empty) => { try { const v = JSON.parse(s); return v == null ? empty : v; } catch (e) { return empty; } };
    let done = 0;
    let mocks = 0;
    let plan = 0;   // exams in a study plan (js/plan.js)
    const later = new Set();
    Object.keys(local).forEach((k) => {
      let m;
      if (/^ialqb_tb_done_/.test(k)) { const a = parse(local[k], []); if (Array.isArray(a)) done += a.length; }
      else if ((m = /^ialqb_tb_later_(.+)$/.exec(k))) { const a = parse(local[k], []); if (Array.isArray(a)) a.forEach((id) => later.add(m[1] + '|' + id)); }
      else if ((m = /^ialqb_review_(.+)$/.exec(k))) { const o = parse(local[k], {}); if (isObj(o)) Object.keys(o).forEach((id) => later.add(m[1] + '|' + id)); }
      else if (/^ialqb_mocks_/.test(k)) { const a = parse(local[k], []); if (Array.isArray(a)) mocks += a.length; }
      else if (k === 'ialqb_plan') { const o = parse(local[k], null); if (isObj(o) && Array.isArray(o.exams)) plan = o.exams.length; }
    });
    const parts = [done + ' done', later.size + ' review later', writing ? plural(writing, 'page of writing', 'pages of writing') : 'no writing'];
    if (mocks) parts.push(plural(mocks, 'mock paper', 'mock papers'));
    if (plan) parts.push('a study plan for ' + plural(plan, 'exam', 'exams'));
    return parts.join(', ');
  }
  const copyWriting = (copy) => {
    const ink = copy.idb && copy.idb['ialqb-ink'];
    return isObj(ink) ? Object.keys(ink).reduce((n, s) => n + (Array.isArray(ink[s]) ? ink[s].length : 0), 0) : 0;
  };
  async function writingNow() {
    const d = await openExisting('ialqb-ink');
    if (!d) return 0;
    try { return await countAll(d); } finally { d.close(); }
  }

  // A key IndexedDB accepts, as written in a copy.
  function keyOk(k) {
    if (typeof k === 'string') return true;
    if (typeof k === 'number') return isFinite(k);
    if (Array.isArray(k)) return k.every(keyOk);
    return isObj(k) && (k.$ialqb === 'date' || k.$ialqb === 'bytes') && typeof k.v === 'string';
  }
  // Returns an error message, or '' for a good copy.
  function check(copy) {
    if (!isObj(copy) || copy.app !== 'ialprep') return BAD;
    if (typeof copy.version !== 'number' || copy.version < 1 || Math.floor(copy.version) !== copy.version) return BAD;
    if (copy.version > 1) return 'That copy was made by a newer version of IAL Prep. Reload this page and try again.';
    if (!isObj(copy.local)) return BAD;
    if (Object.keys(copy.local).some((k) => typeof copy.local[k] !== 'string')) return BAD;
    if (copy.idb != null) {
      if (!isObj(copy.idb)) return BAD;
      for (const name of DBS) {
        const db = copy.idb[name];
        if (db == null) continue;
        if (!isObj(db)) return BAD;
        for (const s of Object.keys(db)) {
          if (!Array.isArray(db[s]) || db[s].some((r) => !Array.isArray(r) || r.length !== 2 || !keyOk(r[0]))) return BAD;
        }
      }
    }
    if (copy.skipped != null && !isObj(copy.skipped)) return BAD;
    if (copy.idbVersion != null && !isObj(copy.idbVersion)) return BAD;
    return '';
  }

  // Empties each store (but for records the copy skipped, if they are here) and fills it from the copy.
  async function writeDb(name, stores, skipped, version) {
    const want = Object.keys(stores);
    const hasRows = want.some((s) => stores[s].length);
    let d = await openExisting(name);
    if (!d && !hasRows) return;
    if (!d || want.some((s) => !d.objectStoreNames.contains(s))) {
      const v = d ? d.version + 1 : Math.max(1, Math.floor(Number(version)) || 1);
      if (d) d.close();
      d = await openWithStores(name, v, want);
    }
    try {
      const names = Array.from(d.objectStoreNames);
      if (!names.length) return;
      await new Promise((resolve, reject) => {
        const t = d.transaction(names, 'readwrite');
        t.oncomplete = () => resolve();
        t.onerror = t.onabort = () => reject(t.error || new Error('write failed'));
        const fail = (e) => { try { t.abort(); } catch (x) { /* ended */ } reject(e); };
        names.forEach((n) => {
          const st = t.objectStore(n);
          const rows = Array.isArray(stores[n]) ? stores[n] : [];
          const keep = new Set((isObj(skipped) && Array.isArray(skipped[n]) ? skipped[n] : []).map((k) => JSON.stringify(k)));
          const fill = () => {
            try {
              rows.forEach((r) => { if (st.keyPath === null) st.put(dec(r[1]), dec(r[0])); else st.put(dec(r[1])); });
            } catch (e) { fail(e); }
          };
          if (!keep.size) { st.clear(); fill(); return; }
          const kr = st.getAllKeys();
          kr.onsuccess = () => {
            try { kr.result.forEach((k) => { if (!keep.has(JSON.stringify(enc(k)))) st.delete(k); }); } catch (e) { fail(e); return; }
            fill();
          };
        });
      });
    } finally { d.close(); }
  }

  async function restore(copy) {
    const before = localNow();
    const putBack = () => {
      try {
        Object.keys(localNow()).forEach((k) => localStorage.removeItem(k));
        Object.keys(before).forEach((k) => localStorage.setItem(k, before[k]));
      } catch (e) { /* storage blocked */ }
    };
    try {
      Object.keys(before).forEach((k) => localStorage.removeItem(k));
      Object.keys(copy.local).forEach((k) => { if (k.indexOf(PREFIX) === 0) localStorage.setItem(k, copy.local[k]); });
    } catch (e) {
      putBack();
      throw new Error('local');
    }
    try {
      const idb = isObj(copy.idb) ? copy.idb : {};
      const skipped = isObj(copy.skipped) ? copy.skipped : {};
      const versions = isObj(copy.idbVersion) ? copy.idbVersion : {};
      for (const name of DBS) await writeDb(name, isObj(idb[name]) ? idb[name] : {}, skipped[name], versions[name]);
    } catch (e) {
      putBack();
      throw e;
    }
    return before;
  }

  function paintSaved() {
    const n = $('#s-saved');
    if (!n) return;
    const at = get('ialqb_backup_at');
    const when = at ? dateWords(at) : '';
    n.textContent = when ? 'Last copy saved from this browser: ' + when + '.' : 'No copy saved from this browser yet.';
  }

  function progress() {
    const saveBtn = $('#s-save');
    const loadBtn = $('#s-load');
    const file = $('#s-file');
    const box = $('#s-confirm');
    const msg = $('#s-msg');
    let pending = null;
    const say = (t) => { msg.textContent = t || ''; };
    const busy = (on) => { saveBtn.disabled = on; loadBtn.disabled = on; $('#s-confirm-yes').disabled = on; };
    const closeBox = (focus) => {
      box.hidden = true;
      pending = null;
      if (focus) loadBtn.focus();
    };
    say('');
    paintSaved();

    saveBtn.addEventListener('click', async () => {
      say('');
      closeBox(false);
      busy(true);
      const before = get('ialqb_backup_at');
      const at = new Date();
      set('ialqb_backup_at', at.toISOString());
      try {
        const copy = await collect(at);
        const blob = new Blob([JSON.stringify(copy)], { type: 'application/json' });
        const name = 'ialprep-progress-' + ymd(at) + '.json';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.hidden = true;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 120000);
        paintSaved();
        emit('ialqb_backup_at', get('ialqb_backup_at'));
        CTL().toast('Copy saved', name, tally(copy.local, copyWriting(copy)), 'down');
      } catch (e) {
        set('ialqb_backup_at', before);
        say('The copy could not be made in this browser. Try again, or try another browser.');
      } finally { busy(false); }
    });

    loadBtn.addEventListener('click', () => { say(''); file.click(); });

    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      closeBox(false);
      if (f.size > MAX_FILE) { say(BAD); return; }
      let text;
      try {
        text = typeof f.text === 'function' ? await f.text() : await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = () => reject(r.error);
          r.readAsText(f);
        });
      } catch (e) { say('That file could not be read. Try again.'); return; }
      let copy;
      try { copy = JSON.parse(text); } catch (e) { say(BAD); return; }
      const bad = check(copy);
      if (bad) { say(bad); return; }
      pending = copy;
      const when = dateWords(copy.saved);
      $('#s-confirm-has').textContent = 'This copy holds ' + tally(copy.local, copyWriting(copy)) + (when ? ', saved ' + when : '') + '.';
      $('#s-confirm-now').textContent = 'It replaces what this browser has now: ' + tally(localNow(), await writingNow()) + '.';
      say('');
      box.hidden = false;
      const t = $('#s-confirm-t');
      t.tabIndex = -1;
      t.focus({ preventScroll: true });
      box.scrollIntoView({ block: 'nearest', behavior: CTL().reduce && CTL().reduce.matches ? 'auto' : 'smooth' });
    });

    $('#s-confirm-no').addEventListener('click', () => closeBox(true));
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeBox(true); } });

    $('#s-confirm-yes').addEventListener('click', async () => {
      if (!pending) return;
      const copy = pending;
      busy(true);
      let before;
      try {
        before = await restore(copy);
      } catch (e) {
        busy(false);
        say(e && e.message === 'blocked'
          ? 'The copy could not be loaded while IAL Prep is open in another tab. Close the other tabs and try again. Nothing was changed.'
          : 'The copy could not be loaded: this browser may be out of space. Nothing was changed.');
        return;
      }
      busy(false);
      closeBox(true);
      // The copy's own settings, on this page at once.
      const mode = themePref();
      const T = window.IALQB_THEME;
      if (T && typeof T.set === 'function') T.set(mode);
      if (mode !== 'system') root.dataset.theme = mode;
      followDevice();
      applySize(sizePref());
      paintAll();
      paintSaved();
      describe(shown, true);
      SETTING_KEYS.concat('ialqb_style').forEach((k) => { const v = get(k); if ((before[k] === undefined ? null : before[k]) !== v) emit(k, v); });
      CTL().toast('Copy loaded', tally(copy.local, copyWriting(copy)), 'Reload any other IAL Prep tabs to see it there.', 'check');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
