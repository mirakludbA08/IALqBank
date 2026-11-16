/* IAL Prep, old design (og/): the newer site's js/board.js, unchanged; its look is in og/css/topicbank.css.
   IAL Prep — the whiteboard of the question bank's Whiteboard mode: write, draw or highlight
   anywhere on the screen, over the questions, their mark schemes and the margins beside them.
   js/topicbank.js calls window.IALQB_BOARD.show(true) as Whiteboard mode starts and show(false) as it
   ends; js/ink.js (the answer spaces) lends it its drawing, saving and stylus test.

   - The tools are on a bar at the foot of the screen: the pointer (use the page as usual), pen,
     highlighter, eraser (takes out whole strokes), three colours, three sizes, undo, redo and clear.
     B switches between the pen and the pointer; Ctrl+Z undoes and Ctrl+Y (or Ctrl+Shift+Z) redoes.
   - With a writing tool a tap or click on a button, link or the mark scheme cover still works it,
     and a stroke dragged across one writes. Writing that starts on an answer space goes into the
     answer space, with its own tools.
   - A stylus writes and a finger scrolls and taps; without a stylus one finger writes and two scroll,
     as in the answer spaces. The mouse wheel scrolls.
   - Each stroke belongs to the question it was started beside and moves with it: its points are kept
     against that question's card (1000 units = the card's width), and saved in this browser with
     the answer spaces (IndexedDB 'ialqb-ink', key 'wb:' + the question's id). The writing shows only
     in Whiteboard mode. */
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
  const KEY = 'ialqb_wb';
  const theme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let tool = 'pen';
  let colour = 'ink';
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
  const undo = [];                   // each step: [{ id, before, after }] (the strokes before and after)
  const redo = [];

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

  /* ---------- Drawing ---------- */
  function drawHL(st, k) {
    const p = st.p;
    const c = HL_COLOUR[theme()];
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
  let stroke = null;                 // the stroke being drawn: { pid, id, card, st }
  function paint() {
    raf = 0;
    if (!on || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pal = INK.palette();
    const dark = theme() === 'dark';
    const vh = window.innerHeight;
    for (const card of cards()) {
      const r = card.getBoundingClientRect();
      if (r.top > vh * 2) break;
      if (r.bottom < -vh) continue;
      const id = idOf(card);
      const d = rec(id);
      const all = d ? d.s.slice() : [];
      if (stroke && stroke.id === id) all.push(stroke.st);
      if (!all.length) continue;
      const k = r.width / W;
      ctx.setTransform(dpr, 0, 0, dpr, r.left * dpr, r.top * dpr);
      // Highlighting goes under the writing, so it never covers it. In dark mode the light ink has a
      // dark edge, so it shows on the white question pictures as well as on the dark page.
      all.forEach((st) => { if (st.h) drawHL(st, k); });
      if (dark) { ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'; ctx.shadowBlur = 2.5 * dpr; }
      all.forEach((st) => { if (!st.h) INK.draw(ctx, st, k, pal); });
      ctx.shadowBlur = 0;
    }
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
  // The element under the board at a point.
  function under(x, y) {
    canvas.style.pointerEvents = 'none';
    const el = document.elementFromPoint(x, y);
    canvas.style.pointerEvents = '';
    return el;
  }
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

  let erasing = null;                // { pid, touched: Map id -> strokes before }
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

  function begin(pid, x, y, pr) {
    if (tool === 'eraser') { erasing = { pid: pid, touched: new Map() }; eraseAt(x, y); return; }
    const card = anchor(y);
    if (!card) return;
    const id = idOf(card);
    rec(id);
    const st = { c: colour, z: size, p: [] };
    if (tool === 'hl') st.h = 1;
    stroke = { pid: pid, id: id, card: card, st: st };
    addPoint(x, y, pr);
    queue();
  }
  function finish(cancelled) {
    if (erasing) {
      const step = [];
      erasing.touched.forEach((before, id) => { step.push({ id: id, before: before, after: data.get(id).s.slice() }); INK.save(keyOf(id)); });
      if (step.length) { undo.push(step); redo.length = 0; }
      erasing = null;
    }
    if (stroke) {
      const s = stroke;
      stroke = null;
      if (!cancelled && s.st.p.length) {
        got(s.id).then((d) => {
          const before = d.s.slice();
          d.s.push(s.st);
          undo.push([{ id: s.id, before: before, after: d.s.slice() }]);
          redo.length = 0;
          INK.save(keyOf(s.id));
          queue();
          paintBar();
        });
      }
      queue();
    }
    paintBar();
  }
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
  function doUndo() { if (undo.length) { const s = undo.pop(); apply(s, true); redo.push(s); } }
  function doRedo() { if (redo.length) { const s = redo.pop(); apply(s, false); undo.push(s); } }
  // Takes the writing off every question in the list (Undo brings it back).
  function clearAll() {
    const ids = Array.from(cards(), idOf);
    Promise.all(ids.map(got)).then((ds) => {
      const step = [];
      ds.forEach((d, i) => { if (d.s.length) { step.push({ id: ids[i], before: d.s.slice(), after: [] }); d.s = []; INK.save(keyOf(ids[i])); } });
      if (step.length) { undo.push(step); redo.length = 0; }
      queue();
      paintBar();
    });
  }
  const anyWriting = () => Array.from(cards()).some((c) => { const d = data.get(idOf(c)); return d && d.s.length; });

  // A finger (with a stylus about, or two fingers) scrolls what is under it, or the page.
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
  // A tap on a control works it, as a click would.
  function activate(c) {
    if (!c || !c.isConnected) return;
    if (c.matches('input, select, textarea, [contenteditable="true"]')) { c.focus(); return; }
    c.click();
  }

  const fingers = new Map();         // touch pointer id -> { x, y, sx, sy, el, pan, moved }
  let press = null;                  // a press on a control that is not yet a tap or a stroke

  function onDown(e) {
    if (e.pointerType === 'pen') INK.pen(true);
    const el = under(e.clientX, e.clientY);
    // On an answer space the answer space takes the stroke (and its own finger scrolling).
    if (el && el.matches && el.matches('.ink-page canvas')) {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has gone */ }
      el.dispatchEvent(new PointerEvent('pointerdown', e));
      return;
    }
    if (e.pointerType === 'touch') {
      const f = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, el: el, pan: false, moved: false };
      fingers.set(e.pointerId, f);
      if (INK.pen() || fingers.size > 1) {
        if (fingers.size > 1) {
          // A second finger: the stroke started by the first one was the start of a scroll.
          if (stroke) { stroke = null; queue(); }
          if (erasing) finish(true);
          press = null;
          fingers.forEach((g) => { g.pan = true; g.moved = true; });
        }
        f.pan = true;
        e.preventDefault();
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (e.button > 0 || stroke || erasing || press) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const ctl = el && el.closest && el.closest(CONTROL);
    if (ctl) { press = { pid: e.pointerId, x: e.clientX, y: e.clientY, pr: e.pressure, ctl: ctl }; return; }
    begin(e.pointerId, e.clientX, e.clientY, e.pressure);
  }
  function onMove(e) {
    const f = fingers.get(e.pointerId);
    if (f && f.pan) {
      const dy = (f.y - e.clientY) / Math.max(1, fingers.size);
      if (Math.hypot(e.clientX - f.sx, e.clientY - f.sy) > TAP) f.moved = true;
      if (f.moved && dy) scrollBy(f.el, dy);
      f.x = e.clientX;
      f.y = e.clientY;
      return;
    }
    if (press && e.pointerId === press.pid) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) <= TAP) return;
      const p = press;
      press = null;
      begin(p.pid, p.x, p.y, p.pr);
    }
    if (e.pointerType === 'mouse' && !e.buttons && !stroke && !erasing) { hover(e.clientX, e.clientY); return; }
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    const list = evs.length ? evs : [e];
    if (erasing && e.pointerId === erasing.pid) { list.forEach((ev) => eraseAt(ev.clientX, ev.clientY)); return; }
    if (stroke && e.pointerId === stroke.pid) { list.forEach((ev) => addPoint(ev.clientX, ev.clientY, ev.pressure)); queue(); }
  }
  function onUp(e) {
    const f = fingers.get(e.pointerId);
    if (f) {
      fingers.delete(e.pointerId);
      if (f.pan) {
        if (!f.moved && e.type === 'pointerup' && !fingers.size) activate(f.el && f.el.closest && f.el.closest(CONTROL));
        return;
      }
    }
    if (press && e.pointerId === press.pid) {
      const c = press.ctl;
      press = null;
      if (e.type === 'pointerup') activate(c);
      return;
    }
    if ((stroke && e.pointerId === stroke.pid) || (erasing && e.pointerId === erasing.pid)) finish(e.type === 'pointercancel');
  }
  // Over a control the mouse shows a hand, as it would on the page.
  let hoverRaf = 0;
  function hover(x, y) {
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      const el = under(x, y);
      canvas.classList.toggle('is-over-control', !!(el && el.closest && el.closest(CONTROL)));
    });
  }
  // The wheel scrolls what is under the pointer (a mark scheme held beside its question, say).
  function onWheel(e) {
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
    const s = scroller(under(e.clientX, e.clientY), dy);
    if (s) { e.preventDefault(); s.scrollTop += dy; }
  }

  /* ---------- The tool bar ---------- */
  const TOOL_NAME = { pointer: 'Pointer: use the page (B)', pen: 'Pen (B)', hl: 'Highlighter', eraser: 'Eraser: takes out whole strokes' };
  function build() {
    canvas = document.createElement('canvas');
    canvas.className = 'wb-board';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('lostpointercapture', (e) => {
      if (press && e.pointerId === press.pid) press = null;
      fingers.delete(e.pointerId);
      if ((stroke && e.pointerId === stroke.pid) || (erasing && e.pointerId === erasing.pid)) finish(false);
    });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    bar = document.createElement('div');
    bar.className = 'wb-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Whiteboard: write anywhere on the screen');
    const b = (attrs, inner, title) => '<button type="button" class="wb-btn"' + attrs + ' title="' + title + '" aria-label="' + title.replace(/ \(B\)$/, '') + '">' + inner + '</button>';
    bar.innerHTML =
      '<span class="wb-title">Whiteboard</span>' +
      '<div class="wb-group">' +
        b(' data-tool="pointer"', svg('pointer'), TOOL_NAME.pointer) +
        b(' data-tool="pen"', svg('pen'), TOOL_NAME.pen) +
        b(' data-tool="hl"', svg('hl'), TOOL_NAME.hl) +
        b(' data-tool="eraser"', svg('eraser'), TOOL_NAME.eraser) +
      '</div><span class="wb-sep" aria-hidden="true"></span><div class="wb-group">' +
        b(' data-colour="ink"', '<i></i>', 'Ink') +
        b(' data-colour="blue"', '<i></i>', 'Blue') +
        b(' data-colour="red"', '<i></i>', 'Red') +
      '</div><span class="wb-sep" aria-hidden="true"></span><div class="wb-group">' +
        b(' data-size="0"', '<i></i>', 'Fine') +
        b(' data-size="1"', '<i></i>', 'Medium') +
        b(' data-size="2"', '<i></i>', 'Thick') +
      '</div><span class="wb-sep" aria-hidden="true"></span><div class="wb-group">' +
        b(' data-wb="undo"', svg('undo'), 'Undo (Ctrl+Z)') +
        b(' data-wb="redo"', svg('redo'), 'Redo (Ctrl+Y)') +
        b(' data-wb="clear"', svg('clear'), 'Clear the writing on these questions (Undo brings it back)') +
      '</div>';
    bar.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.tool) setTool(t.dataset.tool);
      else if (t.dataset.colour) { colour = t.dataset.colour; if (tool !== 'pen') setTool('pen'); }
      else if (t.dataset.size) { size = +t.dataset.size; if (tool === 'pointer' || tool === 'eraser') setTool('pen'); }
      else if (t.dataset.wb === 'undo') doUndo();
      else if (t.dataset.wb === 'redo') doRedo();
      else if (t.dataset.wb === 'clear') clearAll();
      remember();
      paintBar();
    });
  }
  function setTool(t) {
    if (stroke || erasing) finish(false);
    press = null;
    tool = t;
    if (t !== 'pointer') lastWrite = t;
    if (canvas) canvas.classList.toggle('is-pointer', t === 'pointer');
    if (canvas) canvas.classList.toggle('is-eraser', t === 'eraser');
    remember();
    paintBar();
  }
  function paintBar() {
    if (!bar) return;
    bar.querySelectorAll('[data-tool]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.tool === tool)));
    bar.querySelectorAll('[data-colour]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.colour === colour)));
    bar.querySelectorAll('[data-size]').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.size === size)));
    bar.querySelector('[data-wb="undo"]').disabled = !undo.length;
    bar.querySelector('[data-wb="redo"]').disabled = !redo.length;
    bar.querySelector('[data-wb="clear"]').disabled = !anyWriting();
  }

  /* ---------- Keys ---------- */
  function onKey(e) {
    if (!on || e.defaultPrevented || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); }
      return;
    }
    if (k === 'b' && !e.shiftKey) { e.preventDefault(); setTool(tool === 'pointer' ? lastWrite : 'pointer'); }
  }

  /* ---------- On and off ---------- */
  let ro = null;
  let mo = null;
  const onScroll = () => queue();
  function show(v) {
    v = !!v;
    if (v === on) return;
    on = v;
    if (on) {
      if (!canvas) build();
      canvas.classList.toggle('is-pointer', tool === 'pointer');
      canvas.classList.toggle('is-eraser', tool === 'eraser');
      bar.classList.toggle('is-calm', calm());
      document.body.append(canvas, bar);
      document.body.classList.add('tb-board');
      fit();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', fit);
      document.addEventListener('keydown', onKey);
      const list = document.getElementById('qlist');
      if ('ResizeObserver' in window) {
        ro = new ResizeObserver(() => {
          // Back to top and the notifications stay above the bar (css/topicbank.css, narrow screens).
          document.body.style.setProperty('--wb-h', bar.offsetHeight + 'px');
          queue();
        });
        if (list) ro.observe(list);
        ro.observe(bar);
      }
      if (list && 'MutationObserver' in window) { mo = new MutationObserver(() => { queue(); paintBar(); }); mo.observe(list, { childList: true }); }
      paintBar();
    } else {
      if (stroke || erasing) finish(false);
      press = null;
      fingers.clear();
      if (canvas) canvas.remove();
      if (bar) bar.remove();
      document.body.classList.remove('tb-board');
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', fit);
      document.removeEventListener('keydown', onKey);
      if (ro) { ro.disconnect(); ro = null; }
      if (mo) { mo.disconnect(); mo = null; }
    }
  }
  if (window.IALQB_THEME) window.IALQB_THEME.onChange(() => queue());

  window.IALQB_BOARD = { show: show, isOn: () => on };
})();
