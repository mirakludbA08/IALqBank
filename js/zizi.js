/* IAL Prep — zizi 💋 mode, the parts a stylesheet cannot add (css/zizi.css has the look).
   Off unless chosen in Settings ('ialqb_zizi' = '1'); js/theme.js then sets html[data-zizi] before
   the page is drawn and loads this file. It adds:
     - marker on a word of each page title (the subject, else "Unit N", else the last word; both words of
       the home page's "IAL Prep"), and on the home page's subject names, sweeping in as each comes
       into view; titles that change later (the question bank's) are marked again
     - colours and tilts for the section tags where no subject sets the colour
     - small scribbled lips beside the logo
     - on the home page: chalk doodles round the title, a round "Open the question bank" button
       between two bursts, and a dashed line under "real mark schemes"
   Settings turns the mode off and on without a reload: theme.js changes html[data-zizi] and this
   file takes everything it added away again (window.IALQB_ZIZI.stop / start). */
(function () {
  'use strict';

  const root = document.documentElement;
  const reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const SUBJECT = /^(Physics|Chemistry|Biology|Maths)$/;
  const TAG_COLOURS = ['zz-c-blue', 'zz-c-mint', 'zz-c-yellow'];
  let on = false;
  let titles = null;       // MutationObserver on the page titles
  let seen = null;         // IntersectionObserver that starts each marker sweep
  let added = [];          // nodes this file put in the page
  let tagged = [];         // [element, classes] given to section tags

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  const isHome = () => !!document.querySelector('main.lp:not(.privacy-page):not(.lp-missing) .landing-hero');

  /* ---------- Drawings (all drawn for this mode) ---------- */
  const LIPS_FILL = 'M4 17C10 6 19 2 25 8C28 5 32 5 35 8C41 2 50 6 56 17C46 31 14 31 4 17Z';
  const LIPS_LINE = 'M4 17C18 21 42 21 56 17';
  const LOGO_LIPS = '<svg class="zz-lips-logo" viewBox="0 0 60 34" aria-hidden="true">' +
    '<path d="' + LIPS_FILL + '" fill="var(--zz-lips)" stroke="#1a1a1a" stroke-width="2.6" stroke-linejoin="round"/>' +
    '<path d="' + LIPS_LINE + '" fill="none" stroke="#1a1a1a" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M14 11.5C17 9.5 20 9.5 22 11" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".75"/></svg>';

  const ART = {
    trend: '<svg viewBox="0 0 130 100"><path d="M8 88 32 58l12 12 24-34 12 12 32-38"/><path class="zz-thin" d="M11 92 33 63l12 12 24-34 12 12 32-37"/><path d="M92 13l22-3-3 23"/>' +
      '<text x="0" y="78" font-size="15">C</text><text x="96" y="46" font-size="19">A*</text></svg>',
    bolt: '<svg viewBox="0 0 70 104"><path d="M45 4 14 56h20L22 100l40-60H40L53 4Z"/><path class="zz-thin" d="M30 50 41 31M36 52 47 33M36 74 45 58"/></svg>',
    bubble: '<svg viewBox="0 0 150 106"><path d="M74 8c42-2 66 16 64 40-2 25-30 37-62 37-10 0-20-1-28-4L24 98l8-22C16 68 7 57 9 45 11 24 36 10 74 8Z"/>' +
      '<path class="zz-thin" d="M70 12c40-2 63 15 62 37"/>' +
      '<g transform="translate(43 30)"><path class="zz-lips-fill" d="' + LIPS_FILL + '"/><path d="' + LIPS_FILL + '"/><path d="' + LIPS_LINE + '"/></g></svg>',
    atom: '<svg viewBox="0 0 100 100"><ellipse cx="50" cy="50" rx="44" ry="15"/><ellipse cx="50" cy="50" rx="44" ry="15" transform="rotate(60 50 50)"/>' +
      '<ellipse cx="50" cy="50" rx="44" ry="15" transform="rotate(-60 50 50)"/><circle class="zz-solid" cx="50" cy="50" r="5.5"/></svg>',
    flask: '<svg viewBox="0 0 80 104"><path d="M29 6h22M34 6v31L10 86c-3 6 0 9 6 9h48c6 0 9-3 6-9L46 37V6"/><path d="M20 68c6-4 11-4 16 0s11 4 16 0 9-3 13 0"/>' +
      '<circle cx="41" cy="55" r="3"/><circle cx="48" cy="46" r="2"/><circle cx="33" cy="80" r="3.2"/></svg>',
    dna: '<svg viewBox="0 0 70 124"><path d="M14 6c0 20 42 28 42 48S14 82 14 102"/><path d="M56 6c0 20-42 28-42 48s42 28 42 48"/>' +
      '<path class="zz-thin" d="M19 15h32M27 24h16M27 38h16M19 47h32M19 61h32M27 70h16M27 86h16M19 95h32"/></svg>',
    star: '<svg viewBox="0 0 40 40"><path d="M20 2c2 12 6 16 18 18-12 2-16 6-18 18-2-12-6-16-18-18 12-2 16-6 18-18Z"/></svg>',
    arrow: '<svg viewBox="0 0 64 60"><path d="M6 54C10 32 26 16 52 10"/><path d="M38 5l15 5-8 13"/></svg>',
    squiggle: '<svg viewBox="0 0 200 30"><path d="M4 18C14 4 24 4 30 16s16 12 26-2 16-12 26 2 16 12 26-2 16-12 26 2 16 12 26-2 16-10 36 0" stroke="var(--zz-squig)" stroke-width="6"/></svg>',
    ring: '<svg viewBox="0 0 220 90"><path d="M32 20C82 2 170 4 204 30c26 22-14 54-94 56C40 88 4 66 12 44 18 26 60 12 122 10" stroke="var(--zz-ring)" stroke-width="4"/></svg>',
    burst: '<svg viewBox="0 0 50 64"><path d="M44 16 8 5M44 32H5M44 48 8 59"/></svg>'
  };

  // Where each doodle sits round the title (per cent of the first screen), its size and tilt.
  // zz-keep stays on phones; zz-wide only shows on wide screens.
  const DOODLES = [
    { art: 'trend', at: 'left:2%;top:6%', w: 118, r: -4, keep: true },
    { text: ['Past papers', 'sorted by spec point'], at: 'left:15%;top:5%', r: -7 },
    { art: 'bolt', at: 'left:35%;top:2%', w: 50, r: 14, wide: true },
    { text: ['Mark schemes', 'the real ones'], at: 'right:22%;top:4%', r: 5, wide: true },
    { art: 'bubble', at: 'right:3%;top:5%', w: 140, r: -5, keep: true },
    { text: ['Whiteboard', 'write on any question'], at: 'left:-1%;top:46%', r: -9 },
    { art: 'star', at: 'left:calc(50% - 330px);top:34%', w: 26, r: 0, wide: true },
    { art: 'star', at: 'right:calc(50% - 350px);top:43%', w: 18, r: 0, wide: true },
    { art: 'atom', at: 'left:8%;bottom:9%', w: 78, r: 12 },
    { art: 'dna', at: 'left:24%;bottom:3%', w: 40, r: 22, wide: true },
    { word: 'FREE', at: 'right:3%;top:47%', r: -11, big: true },
    { art: 'arrow', at: 'right:11%;top:58%', w: 50, r: 160 },
    { text: ['Study plan', 'to your exam day'], at: 'right:6%;bottom:9%', r: 4 },
    { art: 'flask', at: 'right:27%;bottom:4%', w: 48, r: -10, wide: true }
  ];

  function doodles() {
    const box = el('div', 'zz-doodles');
    box.setAttribute('aria-hidden', 'true');
    DOODLES.forEach((d, i) => {
      const n = el('div', 'zz-dd' + (d.keep ? ' zz-keep' : '') + (d.wide ? ' zz-wide' : ''));
      n.style.cssText = d.at + ';--r:' + d.r + 'deg;--i:' + i + (d.w ? ';width:' + d.w + 'px' : '');
      if (d.art) n.innerHTML = ART[d.art];
      else if (d.word) n.innerHTML = '<span class="zz-big" style="font-size:40px">' + d.word + '</span>';
      else n.innerHTML = '<span class="zz-big">' + d.text[0] + '</span><span class="zz-small">' + d.text[1] + '</span>';
      box.appendChild(n);
    });
    return box;
  }

  /* ---------- Marker on words ---------- */
  function watchMark(m) {
    if (reduce.matches || !seen) { m.classList.add('is-on'); return; }
    seen.observe(m);
  }
  // Wraps characters [s, e) of a text node in the marker.
  function wrap(node, s, e, colour) {
    const mid = s > 0 ? node.splitText(s) : node;
    if (e - s < mid.data.length) mid.splitText(e - s);
    const m = el('span', 'zz-mark' + (colour ? ' ' + colour : ''));
    const t = el('span', 'zz-mark-t');
    mid.parentNode.replaceChild(m, mid);
    t.appendChild(mid);
    m.appendChild(t);
    watchMark(m);
    return m;
  }
  function words(scope) {
    const out = [];
    const walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && n.parentElement.closest('.ctl-sr, .up-sr, .zz-mark, svg, [aria-hidden="true"]')
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    });
    let n;
    while ((n = walk.nextNode())) {
      const re = /[^\s:·,]+/g;
      let m;
      while ((m = re.exec(n.data))) out.push({ n: n, s: m.index, e: m.index + m[0].length, w: m[0] });
    }
    return out;
  }
  function markTitle(h) {
    if (!on || h.querySelector('.zz-mark, .ctl-typing')) return;
    const key = h.querySelector('.up-h1-key');
    const ws = words(key || h);
    if (!ws.length) return;
    if (key) {
      // "Unit 1", "P1": the whole key.
      const a = ws[0], b = ws[ws.length - 1];
      if (a.n === b.n) wrap(a.n, a.s, b.e);
      return;
    }
    if (h.closest('.landing-hero') && isHome() && ws.length >= 2) {
      const last = ws[ws.length - 1];
      wrap(last.n, last.s, last.e, 'zz-c-mint');   // the later word first, so the first's place holds
      wrap(ws[0].n, ws[0].s, ws[0].e, 'zz-c-blue');
      return;
    }
    if (ws[0].w === 'Unit' && ws[1] && ws[1].n === ws[0].n) {
      wrap(ws[0].n, ws[0].s, ws[1].e);
      return;
    }
    const pick = ws.find((x) => SUBJECT.test(x.w)) || ws[ws.length - 1];
    wrap(pick.n, pick.s, pick.e);
  }
  function markAll() {
    document.querySelectorAll('h1').forEach((h) => {
      markTitle(h);
      titles.observe(h, { childList: true, subtree: true, characterData: true });
    });
    if (isHome()) {
      document.querySelectorAll('.subject-card h2 a').forEach((a) => {
        if (a.querySelector('.zz-mark')) return;
        const ws = words(a);
        if (ws.length) wrap(ws[0].n, ws[0].s, ws[ws.length - 1].e);
      });
    }
  }
  // Takes every marker out again, leaving the words as they were.
  function unmarkAll() {
    document.querySelectorAll('.zz-mark').forEach((m) => {
      const p = m.parentNode;
      if (!p) return;
      p.replaceChild(document.createTextNode(m.textContent), m);
      p.normalize();
    });
  }

  /* ---------- Section tags ---------- */
  function tagAll() {
    let i = 0;
    document.querySelectorAll('.ctl-label').forEach((t) => {
      if (t.closest('[data-subject]') || t.closest('.ctl-toast')) return;
      const cls = [TAG_COLOURS[i % 3]];
      if (i % 2) cls.push('zz-tilt-b');
      i++;
      t.classList.add.apply(t.classList, cls);
      tagged.push([t, cls]);
    });
  }

  /* ---------- The home page ---------- */
  function home() {
    const top = document.querySelector('main.lp:not(.privacy-page):not(.lp-missing) .lp-top');
    const hero = top && top.querySelector('.landing-hero');
    if (!hero) return;
    const art = doodles();
    top.insertBefore(art, top.firstChild);
    added.push(art);

    const cta = el('div', 'zz-cta');
    cta.innerHTML = '<span class="zz-burst" aria-hidden="true">' + ART.burst + '</span>' +
      '<a class="ctl-btn zz-cta-btn" href="questions">Open the question bank</a>' +
      '<span class="zz-burst zz-burst-r" aria-hidden="true">' + ART.burst + '</span>' +
      '<span class="zz-cta-note">Free. No sign-up.</span>';
    hero.appendChild(cta);
    added.push(cta);

    // A dashed line under "real mark schemes" in the line under the title.
    const p = hero.querySelector('p');
    const phrase = 'real mark schemes';
    if (p && !p.querySelector('.zz-dashed')) {
      const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walk.nextNode())) {
        const at = n.data.indexOf(phrase);
        if (at < 0) continue;
        const mid = n.splitText(at);
        mid.splitText(phrase.length);
        const u = el('span', 'zz-dashed');
        mid.parentNode.replaceChild(u, mid);
        u.appendChild(mid);
        break;
      }
    }
  }
  function unhome() {
    document.querySelectorAll('.zz-dashed').forEach((u) => {
      const p = u.parentNode;
      p.replaceChild(document.createTextNode(u.textContent), u);
      p.normalize();
    });
  }

  /* ---------- On and off ---------- */
  function start() {
    if (on || !root.hasAttribute('data-zizi') || !document.body) return;
    on = true;
    seen = 'IntersectionObserver' in window ? new IntersectionObserver((list) => {
      list.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-on');
        seen.unobserve(e.target);
      });
    }, { threshold: 0.6 }) : null;
    titles = new MutationObserver((recs) => {
      const hs = new Set();
      recs.forEach((r) => {
        const n = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        const h = n && n.closest && n.closest('h1');
        if (h) hs.add(h);
      });
      if (hs.size) requestAnimationFrame(() => hs.forEach(markTitle));
    });

    const logo = document.querySelector('.site-nav-logo');
    if (logo && !logo.querySelector('.zz-lips-logo')) {
      logo.insertAdjacentHTML('beforeend', LOGO_LIPS);
      added.push(logo.querySelector('.zz-lips-logo'));
    }
    home();
    markAll();
    tagAll();
  }
  function stop() {
    if (!on) return;
    on = false;
    if (titles) titles.disconnect();
    if (seen) seen.disconnect();
    titles = seen = null;
    added.forEach((n) => { if (n && n.parentNode) n.parentNode.removeChild(n); });
    added = [];
    tagged.forEach(([t, cls]) => t.classList.remove.apply(t.classList, cls));
    tagged = [];
    unmarkAll();
    unhome();
  }
  // The top bar is drawn by js/nav.js after this file may have run: the logo's lips wait for it.
  function whenBar(f) {
    if (document.querySelector('.site-nav-logo')) { f(); return; }
    let tries = 0;
    const t = setInterval(() => {
      const logo = document.querySelector('.site-nav-logo');
      if (logo || ++tries > 40) {
        clearInterval(t);
        if (logo && on && !logo.querySelector('.zz-lips-logo')) {
          logo.insertAdjacentHTML('beforeend', LOGO_LIPS);
          added.push(logo.querySelector('.zz-lips-logo'));
        }
      }
    }, 50);
    f();
  }

  window.IALQB_ZIZI = { start: start, stop: stop, active: () => on };
  const go = () => whenBar(start);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
  else go();
})();
