/* IAL Prep — writing in the question bank (questions.html) with a stylus, a mouse or a finger.

   window.IALQB_INK.pad(id, marks, label) returns an answer space: a ruled page under a question.
     - Its height follows the question's marks: 4 lines, and 3 more for each mark (up to 30). More
       space along its foot adds 6 lines (up to 60); Less space beside it takes the added lines away
       again, all but those that have writing on them.
     - The lines are exam-sized: 42 CSS pixels apart on a touch screen (about 8 mm on an iPad),
       whatever the width; with a mouse 4% of the width but never under 32 pixels.
   window.IALQB_INK.paper(host, id) returns { el, bar, destroy }: a clear layer to write on over a
     question picture that already has Pearson's answer lines. host is the positioned element that
     wraps the picture (the first <img> in it); the layer sits exactly over the picture and follows
     its size, and a compact tool bar goes at the top of host. Ink on it is always drawn dark, as on
     paper, in both themes.

   Both have the same tools: pen and eraser (the eraser takes out whole strokes it touches), three
   colours, three sizes, undo, redo and clear (all of them can be undone). An answer space also has
   Type: click or tap a line and type on it, at a size that fits the lines; text too long for the
   line goes on to the next one, Enter starts the next line, and clicking typed text edits it. Typed
   text is kept with the strokes as { t: 'text', x, y (its baseline), h (letter size), s, w (width),
   c, z } in page units, and the eraser, undo and redo treat it like a stroke. The tools are shared: a
   colour picked on one answer space is the pen on every one. Their bars stick under the site's bar
   while the page they belong to is on screen.

   Stylus and finger (localStorage 'ialqb_ink_finger', also in Settings): by default a stylus or a
   mouse writes and a finger scrolls and zooms the page as usual (the browser does it, with its
   momentum); a hand resting on the screen while a stylus is down is ignored. With "Finger writes"
   ticked ('1'), one finger writes and two fingers scroll.
   Settings also give the colour a pen starts with ('ialqb_ink_color') and put the tools on the left
   for left-handed writers ('ialqb_ink_left'); changes there take effect at once.

   Strokes are points on a page 1000 units wide (an answer space's width, or a picture's width), so
   a drawing keeps its place whatever width it is drawn at. An answer space with writing on it
   remembers its line gap in those units (g), so its lines stay under its writing at any width; one
   saved before the lines grew has no g and keeps the old gap of 40 units. They are saved in this
   browser (IndexedDB 'ialqb-ink', store 'pads'): answer spaces under the question's id, paper
   layers under 'pic:' + id, the whiteboard (js/board.js) under 'wb:' + id. Colours are kept as names.

   Undo: each answer space's own Undo works on it alone; Ctrl+Z (and the whiteboard's Undo) takes back
   the last change on whatever was last written on that is on screen. A page is only set up when it
   comes near the screen. */
(function () {
  'use strict';

  const W = 1000;          // a page's width in its own units
  const LINE = 40;         // the line gap of answer spaces saved before the lines grew, in units
  const SIZES = [2.2, 4, 7];
  const ERASE = 16;        // how near the eraser has to come to a stroke, in page units
  const PAPER_WK = 1.25;   // pens are a little bolder on a question picture
  const TEXT_H = [0.5, 0.6, 0.72];   // typed letters' size for the three sizes, as a share of the line gap
  const TEXT_DROP = 0.24;  // typed text's baseline sits this share of the line gap above the ruled line
  const COLOURS = {
    dark: { ink: '#f1f1ee', blue: '#6cc4ff', red: '#ff6a5e', ground: '#2e2e31', rule: 'rgba(255,255,255,0.2)', margin: 'rgba(255,255,255,0.1)' },
    light: { ink: '#141414', blue: '#0b5fd6', red: '#c4141c', ground: '#fbfbf8', rule: 'rgba(0,0,0,0.2)', margin: 'rgba(0,0,0,0.1)' }
  };
  const PAPER = COLOURS.light;   // ink on a white question picture, in either theme
  // CRAZY mode (the old design) draws the answer spaces and the whiteboard in the old page's
  // colours: navy or white paper, faint blue lines, a red margin and its pens. Writing on a
  // question picture keeps PAPER. The new look is unchanged.
  if (window.IALQB_OG === true) {
    COLOURS.dark = { ink: '#e2e7ef', blue: '#7fb2ff', red: '#ff7b72', ground: '#161d2a', rule: 'rgba(255,255,255,0.09)', margin: 'rgba(255,120,120,0.12)' };
    COLOURS.light = { ink: '#1f2733', blue: '#1c64f2', red: '#d6262f', ground: '#ffffff', rule: 'rgba(0,43,128,0.13)', margin: 'rgba(214,38,47,0.22)' };
  }
  const root = document.documentElement;
  const theme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');
  const linesFor = (marks) => Math.min(30, 4 + 3 * Math.max(1, marks || 1));

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  };

  /* ---------- Settings ---------- */
  const prefs = { finger: false, colour: 'ink', left: false };
  function readPrefs() {
    prefs.finger = store.get('ialqb_ink_finger') === '1';
    const c = store.get('ialqb_ink_color');
    prefs.colour = c === 'blue' || c === 'red' ? c : 'ink';
    prefs.left = store.get('ialqb_ink_left') === '1';
    // css/ink.css reads these: the canvases let a finger write, the tools go to the left.
    if (prefs.finger) root.dataset.inkFinger = ''; else delete root.dataset.inkFinger;
    if (prefs.left) root.dataset.inkLeft = ''; else delete root.dataset.inkLeft;
  }
  readPrefs();
  // The "Finger writes" tick shows only where there is a touch screen.
  if ((navigator.maxTouchPoints || 0) > 0 || window.matchMedia('(any-pointer: coarse)').matches) root.dataset.inkTouch = '';

  const subs = new Set();  // fn(what, key): what is 'prefs' or 'history'
  const emit = (what, key) => subs.forEach((fn) => { try { fn(what, key); } catch (e) { /* a listener failed */ } });

  // The pen of the answer spaces and paper layers; Whiteboard mode's bar drives it while it is on.
  const pen = { tool: 'pen', colour: prefs.colour, size: 0 };
  let driver = null;
  const cur = () => (driver && driver()) || pen;

  function prefsChanged(key) {
    const was = prefs.colour;
    readPrefs();
    if (key === 'ialqb_ink_color' && prefs.colour !== was) pen.colour = prefs.colour;
    eachLive((s) => s.paintBar());
    emit('prefs', key);
  }
  const INK_KEYS = /^ialqb_ink_(finger|color|left)$/;
  window.addEventListener('ialqb:settings', (e) => { const k = e.detail && e.detail.key; if (INK_KEYS.test(k || '')) prefsChanged(k); });
  window.addEventListener('storage', (e) => { if (INK_KEYS.test(e.key || '')) prefsChanged(e.key); });

  function setFinger(on) {
    store.set('ialqb_ink_finger', on ? '1' : null);
    prefsChanged('ialqb_ink_finger');
    if (window.CTL) {
      window.CTL.toast('Writing', on ? 'A finger writes.' : 'A finger scrolls and zooms the page as usual.',
        on ? 'Two fingers scroll. A stylus still writes.' : 'A stylus or a mouse writes.', 'check');
    }
  }
  // The first touch of a finger on a page while a finger scrolls says how to write with one.
  function fingerHint() {
    if (prefs.finger || store.get('ialqb_ink_hint') === '1') return;
    store.set('ialqb_ink_hint', '1');
    if (window.CTL) window.CTL.toast('Writing', 'Stylus writes, finger scrolls.', 'Tick Finger writes to write with your finger.', 'info');
  }

  /* ---------- Stylus down: a resting hand does nothing ---------- */
  const penIds = new Set();
  document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'pen') penIds.add(e.pointerId); }, true);
  ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, (e) => { penIds.delete(e.pointerId); }, true));
  const isStylus = (e) => Array.prototype.some.call(e.changedTouches || [], (t) => t.touchType === 'stylus');
  // The canvases let a finger scroll the page (touch-action in css/ink.css); a stylus must not, so its
  // touches (and any touch while a stylus is down) are held back. Safari marks a stylus touch; Chrome
  // sends the stylus's pointerdown first.
  function holdTouch(e) { if (e.cancelable && (penIds.size || isStylus(e))) e.preventDefault(); }

  /* ---------- Saving ---------- */
  const cache = new Map();   // key -> { s: [strokes], extra: lines added, g: line gap in units }
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve) => {
      if (!window.indexedDB) { resolve(null); return; }
      let req;
      try { req = indexedDB.open('ialqb-ink', 1); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = () => req.result.createObjectStore('pads');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
    return dbp;
  }
  function load(id) {
    if (cache.has(id)) return Promise.resolve(cache.get(id));
    return db().then((d) => new Promise((resolve) => {
      const empty = () => ({ s: [], extra: 0 });
      const done = (v) => { if (!cache.has(id)) cache.set(id, v); resolve(cache.get(id)); };
      if (!d) { done(empty()); return; }
      try {
        const req = d.transaction('pads').objectStore('pads').get(id);
        req.onsuccess = () => {
          const v = req.result || empty();
          if (!Array.isArray(v.s)) v.s = [];
          if (!v.extra) v.extra = 0;
          done(v);
        };
        req.onerror = () => done(empty());
      } catch (e) { done(empty()); }
    }));
  }
  const timers = new Map();
  function save(id) {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => {
      timers.delete(id);
      const v = cache.get(id);
      db().then((d) => {
        if (!d || !v) return;
        try {
          const st = d.transaction('pads', 'readwrite').objectStore('pads');
          if (!v.s.length && !v.extra) st.delete(id); else st.put(v, id);
        } catch (e) { /* storage blocked: the drawing stays for this visit */ }
      });
    }, 400));
  }

  /* ---------- Undo across everything ----------
     Each thing written on (an answer space, a paper layer, the whiteboard) is an owner with its own
     undo and redo steps. The list below holds, in order, which owners took a step (several at once
     for the whiteboard's Clear), so Ctrl+Z and the whiteboard's Undo take back the newest change
     that is on screen, and each answer space's own Undo its own newest change. */
  const hist = { u: [], r: [] };
  let lastId = null;         // the question last written on
  function changed() { eachLive((s) => s.paintBar()); emit('history'); }
  function record(o) { hist.u.push([o]); hist.r.length = 0; changed(); }
  function group(list) { if (list && list.length) { hist.u.push(list.slice()); hist.r.length = 0; changed(); } }
  function take(stack, o) {
    for (let i = stack.length - 1; i >= 0; i--) {
      const e = stack[i];
      const j = e.indexOf(o);
      if (j < 0) continue;
      if (e.length === 1) stack.splice(i, 1); else e.splice(j, 1);
      return;
    }
  }
  function undoOne(o) { if (!o.canUndo()) return; o.undo(); take(hist.u, o); hist.r.push([o]); changed(); }
  function redoOne(o) { if (!o.canRedo()) return; o.redo(); take(hist.r, o); hist.u.push([o]); changed(); }
  // The newest entry whose owners are all on screen and can still step, skipping (and blocking the
  // owners of) entries that are not on screen; entries that can no longer step are dropped.
  function newest(stack, redo) {
    const blocked = new Set();
    for (let i = stack.length - 1; i >= 0; i--) {
      const e = stack[i];
      if (e.some((o) => !(redo ? o.canRedo() : o.canUndo()))) { stack.splice(i, 1); continue; }
      if (e.every((o) => o.visible() && !blocked.has(o))) return i;
      e.forEach((o) => blocked.add(o));
    }
    return -1;
  }
  function undoAll() {
    const i = newest(hist.u, false);
    if (i < 0) return false;
    const e = hist.u.splice(i, 1)[0];
    e.slice().reverse().forEach((o) => o.undo());
    hist.r.push(e);
    changed();
    return true;
  }
  function redoAll() {
    const i = newest(hist.r, true);
    if (i < 0) return false;
    const e = hist.r.splice(i, 1)[0];
    e.forEach((o) => o.redo());
    hist.u.push(e);
    changed();
    return true;
  }
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || !(e.ctrlKey || e.metaKey)) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('dialog[open]')) return;
    const k = (e.key || '').toLowerCase();
    if (k === 'z' && !e.shiftKey) { if (undoAll()) e.preventDefault(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { if (redoAll()) e.preventDefault(); }
  });

  // The owner of an answer space or paper layer, by its saved key. It outlives the page drawn for
  // it, so undo still works after the question list is drawn again.
  const owners = new Map();
  function ownerOf(key) {
    let o = owners.get(key);
    if (o) return o;
    o = {
      key: key,
      us: [],
      rs: [],
      live: null,          // the surface on the page now
      canUndo() { return this.us.length > 0; },
      canRedo() { return this.rs.length > 0; },
      visible() { return !!(this.live && this.live.el.isConnected); },
      undo() { const s = this.us.pop(); if (s) { applyStep(this, s, true); this.rs.push(s); } },
      redo() { const s = this.rs.pop(); if (s) { applyStep(this, s, false); this.us.push(s); } },
      push(step) { this.us.push(step); this.rs.length = 0; lastId = key.replace(/^pic:/, ''); save(key); }
    };
    owners.set(key, o);
    return o;
  }
  function applyStep(o, step, back) {
    const data = cache.get(o.key);
    if (!data) return;
    if (step.t === 'add') {
      if (back) { const i = data.s.lastIndexOf(step.st); if (i >= 0) data.s.splice(i, 1); } else data.s.push(step.st);
    } else if (step.t === 'erase') {
      if (back) step.g.slice().sort((a, b) => a[0] - b[0]).forEach(([i, st]) => data.s.splice(Math.min(i, data.s.length), 0, st));
      else step.g.forEach(([, st]) => { const i = data.s.indexOf(st); if (i >= 0) data.s.splice(i, 1); });
    } else if (step.t === 'clear') {
      data.s = back ? step.all.slice() : [];
    } else if (step.t === 'size') {
      data.extra = back ? step.from : step.to;
    } else if (step.t === 'edit') {
      step.st.s = back ? step.from : step.to;
      step.st.w = back ? step.fw : step.tw;
    }
    save(o.key);
    if (o.live) o.live.refresh();
  }
  // Clears the answer spaces and paper layers with these keys that are on the page (the
  // whiteboard's Clear); each takes a Clear step, and the owners that changed are returned so the
  // caller can make them one undo step with INK.group.
  function clearKeys(keys) {
    return Promise.all(keys.map((key) => {
      const o = owners.get(key);
      if (!o || !o.visible()) return null;
      return load(key).then((data) => {
        if (!data.s.length) return null;
        const step = { t: 'clear', all: data.s.slice() };
        data.s = [];
        o.push(step);
        if (o.live) o.live.refresh();
        return o;
      });
    })).then((list) => list.filter(Boolean));
  }
  const hasInk = (keys) => keys.some((k) => { const o = owners.get(k); const d = cache.get(k); return !!(o && o.visible() && d && d.s.length); });

  /* ---------- Drawing ---------- */
  // A stroke: { c: colour name, z: size 0-2, p: [x, y, pressure 0-100, ...] } in page units.
  // k is CSS pixels per unit; wk makes the pen bolder (an answer space's line gap over 40 units).
  // Typed text: drawn in the site's text font, its baseline on the line it was typed on.
  let textFont = '';
  const fontOf = () => textFont || (textFont = (getComputedStyle(root).getPropertyValue('--f-text') || '').trim() || 'system-ui, sans-serif');
  function drawText(ctx, st, k, pal) {
    ctx.fillStyle = pal[st.c] || pal.ink;
    ctx.font = '500 ' + (st.h * k).toFixed(2) + 'px ' + fontOf();
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(st.s, st.x * k, st.y * k);
  }
  let measurer = null;
  // The width of a line of typed text, in page units, at letter size h.
  function textWidth(text, h) {
    if (!measurer) measurer = document.createElement('canvas').getContext('2d');
    measurer.font = '500 100px ' + fontOf();
    return Math.round(measurer.measureText(text).width * h / 100 * 10) / 10;
  }
  const isText = (st) => st && st.t === 'text';

  function drawStroke(ctx, st, k, pal, wk) {
    if (isText(st)) { drawText(ctx, st, k, pal); return; }
    const p = st.p;
    const base = SIZES[st.z] * k * (wk || 1);
    ctx.strokeStyle = pal[st.c] || pal.ink;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (p.length <= 3) {
      ctx.beginPath();
      ctx.arc(p[0] * k, p[1] * k, base * 0.6, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // Short segments, each as wide as the pressure at its start, along a smoothed line.
    for (let i = 3; i < p.length; i += 3) {
      const x0 = p[i - 3] * k, y0 = p[i - 2] * k, x1 = p[i] * k, y1 = p[i + 1] * k;
      const pr = (p[i - 1] + p[i + 2]) / 200;
      ctx.lineWidth = base * (0.55 + 0.9 * pr);
      ctx.beginPath();
      if (i >= 6) {
        const mx0 = (p[i - 6] * k + x0) / 2, my0 = (p[i - 5] * k + y0) / 2;
        ctx.moveTo(mx0, my0);
        ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      } else {
        ctx.moveTo(x0, y0);
        ctx.lineTo((x0 + x1) / 2, (y0 + y1) / 2);
      }
      ctx.stroke();
    }
    const n = p.length;
    ctx.lineWidth = base * (0.55 + 0.9 * p[n - 1] / 100);
    ctx.beginPath();
    ctx.moveTo((p[n - 6] * k + p[n - 3] * k) / 2, (p[n - 5] * k + p[n - 2] * k) / 2);
    ctx.lineTo(p[n - 3] * k, p[n - 2] * k);
    ctx.stroke();
  }

  const ICON = {
    pen: '<path d="m4 16 1-4 8.5-8.5a1.6 1.6 0 0 1 2.3 0l.7.7a1.6 1.6 0 0 1 0 2.3L8 15z"/><path d="m12 5 3 3"/>',
    eraser: '<path d="m8.5 16.5 8-8a1.6 1.6 0 0 0 0-2.3l-2.7-2.7a1.6 1.6 0 0 0-2.3 0L3.5 11.5a1.6 1.6 0 0 0 0 2.3l2.7 2.7zM8.5 16.5H17M6.5 8.5l5 5"/>',
    text: '<path d="M4.5 6V4h9v2M9 4v11.5M7 15.5h4M13 17h4"/>',
    undo: '<path d="M7.5 5 4 8.5 7.5 12"/><path d="M4 8.5h8a4 4 0 0 1 0 8H9"/>',
    redo: '<path d="M12.5 5 16 8.5 12.5 12"/><path d="M16 8.5H8a4 4 0 0 0 0 8h3"/>',
    clear: '<path d="M4.5 6h11M8 6V4.5h4V6M6 6l.8 10h6.4L14 6"/>',
    more: '<path d="M5 8l5 5 5-5"/>',
    less: '<path d="M5 12l5-5 5 5"/>',
    check: '<path d="m4.5 10.5 3.5 3.5 7.5-8"/>',
    exit: '<path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/>'
  };
  const svg = (k) => '<svg viewBox="0 0 20 20" aria-hidden="true">' + ICON[k] + '</svg>';
  const SIZE_NAME = ['Fine', 'Medium', 'Thick'];

  // The "Finger writes" tick, on every pen bar (and the whiteboard's).
  const fingerTick = (cls) =>
    '<button type="button" class="ink-finger' + (cls ? ' ' + cls : '') + '" aria-pressed="false" title="Ticked: a finger writes (two fingers scroll). Not ticked: a finger scrolls and zooms the page as usual, and a stylus or mouse writes.">' +
      '<span class="ink-box" aria-hidden="true">' + svg('check') + '</span><span class="ink-finger-t">Finger writes</span></button>';

  function barHTML(label, typing) {
    const b = (attrs, inner, title, aria) => '<button type="button" class="ink-btn"' + attrs + ' title="' + title + '" aria-label="' + (aria || title) + '">' + inner + '</button>';
    const sep = '<span class="ink-sep" aria-hidden="true"></span>';
    return '<div class="ink-row">' +
      '<span class="ink-title">' + label + '</span>' +
      fingerTick() +
      '<div class="ink-tools">' +
        '<div class="ink-grp">' +
          b(' data-tool="pen" aria-pressed="true"', svg('pen'), 'Pen') +
          b(' data-tool="eraser" aria-pressed="false"', svg('eraser'), 'Eraser: takes out whole strokes', 'Eraser') +
          (typing ? b(' data-tool="text" aria-pressed="false"', svg('text'), 'Type: click or tap a line and type on it', 'Type') : '') +
        '</div>' + sep +
        '<div class="ink-grp">' +
          b(' data-colour="ink" aria-pressed="false"', '<i></i>', 'Ink', 'Ink colour') +
          b(' data-colour="blue" aria-pressed="false"', '<i></i>', 'Blue') +
          b(' data-colour="red" aria-pressed="false"', '<i></i>', 'Red') +
        '</div>' + sep +
        '<div class="ink-grp ink-sizes">' +
          b(' data-size="0" aria-pressed="false"', '<i></i>', 'Fine', 'Fine line') +
          b(' data-size="1" aria-pressed="false"', '<i></i>', 'Medium', 'Medium line') +
          b(' data-size="2" aria-pressed="false"', '<i></i>', 'Thick', 'Thick line') +
          b(' data-cycle data-z="0"', '<i></i>', 'Line size: fine. Press for the next size', 'Line size: fine') +
        '</div>' + sep +
        '<div class="ink-grp">' +
          b(' data-ink="undo" disabled', svg('undo'), 'Undo') +
          b(' data-ink="redo" disabled', svg('redo'), 'Redo') +
          b(' data-ink="clear" disabled', svg('clear'), 'Clear (Undo brings it back)', 'Clear') +
        '</div>' +
      '</div>' +
    '</div>';
  }
  // Pressed states of a pen bar (or the whiteboard's) from a tool, colour and size.
  function paintTools(bar, c) {
    bar.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === c.tool)));
    bar.querySelectorAll('[data-colour]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.colour === c.colour)));
    bar.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.size === c.size)));
    bar.querySelectorAll('[data-cycle]').forEach((b) => {
      b.dataset.z = String(c.size);
      const n = SIZE_NAME[c.size].toLowerCase();
      b.setAttribute('aria-label', 'Line size: ' + n);
      b.title = 'Line size: ' + n + '. Press for the next size';
    });
    bar.querySelectorAll('.ink-finger').forEach((b) => b.setAttribute('aria-pressed', String(prefs.finger)));
  }

  /* ---------- The pages ---------- */
  const live = new Set();    // surfaces on the page
  function eachLive(fn) {
    live.forEach((s) => {
      if (!s.el.isConnected) { if (s.seen) { live.delete(s); s.stop(); } return; }
      fn(s);
    });
  }
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); if (e.target.__ink) e.target.__ink.init(); } }), { rootMargin: '600px 0px' })
    : null;

  function setPen(change) {
    Object.assign(pen, change);
    eachLive((s) => s.paintBar());
  }

  /* One page to write on: an answer space or a paper layer.
     cfg: { key, el (the whole thing), canvas, bar, sizeEl (the box the canvas fills), paper (true:
     ink as on paper), ground(ctx, S), metrics(rect, S) -> pen boldness, firstStroke(S), layout(S),
     paintExtra(S), click(button, S) -> true when handled, observe (elements to watch for size) } */
  function surface(cfg) {
    const canvas = cfg.canvas;
    const owner = ownerOf(cfg.key);
    const S = { el: cfg.el, key: cfg.key, owner: owner, data: null, ready: false, seen: false, k: 1, wk: 1, ctx: null };
    owner.live = S;
    let ro = null;
    let lastW = 0, lastH = 0;
    // A question picture is shown in the page's colours now (dark writing or light), so the pen on
    // it is the theme's pen too.
    const pal = () => COLOURS[theme()];

    function size2canvas() {
      const r = cfg.sizeEl.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      S.k = r.width / W;
      S.wk = cfg.metrics ? cfg.metrics(r, S) : 1;
      S.ctx = canvas.getContext('2d');
      S.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    }
    function render() {
      const ctx = S.ctx;
      if (!S.ready || !ctx) return;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      if (cfg.ground) cfg.ground(ctx, S);
      const p = pal();
      S.data.s.forEach((st) => { if (st !== editing) drawStroke(ctx, st, S.k, p, S.wk); });
      if (stroke) drawStroke(ctx, stroke, S.k, p, S.wk);
      if (ed) placeEditor();
    }
    function paintBar() {
      const c = cur();
      paintTools(cfg.el.contains(cfg.bar) ? cfg.el : cfg.bar, c);
      const q = (sel) => cfg.bar.querySelector(sel);
      q('[data-ink="undo"]').disabled = !owner.us.length;
      q('[data-ink="redo"]').disabled = !owner.rs.length;
      q('[data-ink="clear"]').disabled = !S.data || !S.data.s.length;
      if (cfg.paintExtra) cfg.paintExtra(S);
      cfg.el.classList.toggle('is-eraser', c.tool === 'eraser');
      cfg.el.classList.toggle('is-text', !!cfg.text && c.tool === 'text');
      if (ed && c.tool !== 'text') closeEditor();
    }
    function refresh() {
      if (!S.ready) return;
      if (cfg.layout) cfg.layout(S);
      render();
      paintBar();
    }
    function watch() {
      if (!('ResizeObserver' in window)) { window.addEventListener('resize', () => { if (size2canvas()) render(); }); return; }
      ro = new ResizeObserver(() => {
        if (cfg.place) cfg.place(S);
        const r = cfg.sizeEl.getBoundingClientRect();
        const w = Math.round(r.width), h = Math.round(r.height);
        if (w && h && (w !== lastW || h !== lastH)) { lastW = w; lastH = h; if (size2canvas()) render(); }
      });
      (cfg.observe || [cfg.sizeEl]).forEach((n) => ro.observe(n));
    }
    function init() {
      if (S.ready || S.loading) return;
      S.loading = true;
      load(cfg.key).then((d) => {
        S.data = d;
        S.ready = true;
        S.seen = true;
        live.add(S);
        if (cfg.layout) cfg.layout(S);
        if (cfg.place) cfg.place(S);
        if (size2canvas()) { lastW = Math.round(canvas.getBoundingClientRect().width); render(); }
        watch();
        paintBar();
      });
    }
    function stop() {
      if (ro) { ro.disconnect(); ro = null; }
      if (owner.live === S) owner.live = null;
    }

    // Page units from a pointer event.
    function at(e) {
      const r = canvas.getBoundingClientRect();
      return [Math.round((e.clientX - r.left) / S.k), Math.round((e.clientY - r.top) / S.k), Math.round((e.pressure || 0.5) * 100)];
    }
    const distSeg = (px, py, ax, ay, bx, by) => {
      const dx = bx - ax, dy = by - ay;
      const l = dx * dx + dy * dy;
      let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    };
    function eraseAt(x, y, gone) {
      const keep = [];
      S.data.s.forEach((st, i) => {
        if (isText(st)) {
          if (hitText(st, x, y, ERASE * S.wk * 0.5)) gone.push([i + gone.length, st]); else keep.push(st);
          return;
        }
        const p = st.p;
        const reach = (ERASE + SIZES[st.z]) * S.wk;
        let hit = false;
        for (let j = 0; j < p.length && !hit; j += 3) {
          if (j + 3 < p.length) hit = distSeg(x, y, p[j], p[j + 1], p[j + 3], p[j + 4]) < reach;
          else hit = Math.hypot(x - p[j], y - p[j + 1]) < reach;
        }
        if (hit) gone.push([i + gone.length, st]); else keep.push(st);
      });
      if (keep.length !== S.data.s.length) { S.data.s = keep; render(); }
    }

    let stroke = null;       // the stroke being drawn
    let erased = null;       // strokes the eraser has taken out in this movement
    let drawId = null;
    let drawType = null;
    const touches = new Map();
    let panning = false;

    function commitErase() {
      if (erased && erased.length) { owner.push({ t: 'erase', g: erased }); record(owner); }
      erased = null;
    }
    // Stops the line being drawn: an eraser movement is kept, a line is dropped.
    function cancel() {
      if (erased) commitErase();
      if (stroke) { stroke = null; render(); }
      drawId = null;
      drawType = null;
    }
    canvas.addEventListener('touchstart', holdTouch, { passive: false });
    canvas.addEventListener('touchmove', holdTouch, { passive: false });
    canvas.addEventListener('pointerdown', (e) => {
      if (!S.ready || !S.ctx) return;      // not set up, or no size yet (a picture still loading)
      if (cfg.text && cur().tool === 'text') return;   // Type works on the click (a tap, too)
      const type = e.pointerType;
      if (type === 'touch') {
        if (!prefs.finger) { fingerHint(); return; }        // the browser scrolls
        if (penIds.size || drawType === 'pen') return;      // a hand resting while a stylus writes
        touches.set(e.pointerId, e.clientY);
        // A second finger turns writing into scrolling.
        if (touches.size > 1) { cancel(); panning = true; return; }
      } else if (type === 'pen' && drawId !== null && drawType === 'touch') {
        cancel();                                            // the hand got there first
      }
      if (e.button > 0 || drawId !== null) return;
      const c = cur();
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has gone */ }
      drawId = e.pointerId;
      drawType = type;
      const pt = at(e);
      if (c.tool === 'eraser') {
        erased = [];
        eraseAt(pt[0], pt[1], erased);
      } else {
        stroke = { c: c.colour, z: c.size, p: pt };
        drawStroke(S.ctx, stroke, S.k, pal(), S.wk);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' && panning && e.pointerId !== drawId) {
        const was = touches.get(e.pointerId);
        if (was != null) {
          window.scrollBy(0, (was - e.clientY) / Math.max(1, touches.size));
          touches.set(e.pointerId, e.clientY);
        }
        return;
      }
      if (e.pointerId !== drawId) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (evs.length ? evs : [e]).forEach((ev) => {
        const pt = at(ev);
        if (erased) { eraseAt(pt[0], pt[1], erased); return; }
        if (!stroke) return;
        const p = stroke.p;
        if (Math.abs(pt[0] - p[p.length - 3]) + Math.abs(pt[1] - p[p.length - 2]) < 2) return;
        p.push(pt[0], pt[1], pt[2]);
        // Draw just the newest piece; the whole line is drawn smoothly again when it ends.
        const n = p.length;
        const ctx = S.ctx;
        const pl = pal();
        ctx.strokeStyle = pl[stroke.c] || pl.ink;
        ctx.lineCap = 'round';
        ctx.lineWidth = SIZES[stroke.z] * S.k * S.wk * (0.55 + 0.9 * (p[n - 4] + p[n - 1]) / 200);
        ctx.beginPath();
        ctx.moveTo(p[n - 6] * S.k, p[n - 5] * S.k);
        ctx.lineTo(p[n - 3] * S.k, p[n - 2] * S.k);
        ctx.stroke();
      });
    });
    const end = (e) => {
      if (e.pointerType === 'touch') {
        touches.delete(e.pointerId);
        if (!touches.size) panning = false;
      }
      if (e.pointerId !== drawId) return;
      drawId = null;
      drawType = null;
      if (erased) {
        commitErase();
      } else if (stroke) {
        if (e.type === 'pointercancel') { stroke = null; render(); return; }
        const st = stroke;
        stroke = null;
        if (!S.data.s.length && cfg.firstStroke) cfg.firstStroke(S);
        S.data.s.push(st);
        owner.push({ t: 'add', st: st });
        if (cfg.layout) cfg.layout(S);
        render();
        record(owner);
      }
      paintBar();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', (e) => { if (e.pointerId === drawId) end(e); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    /* Type: a one-line box on the line clicked, where the text will be drawn. */
    let ed = null;           // the box open now: { input, st (text being edited, or null), x, y, h, line, c, z }
    let editing = null;      // the text item being edited, left out of the drawing meanwhile
    function hitText(st, x, y, pad) {
      return x >= st.x - pad && x <= st.x + st.w + pad && y >= st.y - st.h - pad && y <= st.y + 0.3 * st.h + pad;
    }
    function placeEditor() {
      const E = ed;
      const k = S.k;
      const p = pal();
      E.input.style.left = (E.x * k) + 'px';
      E.input.style.top = ((E.y - E.h * 1.05) * k) + 'px';
      E.input.style.width = Math.max(40, (W - E.x - 0.3 * cfg.text.gap(S)) * k) + 'px';
      E.input.style.height = (E.h * 1.4 * k) + 'px';
      E.input.style.font = '500 ' + (E.h * k).toFixed(2) + 'px ' + fontOf();
      E.input.style.color = p[E.c] || p.ink;
    }
    // Opens the box on the line at (x, y) in page units, or on a text item to edit it.
    function openEditor(x, y, st) {
      closeEditor();
      const T = cfg.text;
      const g = T.gap(S);
      const n = T.lines(S);
      let line, tx, by, h;
      if (st) {
        tx = st.x; by = st.y; h = st.h;
        line = Math.max(1, Math.round((st.y + TEXT_DROP * g) / g));
      } else {
        line = Math.min(n, Math.max(1, Math.floor(y / g) + 1));
        tx = Math.max(T.left(S), Math.min(Math.round(x), W - 3 * g));
        by = Math.round((line * g - TEXT_DROP * g) * 10) / 10;
        h = Math.round(TEXT_H[cur().size] * g * 10) / 10;
      }
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'ink-type';
      input.autocomplete = 'off';
      input.setAttribute('aria-label', 'Type on line ' + line + ' of the answer space');
      input.value = st ? st.s : '';
      ed = { input: input, st: st || null, x: tx, y: by, h: h, line: line, c: st ? st.c : cur().colour, z: st ? st.z : cur().size };
      editing = st || null;
      cfg.sizeEl.appendChild(input);
      placeEditor();
      render();
      input.focus({ preventScroll: true });
      const end = input.value.length;
      try { input.setSelectionRange(end, end); } catch (err) { /* not a text box */ }
      input.addEventListener('keydown', onEdKey);
      input.addEventListener('input', wrapEditor);
      input.addEventListener('blur', () => { if (ed && ed.input === input) closeEditor(); });
    }
    // Text too long for the line goes on to the next line, from its last space.
    function wrapEditor() {
      const E = ed;
      if (!E) return;
      const g = cfg.text.gap(S);
      const room = W - E.x - 0.3 * g;
      const v = E.input.value;
      if (textWidth(v, E.h) <= room || E.line >= cfg.text.lines(S)) return;
      let cut = v.length;
      while (cut > 1 && textWidth(v.slice(0, cut), E.h) > room) cut--;
      const sp = v.lastIndexOf(' ', cut);
      if (sp > 0) cut = sp;
      const rest = v.slice(cut).replace(/^ /, '');
      E.input.value = v.slice(0, cut);
      const next = E.line + 1;
      closeEditor();
      openEditor(cfg.text.left(S), (next - 0.5) * g);
      ed.input.value = rest;
      ed.input.setSelectionRange(rest.length, rest.length);
      wrapEditor();   // a long paste goes on over as many lines as it needs
    }
    function onEdKey(e) {
      const E = ed;
      if (!E) return;
      const g = cfg.text.gap(S);
      if (e.key === 'Enter') {
        e.preventDefault();
        const next = E.line + 1;
        closeEditor();
        if (next <= cfg.text.lines(S)) openEditor(cfg.text.left(S), (next - 0.5) * g);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeEditor();
      } else if (e.key === 'Backspace' && !E.input.value && E.line > 1) {
        // Back up to the end of the line above.
        e.preventDefault();
        const prev = S.data.s.filter((st) => isText(st) && st !== E.st && Math.abs(st.y - (E.line - 1) * g + TEXT_DROP * g) < g / 2);
        closeEditor();
        if (prev.length) openEditor(0, 0, prev.reduce((a, b) => (b.x > a.x ? b : a)));
      }
    }
    function closeEditor() {
      const E = ed;
      if (!E) return;
      ed = null;
      editing = null;
      E.input.remove();
      const text = E.input.value.replace(/\s+$/, '');
      if (E.st) {
        const i = S.data.s.indexOf(E.st);
        if (!text.trim() && i >= 0) {
          S.data.s.splice(i, 1);
          owner.push({ t: 'erase', g: [[i, E.st]] });
          record(owner);
        } else if (text !== E.st.s) {
          const step = { t: 'edit', st: E.st, from: E.st.s, to: text, fw: E.st.w, tw: textWidth(text, E.st.h) };
          E.st.s = text;
          E.st.w = step.tw;
          owner.push(step);
          record(owner);
        }
      } else if (text.trim()) {
        const st = { t: 'text', c: E.c, z: E.z, x: E.x, y: E.y, h: E.h, s: text, w: textWidth(text, E.h) };
        if (!S.data.s.length && cfg.firstStroke) cfg.firstStroke(S);
        S.data.s.push(st);
        owner.push({ t: 'add', st: st });
        if (cfg.layout) cfg.layout(S);
        record(owner);
      }
      render();
      paintBar();
    }
    if (cfg.text) {
      canvas.addEventListener('click', (e) => {
        if (!S.ready || !S.ctx || cur().tool !== 'text') return;
        const [x, y] = at(e);
        const hit = S.data.s.slice().reverse().find((st) => isText(st) && hitText(st, x, y, 4));
        openEditor(x, y, hit || null);
      });
    }

    cfg.bar.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.classList.contains('ink-finger')) { setFinger(!prefs.finger); return; }
      if (b.dataset.tool) setPen({ tool: b.dataset.tool });
      else if (b.dataset.colour) setPen({ colour: b.dataset.colour, tool: 'pen' });
      else if (b.dataset.size != null) setPen({ size: +b.dataset.size, tool: 'pen' });
      else if (b.dataset.cycle != null) setPen({ size: (pen.size + 1) % 3, tool: 'pen' });
      else if (!S.ready) return;
      else if (b.dataset.ink === 'undo') undoOne(owner);
      else if (b.dataset.ink === 'redo') redoOne(owner);
      else if (b.dataset.ink === 'clear' && S.data.s.length) {
        closeEditor();
        const step = { t: 'clear', all: S.data.s.slice() };
        S.data.s = [];
        owner.push(step);
        refresh();
        record(owner);
      } else if (cfg.click) cfg.click(b, S);
    });

    Object.assign(S, { init: init, render: render, paintBar: paintBar, refresh: refresh, stop: stop, size2canvas: size2canvas });
    cfg.el.__ink = S;
    return S;
  }

  /* ---------- An answer space ---------- */
  function pad(id, marks, label) {
    const box = document.createElement('div');
    box.className = 'ink';
    box.innerHTML =
      '<div class="ink-bar" role="toolbar" aria-label="Answer space tools">' + barHTML('Answer space', true) + '</div>' +
      '<div class="ink-page"><canvas role="img"></canvas></div>' +
      // The foot: more lines, fewer lines again (only those without writing), and on a narrow page
      // the Finger writes tick that has no room in the bar.
      '<div class="ink-foot">' + fingerTick('ink-finger-foot') +
        '<button type="button" class="ink-more" title="Six more lines" aria-label="More space">' + svg('more') + '<span>More space</span></button>' +
        '<button type="button" class="ink-less" title="Take away the added lines (lines with writing on them stay)" aria-label="Less space" hidden>' + svg('less') + '<span>Less space</span></button>' +
      '</div>';
    const page = box.querySelector('.ink-page');
    const canvas = box.querySelector('canvas');
    const bar = box.querySelector('.ink-bar');
    canvas.setAttribute('aria-label', 'Answer space' + (label ? ' for ' + label : '') + ': write or draw your working here');
    const base = linesFor(marks);
    const lines = (S) => base + (S && S.data ? S.data.extra : 0);
    // An empty page takes its height from css/ink.css (lines times the exam-size gap); one with
    // writing on it keeps the gap it was written with, as a share of its width.
    const gapOf = (S) => (S.data && S.data.s.length ? (S.data.g || LINE) : 0);
    page.style.setProperty('--ink-lines', base);

    // How many added lines Remove added space would leave: enough for the lowest writing, and no
    // more than there are now. null when nothing would go.
    function keepLines(S) {
      let low = 0;
      S.data.s.forEach((st) => {
        if (isText(st)) { low = Math.max(low, st.y + 0.3 * st.h); return; }
        for (let j = 1; j < st.p.length; j += 3) if (st.p[j] > low) low = st.p[j];
      });
      const need = Math.max(0, Math.ceil((low + 0.35 * S.gap) / S.gap) - base);
      return need < S.data.extra ? need : null;
    }
    function sizeStep(S, to) {
      const step = { t: 'size', from: S.data.extra, to: to };
      S.data.extra = to;
      S.owner.push(step);
      S.refresh();
      record(S.owner);
    }

    const S = surface({
      key: id,
      el: box,
      canvas: canvas,
      bar: bar,
      sizeEl: page,
      layout(S) {
        const n = lines(S);
        page.style.setProperty('--ink-lines', n);
        const g = gapOf(S);
        if (g) { page.style.height = 'auto'; page.style.aspectRatio = W + ' / ' + (n * g); }
        else { page.style.height = ''; page.style.aspectRatio = ''; }
      },
      metrics(r, S) {
        S.gap = (r.height / lines(S)) / S.k;    // the line gap in page units
        return S.gap / LINE;
      },
      firstStroke(S) { S.data.g = Math.round(S.gap * 100) / 100; },
      // Type: the line gap and the number of lines, and where a line's text starts (past the margin).
      text: {
        gap: (S) => S.gap,
        lines: (S) => lines(S),
        left: (S) => Math.round(1.7 * S.gap)
      },
      ground(ctx, S) {
        const pal = COLOURS[theme()];
        const k = S.k;
        const n = lines(S);
        const h = n * S.gap * k;
        ctx.fillStyle = pal.ground;
        ctx.fillRect(0, 0, W * k, h + 2);
        // Ruled lines, as on the paper's answer pages, and a fainter margin.
        ctx.strokeStyle = pal.rule;
        ctx.lineWidth = 1;
        for (let i = 1; i < n; i++) {
          const y = Math.round(i * S.gap * k) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W * k, y);
          ctx.stroke();
        }
        const mx = Math.round(1.4 * S.gap * k) + 0.5;
        ctx.strokeStyle = pal.margin;
        ctx.beginPath();
        ctx.moveTo(mx, 0);
        ctx.lineTo(mx, h);
        ctx.stroke();
      },
      paintExtra(S) {
        box.querySelector('.ink-more').disabled = !!S.data && lines(S) >= 60;
        box.querySelector('.ink-less').hidden = !S.data || !S.gap || keepLines(S) === null;
      }
    });
    box.querySelector('.ink-foot').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.classList.contains('ink-finger')) { setFinger(!prefs.finger); return; }
      if (!S.ready) return;
      if (b.classList.contains('ink-more') && lines(S) < 60) sizeStep(S, Math.min(60 - base, S.data.extra + 6));
      else if (b.classList.contains('ink-less')) { const n = keepLines(S); if (n !== null) sizeStep(S, n); }
    });
    paintTools(box, cur());
    if (io) io.observe(box); else setTimeout(S.init, 0);
    return box;
  }

  /* ---------- Writing on the question paper ---------- */
  function paper(host, id) {
    const key = 'pic:' + id;
    const img = host.querySelector('img') || host;
    const bar = document.createElement('div');
    bar.className = 'ink-bar inkp-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Tools for writing on the question');
    bar.innerHTML = barHTML('Write on the paper');
    const layer = document.createElement('div');
    layer.className = 'inkp-layer';
    layer.innerHTML = '<canvas role="img" aria-label="Write on the question paper"></canvas>';
    host.classList.add('inkp-host');
    host.insertBefore(bar, host.firstChild);
    host.appendChild(layer);
    const canvas = layer.querySelector('canvas');

    // The layer covers the picture exactly, wherever it sits in host.
    function place() {
      if (img === host) { layer.style.inset = '0'; return; }
      const hr = host.getBoundingClientRect();
      const ir = img.getBoundingClientRect();
      layer.style.left = (ir.left - hr.left - host.clientLeft) + 'px';
      layer.style.top = (ir.top - hr.top - host.clientTop) + 'px';
      layer.style.width = ir.width + 'px';
      layer.style.height = ir.height + 'px';
    }
    const S = surface({
      key: key,
      el: layer,
      canvas: canvas,
      bar: bar,
      sizeEl: layer,
      paper: true,
      observe: img === host ? [host] : [img, host],
      place: place,
      metrics() { return PAPER_WK; }
    });
    paintTools(bar, cur());
    if (io) io.observe(host); else setTimeout(S.init, 0);
    // Set up before the picture comes near the screen if it is there already.
    host.__ink = S;
    return {
      el: layer,
      bar: bar,
      destroy() {
        if (io) io.unobserve(host);
        S.stop();
        live.delete(S);
        bar.remove();
        layer.remove();
        host.classList.remove('inkp-host');
        if (host.__ink === S) delete host.__ink;
      }
    };
  }

  // Ink follows light and dark mode.
  const redrawAll = () => eachLive((s) => s.render());
  if (window.IALQB_THEME) window.IALQB_THEME.onChange(() => requestAnimationFrame(redrawAll));
  // Typed text is drawn again once the site's text font has loaded.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { textFont = ''; redrawAll(); });

  // The whiteboard (js/board.js) draws, saves, keeps its undo and tells a stylus from a finger here.
  window.IALQB_INK = {
    pad: pad,
    paper: paper,
    draw: drawStroke,
    textWidth: textWidth,
    palette: () => COLOURS[theme()],
    paperPalette: () => PAPER,
    icon: svg,
    fingerTick: fingerTick,
    paintTools: paintTools,
    load: load,
    save: save,
    prefs: () => prefs,
    setFinger: setFinger,
    hint: fingerHint,
    holdTouch: holdTouch,
    penDown: () => penIds.size > 0,
    drive: (fn) => { driver = fn || null; },
    record: record,
    group: group,
    undo: undoAll,
    redo: redoAll,
    canUndo: () => newest(hist.u, false) >= 0,
    canRedo: () => newest(hist.r, true) >= 0,
    clearKeys: clearKeys,
    hasInk: hasInk,
    wrote: (id) => { lastId = id; },
    last: () => lastId,
    on: (fn) => { subs.add(fn); return () => subs.delete(fn); }
  };
})();
