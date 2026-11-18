/* IAL Prep — the whiteboard of the question bank's Whiteboard mode: write, draw or highlight
   anywhere on the screen, over the questions, their mark schemes and the margins beside them.
   js/topicbank.js calls window.IALQB_BOARD.show(true) as Whiteboard mode starts and show(false) as it
   ends; js/ink.js (the answer spaces) lends it its drawing, saving, undo and settings.

   - The tools are on one bar along the foot of the screen (the download bar steps aside in this
     mode): the pointer (use the page as usual), pen, highlighter, eraser (takes out whole strokes),
     three colours, three sizes, undo, redo, Clear this question, Clear all (asks first), Finger
     writes (on a touch screen) and Exit whiteboard. B switches between the pen and the pointer;
     Ctrl+Z undoes and Ctrl+Y (or Ctrl+Shift+Z) redoes the newest change on screen, wherever it was.
     The answer spaces and paper layers hide their own bars here: this bar drives them all.
   - The whiteboard is a picture over the page that lets everything through: the page gets every
     touch, click and wheel. A stylus or mouse that presses on the page writes; a tap or click on a
     button, link or the mark scheme cover still works it, and a stroke dragged across one writes.
     Writing that starts on an answer space or on a question picture with a paper layer goes into
     it (highlighting stays on the whiteboard).
   - A finger scrolls, pinches and taps as on any page, unless Finger writes is ticked: then one
     finger writes and two scroll. A hand resting on the screen while a stylus writes is ignored.
   - Each stroke belongs to the question it was started beside and moves with it: its points are kept
     against that question's card (1000 units = the card's width), and saved in this browser with
     the answer spaces (IndexedDB 'ialqb-ink', key 'wb:' + the question's id). The writing shows only
     in Whiteboard mode.
   - Ink is drawn dark wherever it lies over a white question picture or mark scheme, so the light
     ink of dark mode never vanishes on the paper. */
(function () {
  'use strict';

  const INK = window.IALQB_INK;
  if (!INK) return;

  const W = 1000;                    // a card's width in its own units
  const PEN = [2.2, 4, 7];           // pen widths (as in the answer spaces)
  const HL = [14, 22, 34];           // highlighter widths
  const HL_COLOUR = { dark: ['#ffd84a', 0.32], light: ['#ffd400', 0.4] };
  const ERASE = 16;                  // how near the eraser has to come to a stroke, in card units
  const TAP = 6;                     // a press that moves less than this (pixels) is a tap
  const CONTROL = 'button, a[href], summary, label, input, select, textarea, [role="button"], [contenteditable="true"]';
  // Places the whiteboard leaves alone: the site's bar, its own bar, the edge arrows and the like.
  // The formula sheet panel (.fx, js/formulae.js) too: it scrolls and zooms as usual, and no stroke starts on it.
  const OUTSIDE = '.site-nav, .site-foot, .wb-bar, .tb-edge, .ctl-top, .ctl-toasts, dialog, .tb-dl, .tb-scrim, .fx';
  const SURFACE = '.ink-page canvas, .inkp-layer canvas';
  const KEY = 'ialqb_wb';
  const theme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const keysOn = () => { try { return localStorage.getItem('ialqb_keys') !== '0'; } catch (e) { return true; } };

  let tool = 'pen';
  let colour = INK.prefs().colour;
  let size = 0;
  let lastWrite = 'pen';             // the writing tool B goes back to from the pointer
  try {
    const v = (localStorage.getItem(KEY) || '').split(',');
    if (/^(pointer|pen|hl|eraser)$/.test(v[0])) tool = v[0];
    if (/^(ink|blue|red)$/.test(v[1])) colour = v[1];
    if (/^[012]$/.test(v[2])) size = +v[2];
    if (tool !== 'pointer') lastWrite = tool;
  } catch (e) { /* storage blocked */ }
  const remember = () => { try { localStorage.setItem(KEY, [tool, colour, size].join(',')); } catch (e) { /* storage blocked */ } };

  const ICON = {
    pointer: '<path d="M5 3.5 15 10l-4.4 1.1L13.4 16l-2 1.1-2.8-5L5 14.6z"/>',
    hl: '<path d="m11.5 3.5 5 5-6.8 6.8H4.7v-5z"/><path d="m8 8 4 4"/><path d="M3.5 17.5h7"/>'
  };
  const svg = (k) => (ICON[k] ? '<svg viewBox="0 0 20 20" aria-hidden="true">' + ICON[k] + '</svg>' : INK.icon(k));

  let on = false;
  let canvas = null;
  let ctx = null;
  let dpr = 1;
  let bar = null;
  let raf = 0;
  const data = new Map();            // question id -> its saved record { s: [strokes] }
  const asked = new Set();           // ids whose record is being read
  const us = [];                     // undo steps: each [{ id, before, after }] (the strokes before and after)
  const rs = [];
  let lastCard = null;               // the card last written on

  const cards = () => document.querySelectorAll('#qlist .qcard');
  const idOf = (card) => card.id.slice(2);
  const keyOf = (id) => 'wb:' + id;

  // A question's record, if it has been read; otherwise it is read, and the board drawn again then.
  function rec(id) {
    if (data.has(id)) return data.get(id);
    if (!asked.has(id)) {
      asked.add(id);
      INK.load(keyOf(id)).then((d) => { data.set(id, d); asked.delete(id); queue(); paintBar(); });
    }
    return null;
  }
  const got = (id) => (data.has(id) ? Promise.resolve(data.get(id)) : INK.load(keyOf(id)).then((d) => { data.set(id, d); return d; }));

  /* ---------- Undo: the whiteboard is one owner in js/ink.js's list ---------- */
  function apply(step, back) {
    step.forEach((c) => {
      const d = data.get(c.id);
      if (!d) return;
      d.s = (back ? c.before : c.after).slice();
      INK.save(keyOf(c.id));
    });
    queue();
    paintBar();
  }
  const owner = {
    canUndo: () => us.length > 0,
    canRedo: () => rs.length > 0,
    visible: () => on,
    undo() { const s = us.pop(); if (s) { apply(s, true); rs.push(s); } },
    redo() { const s = rs.pop(); if (s) { apply(s, false); us.push(s); } }
  };
  function push(step) { us.push(step); rs.length = 0; }

  /* ---------- Drawing ---------- */
  function drawHL(st, k, c) {
    const p = st.p;
    ctx.save();
    ctx.globalAlpha = c[1];
    ctx.strokeStyle = c[0];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = HL[st.z] * k;
    ctx.beginPath();
    ctx.moveTo(p[0] * k, p[1] * k);
    if (p.length <= 3) ctx.lineTo(p[0] * k + 0.01, p[1] * k);
    for (let i = 3; i < p.length; i += 3) ctx.lineTo(p[i] * k, p[i + 1] * k);
    ctx.stroke();
    ctx.restore();
  }
  // The white paper on screen in a card: question pictures, mark scheme crops and tables, each cut
  // to the column it scrolls in.
  function paperIn(card, out, vh) {
    const seen = new Set();
    card.querySelectorAll('img, .ms-emulated').forEach((n) => {
      const box = n.tagName === 'IMG' ? (n.closest('.ms-crop') || n) : n;
      if (seen.has(box)) return;
      seen.add(box);
      let r = box.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > vh) return;
      const col = box.closest('.qcard.is-split .qcard-notes');
      let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
      if (col) {
        const c = col.getBoundingClientRect();
        x0 = Math.max(x0, c.left); y0 = Math.max(y0, c.top); x1 = Math.min(x1, c.right); y1 = Math.min(y1, c.bottom);
        if (x1 <= x0 || y1 <= y0) return;
      }
      out.push([x0, y0, x1 - x0, y1 - y0]);
    });
  }
  let stroke = null;                 // the stroke being drawn: { pid, type, id, card, st }
  function paint() {
    raf = 0;
    if (!on || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const dark = theme() === 'dark';
    const vh = window.innerHeight;
    const items = [];
    const papers = [];
    for (const card of cards()) {
      const r = card.getBoundingClientRect();
      if (r.top > vh * 2) break;
      if (r.bottom < -vh) continue;
      const id = idOf(card);
      const d = rec(id);
      const all = d ? d.s.slice() : [];
      if (stroke && stroke.id === id) all.push(stroke.st);
      if (!all.length) continue;
      items.push([r, all]);
      if (dark && r.bottom > 0 && r.top < vh) paperIn(card, papers, vh);
    }
    // Highlighting goes under the writing, so it never covers it.
    const pass = (pal, hl) => items.forEach(([r, all]) => {
      const k = r.width / W;
      ctx.setTransform(dpr, 0, 0, dpr, r.left * dpr, r.top * dpr);
      all.forEach((st) => { if (st.h) drawHL(st, k, hl); });
      all.forEach((st) => { if (!st.h) INK.draw(ctx, st, k, pal); });
    });
    pass(INK.palette(), HL_COLOUR[theme()]);
    // Over white paper in dark mode the same writing again, in the colours ink has on paper.
    if (papers.length) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath();
      papers.forEach((p) => ctx.rect(p[0], p[1], p[2], p[3]));
      ctx.clip();
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      pass(INK.paperPalette(), HL_COLOUR.light);
      ctx.restore();
    }
    paintClear();
  }
  function queue() { if (on && !raf) raf = requestAnimationFrame(paint); }
  function fit() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx = canvas.getContext('2d');
    queue();
  }

  /* ---------- Writing ---------- */
  // The card a stroke starting at height y belongs to: the one it is beside, else the nearest.
  function anchor(y) {
    let best = null;
    let gap = Infinity;
    for (const card of cards()) {
      const r = card.getBoundingClientRect();
      const d = y < r.top ? r.top - y : (y > r.bottom ? y - r.bottom : 0);
      if (d < gap) { gap = d; best = card; }
      if (r.top > y) break;
    }
    return best;
  }
  function addPoint(x, y, pr) {
    if (!stroke.card.isConnected) return;
    const r = stroke.card.getBoundingClientRect();
    const k = r.width / W;
    const px = Math.round((x - r.left) / k);
    const py = Math.round((y - r.top) / k);
    const p = stroke.st.p;
    if (p.length && Math.abs(px - p[p.length - 3]) + Math.abs(py - p[p.length - 2]) < 2) return;
    p.push(px, py, Math.round((pr || 0.5) * 100));
  }

  let erasing = null;                // { pid, type, touched: Map id -> strokes before }
  function eraseAt(x, y) {
    const vh = window.innerHeight;
    for (const card of cards()) {
      const r = card.getBoundingClientRect();
      if (r.top > vh * 2) break;
      if (r.bottom < -vh) continue;
      const id = idOf(card);
      const d = data.get(id);
      if (!d || !d.s.length) continue;
      const k = r.width / W;
      const px = (x - r.left) / k;
      const py = (y - r.top) / k;
      const keep = d.s.filter((st) => {
        const p = st.p;
        const reach = ERASE / Math.max(k, 0.3) + (st.h ? HL[st.z] / 2 : PEN[st.z]);
        for (let j = 0; j < p.length; j += 3) {
          if (j + 3 < p.length ? seg(px, py, p[j], p[j + 1], p[j + 3], p[j + 4]) < reach : Math.hypot(px - p[j], py - p[j + 1]) < reach) return false;
        }
        return true;
      });
      if (keep.length !== d.s.length) {
        if (!erasing.touched.has(id)) erasing.touched.set(id, d.s.slice());
        d.s = keep;
        queue();
      }
    }
  }
  function seg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function begin(pid, type, x, y, pr) {
    if (tool === 'eraser') { erasing = { pid: pid, type: type, touched: new Map() }; eraseAt(x, y); return; }
    const card = anchor(y);
    if (!card) return;
    const id = idOf(card);
    rec(id);
    const st = { c: colour, z: size, p: [] };
    if (tool === 'hl') st.h = 1;
    stroke = { pid: pid, type: type, id: id, card: card, st: st };
    addPoint(x, y, pr);
    queue();
  }
  function finish(cancelled) {
    eatAfter = performance.now() + 200;
    if (erasing) {
      const step = [];
      erasing.touched.forEach((before, id) => { step.push({ id: id, before: before, after: data.get(id).s.slice() }); INK.save(keyOf(id)); });
      if (step.length) { push(step); INK.record(owner); }
      erasing = null;
    }
    if (stroke) {
      const s = stroke;
      stroke = null;
      if (!cancelled && s.st.p.length) {
        lastCard = s.card;
        INK.wrote(s.id);
        got(s.id).then((d) => {
          const before = d.s.slice();
          d.s.push(s.st);
          push([{ id: s.id, before: before, after: d.s.slice() }]);
          INK.save(keyOf(s.id));
          INK.record(owner);
          queue();
        });
      }
      queue();
    }
    paintBar();
  }
  // Drops the line being drawn (a second finger, or a stylus after a resting hand); an eraser
  // movement is kept.
  function dropStroke() {
    if (stroke) { stroke = null; queue(); }
    if (erasing) finish(false);
  }
  // Clears the writing on these questions: the whiteboard's, and their answer spaces and paper
  // layers on the page, as one step that Undo brings back.
  function clearCards(list) {
    const ids = list.map(idOf);
    return Promise.all(ids.map(got)).then((ds) => {
      const step = [];
      ds.forEach((d, i) => { if (d.s.length) { step.push({ id: ids[i], before: d.s.slice(), after: [] }); d.s = []; INK.save(keyOf(ids[i])); } });
      const keys = [];
      ids.forEach((id) => keys.push(id, 'pic:' + id));
      return INK.clearKeys(keys).then((owners) => {
        if (step.length) { push(step); owners.push(owner); }
        INK.group(owners);
        queue();
        paintBar();
        return owners.length;
      });
    });
  }
  const anyWriting = () => Array.from(cards()).some((c) => { const d = data.get(idOf(c)); return d && d.s.length; });
  const writingOn = (card) => { const id = idOf(card); const d = data.get(id); return !!(d && d.s.length) || INK.hasInk([id, 'pic:' + id]); };

  // The question Clear works on: the one last written on, else the one with the corner marks,
  // else the one filling most of the screen.
  function currentCard() {
    const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-nav-h')) || 0;
    const bottom = window.innerHeight - (bar ? bar.offsetHeight : 0);
    const seen = (c) => { const r = c.getBoundingClientRect(); return Math.min(r.bottom, bottom) - Math.max(r.top, top); };
    const last = INK.last() && document.getElementById('q-' + INK.last());
    if (last && seen(last) > 40) return last;
    if (lastCard && lastCard.isConnected && seen(lastCard) > 40) return lastCard;
    const cur = document.querySelector('#qlist .qcard.is-current');
    if (cur && seen(cur) > 40) return cur;
    let best = null;
    let most = 0;
    for (const c of cards()) {
      const r = c.getBoundingClientRect();
      if (r.top >= bottom) break;
      const s = seen(c);
      if (s > most) { most = s; best = c; }
    }
    return best;
  }

  // Two fingers (with Finger writes on) scroll what is under them, or the page.
  function scroller(el, dy) {
    for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      if (e.scrollHeight <= e.clientHeight + 1) continue;
      if (!/(auto|scroll)/.test(getComputedStyle(e).overflowY)) continue;
      if (dy > 0 ? e.scrollTop + e.clientHeight < e.scrollHeight - 1 : e.scrollTop > 0) return e;
    }
    return null;
  }
  function scrollBy(el, dy) {
    const s = scroller(el, dy);
    if (s) s.scrollTop += dy; else window.scrollBy(0, dy);
  }
  // A stylus tap on a control works it, as a click would (its touch was held back, so the browser
  // sends no click of its own; if it does, that one is dropped).
  let eat = null;
  let eatAfter = 0;
  function activate(c) {
    if (!c || !c.isConnected) return;
    if (c.matches('input, select, textarea, [contenteditable="true"]')) { c.focus(); return; }
    c.click();
    eat = { el: c, until: performance.now() + 600 };
  }
  function onClick(e) {
    const now = performance.now();
    const t = e.target;
    if (eat && now < eat.until && (t === eat.el || eat.el.contains(t))) { e.preventDefault(); e.stopImmediatePropagation(); eat = null; return; }
    // The click a mouse sends at the end of a stroke does nothing.
    if (now < eatAfter && t instanceof Element && !t.closest(OUTSIDE)) { e.preventDefault(); e.stopImmediatePropagation(); eatAfter = 0; }
  }
  function capture(pid) { try { document.body.setPointerCapture(pid); } catch (err) { /* the pointer has gone */ } }

  const fingers = new Map();         // touch pointer id -> { y, sx, sy, el, pan, moved }
  let press = null;                  // a press on a control that is not yet a tap or a stroke

  function onDown(e) {
    if (!on || tool === 'pointer') return;
    const t = e.target;
    if (!(t instanceof Element) || t.closest(OUTSIDE)) return;
    const type = e.pointerType;
    const surf = t.matches(SURFACE) && tool !== 'hl';
    if (type === 'touch') {
      if (!INK.prefs().finger) { if (!t.closest(CONTROL)) INK.hint(); return; }   // the page scrolls
      if (INK.penDown() || (stroke && stroke.type === 'pen')) { e.preventDefault(); e.stopPropagation(); return; }
      if (surf) return;              // the answer space takes it, with its own finger rules
      const f = { y: e.clientY, sx: e.clientX, sy: e.clientY, el: t, pan: false, moved: false };
      fingers.set(e.pointerId, f);
      if (fingers.size > 1) {
        // A second finger: the stroke started by the first one was the start of a scroll.
        dropStroke();
        press = null;
        fingers.forEach((g) => { g.pan = true; g.moved = true; });
        e.preventDefault();
        return;
      }
    } else {
      if (type === 'pen' && stroke && stroke.type === 'touch') dropStroke();   // the hand got there first
      if (surf) return;
    }
    if (e.button > 0 || stroke || erasing || press) return;
    e.preventDefault();
    e.stopPropagation();
    const ctl = t.closest(CONTROL);
    if (ctl) { press = { pid: e.pointerId, type: type, x: e.clientX, y: e.clientY, pr: e.pressure, ctl: ctl }; return; }
    capture(e.pointerId);
    begin(e.pointerId, type, e.clientX, e.clientY, e.pressure);
  }
  function onMove(e) {
    if (!on) return;
    const f = fingers.get(e.pointerId);
    if (f && f.pan) {
      const dy = (f.y - e.clientY) / Math.max(1, fingers.size);
      if (dy) scrollBy(f.el, dy);
      f.y = e.clientY;
      return;
    }
    if (press && e.pointerId === press.pid) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) <= TAP) return;
      const p = press;
      press = null;
      capture(p.pid);
      begin(p.pid, p.type, p.x, p.y, p.pr);
    }
    const mine = (stroke && e.pointerId === stroke.pid) || (erasing && e.pointerId === erasing.pid);
    if (!mine) return;
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    const list = evs.length ? evs : [e];
    if (erasing) { list.forEach((ev) => eraseAt(ev.clientX, ev.clientY)); return; }
    list.forEach((ev) => addPoint(ev.clientX, ev.clientY, ev.pressure));
    queue();
  }
  function onUp(e) {
    const f = fingers.get(e.pointerId);
    if (f) { fingers.delete(e.pointerId); if (f.pan) return; }
    if (press && e.pointerId === press.pid) {
      const p = press;
      press = null;
      // A mouse or finger tap gets its own click from the browser; a stylus's was held back.
      if (e.type === 'pointerup' && p.type === 'pen') activate(p.ctl);
      return;
    }
    if ((stroke && e.pointerId === stroke.pid) || (erasing && e.pointerId === erasing.pid)) finish(e.type === 'pointercancel');
  }
  // A stylus must not scroll the page while it writes, nor a hand resting while it does.
  function onTouch(e) {
    if (!on || tool === 'pointer' || !e.cancelable) return;
    const t = e.target;
    if (!(t instanceof Element) || t.closest(OUTSIDE)) return;
    INK.holdTouch(e);
  }

  /* ---------- The tool bar ---------- */
  const TOOL_NAME = { pointer: 'Pointer: use the page (B)', pen: 'Pen (B)', hl: 'Highlighter', eraser: 'Eraser: takes out whole strokes' };
  function build() {
    canvas = document.createElement('canvas');
    canvas.className = 'wb-board';
    canvas.setAttribute('aria-hidden', 'true');

    bar = document.createElement('div');
    bar.className = 'wb-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Whiteboard: write anywhere on the screen');
    const b = (attrs, inner, title, aria) => '<button type="button" class="wb-btn"' + attrs + ' title="' + title + '" aria-label="' + (aria || title.replace(/ \(B\)$/, '')) + '">' + inner + '</button>';
    const sep = '<span class="wb-sep" aria-hidden="true"></span>';
    bar.innerHTML =
      '<div class="wb-end">' +
        '<span class="wb-title">Whiteboard</span>' +
        '<button type="button" class="wb-exit" title="Leave Whiteboard mode (F or Escape). Your writing is kept.">' + INK.icon('exit') +
          '<span class="wb-exit-l">Exit whiteboard</span><span class="wb-exit-s" aria-hidden="true">Exit</span></button>' +
        // The unit's formula sheet, data booklet or periodic table (js/formulae.js names it and
        // hides it for Biology, whose exams give none), as the Formula sheet button does below the
        // questions when the whiteboard is off.
        '<button type="button" class="wb-fx" aria-controls="formula" aria-expanded="false" aria-pressed="false" hidden>' +
          '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5h7.5l3 3v12H5z"/><path d="M12.5 2.5v3h3M8 9.5h1.6l1.4 4.5 1.5-6.5H14M7.5 15.5h2"/></svg>' +
          '<span class="wb-fx-t">Formula sheet</span></button>' +
        INK.fingerTick('wb-finger') +
      '</div>' +
      '<div class="wb-tools">' +
        '<div class="wb-group">' +
          b(' data-tool="pointer"', svg('pointer'), TOOL_NAME.pointer) +
          b(' data-tool="pen"', svg('pen'), TOOL_NAME.pen) +
          b(' data-tool="hl"', svg('hl'), TOOL_NAME.hl) +
          b(' data-tool="eraser"', svg('eraser'), TOOL_NAME.eraser, 'Eraser') +
        '</div>' + sep + '<div class="wb-group">' +
          b(' data-colour="ink"', '<i></i>', 'Ink', 'Ink colour') +
          b(' data-colour="blue"', '<i></i>', 'Blue') +
          b(' data-colour="red"', '<i></i>', 'Red') +
        '</div>' + sep + '<div class="wb-group wb-sizes">' +
          b(' data-size="0"', '<i></i>', 'Fine', 'Fine line') +
          b(' data-size="1"', '<i></i>', 'Medium', 'Medium line') +
          b(' data-size="2"', '<i></i>', 'Thick', 'Thick line') +
          b(' data-cycle data-z="0"', '<i></i>', 'Line size: fine. Press for the next size', 'Line size: fine') +
        '</div>' + sep + '<div class="wb-group">' +
          b(' data-wb="undo"', svg('undo'), 'Undo the last change (Ctrl+Z)', 'Undo') +
          b(' data-wb="redo"', svg('redo'), 'Redo (Ctrl+Y)', 'Redo') +
          b(' data-wb="clear"', svg('clear'), 'Clear the writing on this question (Undo brings it back)', 'Clear this question') +
          '<button type="button" class="wb-btn wb-all" data-wb="all" title="Clear the writing on every question here (asks first)" aria-label="Clear all"><span class="wb-all-l">Clear all</span><span class="wb-all-s" aria-hidden="true">All</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="wb-ask" role="group" aria-label="Clear all" hidden>' +
        '<p class="wb-ask-t"></p>' +
        '<button type="button" class="wb-ask-btn is-yes" data-ask="yes">Clear all</button>' +
        '<button type="button" class="wb-ask-btn" data-ask="no">Keep it</button>' +
      '</div>';
    bar.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.classList.contains('wb-exit')) { const f = document.getElementById('focus-btn'); if (f) f.click(); return; }
      if (t.classList.contains('wb-fx')) { if (window.IALQB_FORMULA) window.IALQB_FORMULA.toggle(); return; }
      if (t.classList.contains('ink-finger')) { INK.setFinger(!INK.prefs().finger); return; }
      if (t.dataset.ask === 'yes') { const list = Array.from(cards()); ask(false); clearCards(list); return; }
      if (t.dataset.ask === 'no') { ask(false); return; }
      if (t.dataset.tool) setTool(t.dataset.tool);
      else if (t.dataset.colour) { colour = t.dataset.colour; if (tool !== 'pen') setTool('pen'); }
      else if (t.dataset.size) { size = +t.dataset.size; if (tool === 'pointer' || tool === 'eraser') setTool('pen'); }
      else if (t.dataset.cycle != null) { size = (size + 1) % 3; if (tool === 'pointer' || tool === 'eraser') setTool('pen'); }
      else if (t.dataset.wb === 'undo') INK.undo();
      else if (t.dataset.wb === 'redo') INK.redo();
      else if (t.dataset.wb === 'clear') { const c = currentCard(); if (c) clearCards([c]); }
      else if (t.dataset.wb === 'all') ask(true);
      remember();
      paintBar();
    });
  }
  // Clear all asks first, in the bar itself.
  function ask(show) {
    if (!bar) return;
    const box = bar.querySelector('.wb-ask');
    if (show) {
      const n = cards().length;
      box.querySelector('.wb-ask-t').textContent = 'Clear the writing on all ' + n + (n === 1 ? ' question' : ' questions') + ' here? Undo brings it back.';
    }
    box.hidden = !show;
    bar.classList.toggle('is-asking', show);
    if (show) box.querySelector('[data-ask="no"]').focus();
    else if (bar.contains(document.activeElement)) { const a = bar.querySelector('[data-wb="all"]'); if (a) a.focus(); }
  }
  const asking = () => !!(bar && bar.classList.contains('is-asking'));
  function setTool(t) {
    if (stroke || erasing) finish(false);
    press = null;
    tool = t;
    if (t !== 'pointer') lastWrite = t;
    paintBody();
    remember();
    paintBar();
  }
  function paintBody() {
    const b = document.body.classList;
    b.toggle('wb-write', on && tool !== 'pointer');
    b.toggle('wb-erase', on && tool === 'eraser');
  }
  function paintClear() {
    if (!bar) return;
    const c = currentCard();
    bar.querySelector('[data-wb="clear"]').disabled = !c || !writingOn(c);
  }
  function paintBar() {
    if (!bar) return;
    INK.paintTools(bar, { tool: tool, colour: colour, size: size });
    bar.querySelector('[data-wb="undo"]').disabled = !INK.canUndo();
    bar.querySelector('[data-wb="redo"]').disabled = !INK.canRedo();
    bar.querySelector('[data-wb="all"]').disabled = !anyWriting() && !Array.from(cards()).some(writingOn);
    paintClear();
  }

  /* ---------- Keys ---------- */
  function onKey(e) {
    if (!on || e.altKey) return;
    if (e.key === 'Escape' && asking()) { e.preventDefault(); e.stopPropagation(); ask(false); return; }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('dialog[open]')) return;
    if ((e.key || '').toLowerCase() === 'b' && !e.shiftKey && keysOn()) { e.preventDefault(); setTool(tool === 'pointer' ? lastWrite : 'pointer'); }
  }

  // The answer spaces and paper layers use this bar's pen while the whiteboard is on.
  INK.drive(() => (on ? { tool: tool === 'eraser' ? 'eraser' : 'pen', colour: colour, size: size } : null));
  INK.on((what, key) => {
    if (what === 'prefs' && key === 'ialqb_ink_color') { colour = INK.prefs().colour; remember(); }
    paintBar();
  });

  /* ---------- On and off ---------- */
  let ro = null;
  let mo = null;
  const onScroll = () => queue();
  const lift = () => { if (bar) document.body.style.setProperty('--wb-h', bar.offsetHeight + 'px'); };
  function show(v) {
    v = !!v;
    if (v === on) return;
    on = v;
    if (on) {
      if (!canvas) build();
      bar.classList.toggle('is-calm', calm());
      ask(false);
      document.body.append(canvas, bar);
      document.body.classList.add('tb-board');
      if (window.IALQB_FORMULA && window.IALQB_FORMULA.paint) window.IALQB_FORMULA.paint();   // names the formula sheet button
      paintBody();
      lift();
      fit();
      document.addEventListener('scroll', onScroll, { capture: true, passive: true });
      window.addEventListener('resize', fit);
      document.addEventListener('keydown', onKey, true);
      document.addEventListener('pointerdown', onDown, true);
      document.addEventListener('pointermove', onMove, true);
      document.addEventListener('pointerup', onUp, true);
      document.addEventListener('pointercancel', onUp, true);
      document.addEventListener('touchstart', onTouch, { capture: true, passive: false });
      document.addEventListener('touchmove', onTouch, { capture: true, passive: false });
      window.addEventListener('click', onClick, true);
      const list = document.getElementById('qlist');
      if ('ResizeObserver' in window) {
        // Back to top and the notifications stay above the bar (css/ink.css).
        ro = new ResizeObserver(() => { lift(); queue(); });
        if (list) ro.observe(list);
        ro.observe(bar);
      }
      if (list && 'MutationObserver' in window) { mo = new MutationObserver(() => { queue(); paintBar(); }); mo.observe(list, { childList: true }); }
      paintBar();
    } else {
      if (stroke || erasing) finish(false);
      press = null;
      fingers.clear();
      const kept = anyWriting();
      if (canvas) canvas.remove();
      if (bar) bar.remove();
      document.body.classList.remove('tb-board');
      document.body.style.removeProperty('--wb-h');
      paintBody();
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', fit);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', onUp, true);
      document.removeEventListener('touchstart', onTouch, { capture: true });
      document.removeEventListener('touchmove', onTouch, { capture: true });
      setTimeout(() => { if (!on) window.removeEventListener('click', onClick, true); }, 400);
      if (ro) { ro.disconnect(); ro = null; }
      if (mo) { mo.disconnect(); mo = null; }
      if (kept && window.CTL) window.CTL.toast('Whiteboard', 'Your whiteboard writing is kept.', 'It shows again in Whiteboard mode.', 'check');
    }
  }
  if (window.IALQB_THEME) window.IALQB_THEME.onChange(() => queue());

  window.IALQB_BOARD = { show: show, isOn: () => on };
})();
