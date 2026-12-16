/* IAL Prep — the moving parts of the site's look (css/control.css), shared by every page.
   window.CTL:
     typeIn(node, text, delay)        new words type in behind a cursor
     toast(label, title, sub, icon)   a notification at the top right (bottom on phones)
     placeInk(tablist, flash)         moves a tab list's filled block under its selected tab
     seal(subject)                    draws the subject's seal behind the page
     leave(dir) / enter()             the slide out and in of a change of subject inside a page
   Each page also gets its seal and a Back to top button, and the blocks it marks .ctl-in draw in
   as it comes up: on the first page of a visit only (js/theme.js), as do titles typed in then.
   Load with defer on every page. */
(function () {
  'use strict';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const SUBJECTS = ['physics', 'chemistry', 'biology', 'maths', 'it', 'it-edexcel', 'cs'];
  const SEAL = {
    physics: 'IAL PREP · PHYSICS · UNITS 1 TO 6 · WPH11 TO WPH16 · ',
    chemistry: 'IAL PREP · CHEMISTRY · UNITS 1 TO 6 · WCH11 TO WCH16 · ',
    biology: 'IAL PREP · BIOLOGY · UNITS 1 TO 6 · WBI11 TO WBI16 · ',
    maths: 'IAL PREP · MATHS · PURE, MECHANICS, STATISTICS, DECISION · ',
    it: 'IAL PREP · INFORMATION TECHNOLOGY · CAMBRIDGE 9626 · PAPERS 1 TO 4 · ',
    'it-edexcel': 'IAL PREP · INFORMATION TECHNOLOGY · EDEXCEL · UNITS 1 TO 4 · WIT11 TO WIT14 · ',
    cs: 'IAL PREP · COMPUTER SCIENCE · CAMBRIDGE 9618 · PAPERS 1 TO 4 · ',
    home: 'IAL PREP · EDEXCEL INTERNATIONAL AS AND A LEVEL · '
  };
  const ICON = {
    check: '<path d="m4.5 10.5 3.5 3.5 7.5-8"/>',
    clock: '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.5 1.5"/>',
    down: '<path d="M10 3.5v9m0 0-3.5-3.5M10 12.5l3.5-3.5M4.5 16h11"/>',
    info: '<circle cx="10" cy="10" r="6.5"/><path d="M10 9v4.5M10 6.5v.5"/>'
  };

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- New words type in ----------
     The full text sits in a hidden copy for screen readers; the letters not yet typed keep their
     place, so nothing below moves. */
  const typing = new WeakMap();
  // CRAZY mode (the old design, js/theme.js): no seal, no entrance, nothing typed in; the notes, the
  // Back to top button and the light/dark switch are the old design's round button and white card.
  const OG = window.IALQB_OG === true;
  // The entrance plays once a visit (js/theme.js): on a later page a title typed in as the page
  // comes up just shows. Words typed in after the reader has done something still type.
  const entrance = window.IALQB_ENTRANCE !== false && !OG;
  let acted = false;
  const act = () => { acted = true; };
  ['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, act, { capture: true, passive: true, once: true }));
  function typeIn(node, text, delay) {
    if (!node) return;
    const old = typing.get(node);
    if (old) { cancelAnimationFrame(old.raf); clearTimeout(old.t); }
    node.textContent = text;
    if (reduce.matches || !text || OG) return;
    if (!entrance && !acted && node.closest && node.closest('h1')) return;
    // zizi mode (js/zizi.js): titles get a marker sweep instead of typing in.
    if (document.documentElement.hasAttribute('data-zizi') && node.closest && node.closest('h1')) return;
    const sr = el('span', 'ctl-sr', text);
    const vis = el('span', 'ctl-typing');
    vis.setAttribute('aria-hidden', 'true');
    const done = el('span', 'ctl-typed');
    const rest = el('span', 'ctl-ghost', text);
    vis.append(done, rest);
    node.textContent = '';
    node.append(sr, vis);
    const per = Math.max(9, Math.min(30, 480 / text.length));
    const start = performance.now() + (delay || 0);
    const job = { raf: 0, t: 0 };
    typing.set(node, job);
    let shown = -1;
    const tick = (now) => {
      const n = Math.max(0, Math.min(text.length, Math.floor((now - start) / per)));
      if (n !== shown) { shown = n; done.textContent = text.slice(0, n); rest.textContent = text.slice(n); }
      if (n < text.length) { job.raf = requestAnimationFrame(tick); return; }
      // The cursor stays a moment at the end of the line, then the plain text takes its place.
      job.t = setTimeout(() => { if (node.contains(vis)) node.textContent = text; }, 420);
    };
    job.raf = requestAnimationFrame(tick);
  }

  /* ---------- Notifications ---------- */
  let host = null;
  let ogTimer = 0;
  // The old design's note: a white card at the bottom left, its label in bold over the rest.
  function ogToast(label, title, sub) {
    if (!host) {
      host = el('div', 'og-toasts');
      host.setAttribute('role', 'status');
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    const t = el('div', 'og-toast');
    t.appendChild(el('strong', null, label));
    if (title) t.appendChild(el('span', null, title));
    if (sub) t.appendChild(el('small', null, sub));
    host.replaceChildren(t);
    requestAnimationFrame(() => t.classList.add('is-on'));
    clearTimeout(ogTimer);
    ogTimer = setTimeout(() => {
      t.classList.remove('is-on');
      setTimeout(() => t.remove(), reduce.matches ? 0 : 250);
    }, 3200);
  }
  function toast(label, title, sub, icon) {
    if (OG) { ogToast(label, title, sub); return; }
    if (!host) {
      host = el('div', 'ctl-toasts');
      host.setAttribute('role', 'status');
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    const t = el('div', 'ctl-toast');
    const ic = el('span', 'ctl-toast-ic');
    ic.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true">' + (ICON[icon] || ICON.check) + '</svg>';
    const lb = el('p', 'ctl-label');
    const tt = el('p', 'ctl-toast-t');
    t.append(ic, lb, tt, el('p', 'ctl-toast-s', sub || ''));
    Array.from(host.children).slice(0, -1).forEach((o) => o.remove());
    host.appendChild(t);
    typeIn(lb, label);
    typeIn(tt, title, 140);
    setTimeout(() => { t.classList.add('is-out'); setTimeout(() => t.remove(), 220); }, 2600);
  }

  /* ---------- Tabs ---------- */
  function placeInk(list, flash) {
    if (!list) return;
    const ink = list.querySelector(':scope > .ctl-ink');
    const on = list.querySelector('[aria-selected="true"], [aria-current="page"], [aria-pressed="true"]');
    if (!ink) return;
    if (!on) { ink.style.width = '0px'; return; }
    ink.style.width = on.offsetWidth + 'px';
    ink.style.transform = 'translateX(' + on.offsetLeft + 'px)';
    if (flash && !reduce.matches) {
      ink.classList.remove('is-flash');
      void ink.offsetWidth;
      ink.classList.add('is-flash');
    }
  }

  /* ---------- The seal behind the page ---------- */
  let sealTurn = 0;
  let sealHost = null;
  function glyph(s) {
    const pts = (f, a, b, n) => {
      let d = '';
      for (let i = 0; i <= n; i++) { const p = f(a + (b - a) * i / n); d += (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); }
      return d;
    };
    if (s === 'physics') {
      return '<path d="M300,500H700" stroke-width="2.5"/><path d="M500,330V670" stroke-width="2.5"/>' +
        '<path d="' + pts((x) => [x, 500 - 120 * Math.sin((x - 300) / 400 * Math.PI * 3)], 300, 700, 120) + '"/>' +
        '<path d="' + pts((x) => [x, 500 - 60 * Math.sin((x - 300) / 400 * Math.PI * 3 + 1.1)], 300, 700, 120) + '" stroke-width="3"/>';
    }
    if (s === 'chemistry') {
      let h = '';
      for (let i = 0; i < 6; i++) { const a = (60 * i - 90) * Math.PI / 180; h += (i ? 'L' : 'M') + (500 + 190 * Math.cos(a)).toFixed(1) + ',' + (500 + 190 * Math.sin(a)).toFixed(1); }
      return '<path d="' + h + 'Z"/><circle cx="500" cy="500" r="112" stroke-width="4"/>' +
        '<path d="M500,310V250M664.5,405L716,375M664.5,595L716,625" stroke-width="4"/>';
    }
    if (s === 'biology') {
      const w = (y) => 95 * Math.sin((y - 290) / 420 * Math.PI * 2.5);
      let rungs = '';
      for (let i = 1; i < 14; i++) { const y = 290 + i * 30; const x = w(y); if (Math.abs(x) > 18) rungs += 'M' + (500 - x).toFixed(1) + ',' + y + 'L' + (500 + x).toFixed(1) + ',' + y; }
      return '<path d="' + pts((y) => [500 + w(y), y], 290, 710, 120) + '"/><path d="' + pts((y) => [500 - w(y), y], 290, 710, 120) + '"/>' +
        '<path d="' + rungs + '" stroke-width="3"/>';
    }
    if (s === 'maths') {
      return '<path d="M300,620H700M340,700V300" stroke-width="2.5"/>' +
        '<path d="' + pts((x) => [x, 620 - 0.0042 * Math.pow(x - 340, 2) * 1.15], 340, 650, 80) + '"/>' +
        '<path d="M420,640L680,370" stroke-width="3"/><circle cx="560" cy="511" r="9" fill="currentColor" stroke="none"/>';
    }
    if (s === 'cs') {
      // A chip with its pins.
      return '<rect x="390" y="390" width="220" height="220"/>' +
        '<path d="M445,390V325M500,390V325M555,390V325M445,610V675M500,610V675M555,610V675M390,445H325M390,500H325M390,555H325M610,445H675M610,500H675M610,555H675"/>';
    }
    if (s === 'it' || s === 'it-edexcel') {
      // Code brackets with a slash between them.
      return '<path d="M430,360L300,500L430,640"/><path d="M570,360L700,500L570,640"/>' +
        '<path d="M545,330L455,670" stroke-width="4"/>';
    }
    // The home page: the four subjects' marks in a square.
    return '<g transform="translate(-95,-95) scale(0.62) translate(306,306)" stroke-width="9">' + glyph('physics') + '</g>' +
      '<g transform="translate(95,-95) scale(0.62) translate(306,306)" stroke-width="9">' + glyph('chemistry') + '</g>' +
      '<g transform="translate(-95,95) scale(0.62) translate(306,306)" stroke-width="9">' + glyph('biology') + '</g>' +
      '<g transform="translate(95,95) scale(0.62) translate(306,306)" stroke-width="9">' + glyph('maths') + '</g>';
  }
  let sealNow = null;
  function seal(subject) {
    if (OG) return;                            // CRAZY mode has no seal
    const s = SEAL[subject] ? subject : 'home';
    if (sealHost && s === sealNow) return;     // already this subject's seal
    sealNow = s;
    if (!sealHost) {
      sealHost = el('div', 'ctl-seal');
      sealHost.setAttribute('aria-hidden', 'true');
      sealHost.innerHTML = '<svg viewBox="0 0 1000 1000" focusable="false"></svg>';
      document.body.prepend(sealHost);
    }
    const c = 500;
    let g = '<circle cx="500" cy="500" r="486" stroke-width="3"/><circle cx="500" cy="500" r="470" stroke-width="1.2"/>';
    g += '<defs><path id="ctl-seal-ring" d="M500,500 m-428,0 a428,428 0 1,1 856,0 a428,428 0 1,1 -856,0"/></defs>';
    const ring = SEAL[s].repeat(4);
    g += '<text><textPath href="#ctl-seal-ring" textLength="2680" lengthAdjust="spacing">' + ring.slice(0, Math.round(ring.length / 2.05)) + '</textPath></text>';
    for (let i = 0; i < 120; i++) {
      const a = (i * 3) * Math.PI / 180;
      const r1 = i % 10 === 0 ? 352 : 372;
      g += '<line x1="' + (c + r1 * Math.cos(a)).toFixed(1) + '" y1="' + (c + r1 * Math.sin(a)).toFixed(1) + '" x2="' + (c + 392 * Math.cos(a)).toFixed(1) + '" y2="' + (c + 392 * Math.sin(a)).toFixed(1) + '" stroke-width="' + (i % 10 === 0 ? 3 : 1.4) + '"/>';
    }
    g += '<circle cx="500" cy="500" r="336" stroke-width="1.2"/><circle cx="500" cy="500" r="262" stroke-width="5"/>';
    g += '<g stroke-width="7" stroke-linecap="square">' + glyph(s) + '</g>';
    const svg = sealHost.firstChild;
    svg.innerHTML = g;
    sealTurn += 40;
    svg.style.transform = 'rotate(' + sealTurn + 'deg)';
  }

  /* ---------- A change of subject inside a page ----------
     leave(dir) slides the page's .ctl-shift blocks out (toward the tab left behind: dir 1 when the
     new tab is to the right) and resolves when they are gone; enter() brings them back in. */
  let enterT = 0;
  function leave(dir) {
    const body = document.body;
    body.style.setProperty('--dir', dir < 0 ? -1 : 1);
    body.classList.remove('is-entering');
    body.classList.add('is-leaving');
    return new Promise((r) => setTimeout(r, reduce.matches ? 120 : 210));
  }
  function enter() {
    const body = document.body;
    body.classList.remove('is-leaving');
    void body.offsetWidth;
    body.classList.add('is-entering');
    clearTimeout(enterT);
    enterT = setTimeout(() => body.classList.remove('is-entering'), 800);
  }

  /* ---------- The page coming up ---------- */
  // A page that takes its subject from the address (?s=biology: the question bank, past papers and
  // study report) may not have set it on the body yet when this runs, so the address comes first.
  function pageSubject() {
    const s = new URLSearchParams(location.search).get('s');
    if (SUBJECTS.includes(s)) return s;
    const b = document.body.dataset.subject || document.documentElement.dataset.subject || window.NOTES_SUBJECT;
    return SUBJECTS.includes(b) ? b : 'home';
  }
  function boot() {
    if (OG) { backToTop(); themeRound(); return; }
    seal(pageSubject());
    const blocks = document.querySelectorAll('.ctl-in');
    blocks.forEach((b, i) => { if (!b.style.getPropertyValue('--n')) b.style.setProperty('--n', i); });
    document.querySelectorAll('.ctl-shift').forEach((b, i) => { if (!b.style.getPropertyValue('--n')) b.style.setProperty('--n', i); });
    if (blocks.length && !reduce.matches && entrance) {
      document.body.classList.add('ctl-boot');
      setTimeout(() => document.body.classList.remove('ctl-boot'), 1000);
    }
    document.querySelectorAll('[data-type-in]').forEach((n) => typeIn(n, n.textContent.trim()));
    // Tab lists with a filled block: place it now and again once the fonts are in.
    const lists = () => document.querySelectorAll('.ctl-tabs');
    lists().forEach((l) => placeInk(l, false));
    if (document.fonts) document.fonts.ready.then(() => lists().forEach((l) => placeInk(l, false)));
    let rz = 0;
    window.addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => lists().forEach((l) => placeInk(l, false))); });
    backToTop();
  }

  /* ---------- Back to top ----------
     Comes up once the page is a screen down (body.ctl-top-on while it shows, so anything else in
     that corner can make room); the line along its foot is how far down the page is. After the
     jump the page's heading has the focus, so the next Tab starts from the top. */
  function backToTop() {
    const btn = el('button', OG ? 'og-top' : 'ctl-top');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Back to top');
    if (OG) btn.title = 'Back to top';
    btn.innerHTML = OG
      ? '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16.5V4m0 0L4.5 9.5M10 4l5.5 5.5"/></svg>'
      : '<svg class="ctl-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16.5V4m0 0L4.5 9.5M10 4l5.5 5.5"/></svg><span class="ctl-top-t" aria-hidden="true">Back to top</span>';
    document.body.appendChild(btn);
    let on = false;
    let raf = 0;
    const paint = () => {
      raf = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const show = y > Math.max(400, window.innerHeight * 0.9);
      if (show !== on) {
        on = show;
        btn.classList.toggle('is-on', on);
        document.body.classList.toggle(OG ? 'og-top-on' : 'ctl-top-on', on);
      }
      btn.style.setProperty('--p', max > 0 ? Math.min(1, y / max).toFixed(3) : '0');
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    paint();
    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
      const head = Array.from(document.querySelectorAll('main h1, h1')).find((h) => h.getClientRects().length) || document.querySelector('main');
      if (!head) return;
      if (!head.hasAttribute('tabindex')) {
        head.setAttribute('tabindex', '-1');
        head.addEventListener('blur', () => head.removeAttribute('tabindex'), { once: true });
      }
      head.focus({ preventScroll: true });
    });
  }

  /* ---------- CRAZY mode's light / dark switch ----------
     The old design's round button in the bottom right corner (its top bar has none): it shows the
     mode it switches to. */
  const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/></svg>';
  function themeRound() {
    const T = window.IALQB_THEME;
    if (!T || document.querySelector('.theme-toggle')) return;
    const btn = el('button', 'theme-toggle');
    btn.type = 'button';
    const paint = (theme) => {
      const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
      btn.setAttribute('aria-label', label);
      btn.title = label;
      btn.innerHTML = theme === 'dark' ? SUN : MOON;
    };
    paint(T.get());
    T.onChange(paint);
    btn.addEventListener('click', () => T.toggle());
    document.body.appendChild(btn);
  }

  window.CTL = { typeIn: typeIn, toast: toast, placeInk: placeInk, seal: seal, leave: leave, enter: enter, reduce: reduce, pageSubject: pageSubject, entrance: entrance };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
