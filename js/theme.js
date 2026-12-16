/* IAL Prep — light and dark mode on every page. Loaded in <head> so the page is
   drawn in the right theme from the start. Dark is the default; the reader's choice
   is kept in localStorage. The button in the top bar (js/nav.js) switches. */

/* The site's home is ialprep.com. It can also be reached at www.ialprep.com or a Cloudflare
   pages.dev address. Each address keeps its own
   saved progress, so an old address sends the visitor to the same page on ialprep.com and takes
   their progress (every "ialqb" key) along in the # part of the address. ialprep.com adds it to
   anything saved there already and puts the address back as it was. */
(function () {
  'use strict';
  const HOME = 'ialprep.com';
  const TAG = '#ialqb-move=';
  const host = location.hostname;
  if (host === 'www.' + HOME || /\.pages\.dev$/.test(host)) {
    const path = location.pathname;
    const saved = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf('ialqb') === 0) saved[k] = localStorage.getItem(k);
      }
    } catch (e) { /* storage blocked: nothing to take */ }
    const carry = Object.keys(saved).length ? TAG + encodeURIComponent(JSON.stringify({ d: saved, h: location.hash })) : location.hash;
    location.replace('https://' + HOME + path + location.search + carry);
    return;
  }
  if (location.hash.indexOf(TAG) !== 0) return;
  let moved = null;
  try { moved = JSON.parse(decodeURIComponent(location.hash.slice(TAG.length))); } catch (e) { moved = null; }
  try { history.replaceState(null, '', location.pathname + location.search + ((moved && moved.h) || '')); } catch (e) { /* leave the address */ }
  if (!moved || !moved.d) return;
  try {
    Object.keys(moved.d).forEach((k) => {
      if (k.indexOf('ialqb') !== 0) return;
      const mine = localStorage.getItem(k);
      if (mine == null) { localStorage.setItem(k, moved.d[k]); return; }
      // Saved at both addresses: lists (done, review later, selected) are joined; for "where you
      // left off" the later one wins; anything else keeps what ialprep.com already has.
      let a, b;
      try { a = JSON.parse(mine); b = JSON.parse(moved.d[k]); } catch (e) { return; }
      if (Array.isArray(a) && Array.isArray(b)) localStorage.setItem(k, JSON.stringify([...new Set(a.concat(b))]));
      else if (a && b && typeof a === 'object' && typeof b === 'object' && (b.at || 0) > (a.at || 0)) localStorage.setItem(k, moved.d[k]);
    });
  } catch (e) { /* storage blocked */ }
})();

/* The old design: "CRAZY mode" in Settings ('ialqb_style' = 'og'). It is a skin over the same pages:
   html[data-style="og"], and each page's stylesheets swapped for the old design's (css/og/) before
   the page is drawn. control.css goes; styles, bank, nav, units, topicbank, papers and report each
   become their css/og/ copy; the newer parts the old design never had (planner, answer spaces,
   formulae, settings, videos ...) keep their own stylesheet, with css/og/planner.css and
   css/og/extras.css after them to draw those in the old look. The scripts are the site's own: the
   few that build a part differently in the old look (js/nav.js, js/control.js) ask IALQB_OG. */
(function () {
  'use strict';
  const V = '20261216-ui1';
  let og = false;
  try { og = localStorage.getItem('ialqb_style') === 'og'; } catch (e) { /* storage blocked: the new look */ }
  window.IALQB_OG = og;
  if (!og) return;
  const root = document.documentElement;
  root.dataset.style = 'og';
  const src = document.currentScript && document.currentScript.src;
  const base = src ? new URL('../css/', src).href : new URL('/css/', location.href).href;
  const SWAP = ['styles', 'bank', 'nav', 'units', 'topicbank', 'papers', 'report'];
  const AFTER = ['planner', 'settings', 'videos'];     // the newer pages' own stylesheets, kept, then their css/og/ part
  const after = [];
  document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
    if (l.href.indexOf(base) !== 0) return;
    const name = l.href.slice(base.length).split('?')[0].replace(/\.css$/, '');
    if (name === 'control') l.remove();
    else if (SWAP.indexOf(name) >= 0) l.href = base + 'og/' + name + '.css?v=' + V;
    else if (AFTER.indexOf(name) >= 0) after.push(name);
  });
  const add = (name) => document.write('<link rel="stylesheet" href="' + base + 'og/' + name + '.css?v=' + V + '" data-og>');
  after.forEach(add);
  add('extras');
  // The old design's pages with no subject of their own (home, privacy, not found) were in physics'
  // colours, and it drew the pages made after it (planner, settings, videos) as its home page:
  // body.bank.landing. Added as <body> is parsed, before the page is first drawn; a page that picks
  // its subject later (?s=, a video's unit) still sets its own.
  const PAGES = { 'planner-page': 'og-planner', 'settings-page': 'og-settings-page', 'videos-page': 'og-videos' };
  const dress = (body) => {
    const page = Object.keys(PAGES).find((c) => body.classList.contains(c));
    if (page) body.classList.add('bank', 'landing', PAGES[page]);
    if (body.classList.contains('bank') && !body.dataset.subject) body.dataset.subject = 'physics';
  };
  if (document.body) dress(document.body);
  else {
    const watch = new MutationObserver(() => { if (document.body) { watch.disconnect(); dress(document.body); } });
    watch.observe(root, { childList: true });
  }
})();

/* zizi 💋 mode ('ialqb_zizi' = '1', a tick box in Settings; off unless chosen): html[data-zizi], and
   css/zizi.css and js/zizi.js, which load only while it is on. The stylesheet is written into <head>
   here, so the page is drawn in the mode from the start. Settings turns it on and off without a
   reload ('ialqb:settings'), and so does another tab (the browser's storage event). */
(function () {
  'use strict';
  const KEY = 'ialqb_zizi';
  const V = '20261216-ui1';
  const root = document.documentElement;
  const src = document.currentScript && document.currentScript.src;
  const url = (path) => (src ? new URL('../' + path, src).href : '/' + path);
  // Not over CRAZY mode (the old design), which has no 💋 look.
  const chosen = () => { try { return localStorage.getItem(KEY) === '1' && !window.IALQB_OG; } catch (e) { return false; } };
  let loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    const href = url('css/zizi.css?v=' + V);
    if (document.readyState === 'loading' && !document.body) {
      document.write('<link rel="stylesheet" href="' + href + '" data-zizi>');
    } else {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      l.setAttribute('data-zizi', '');
      document.head.appendChild(l);
    }
    const s = document.createElement('script');
    s.src = url('js/zizi.js?v=' + V);
    s.async = true;
    document.head.appendChild(s);
  }
  function apply() {
    const Z = window.IALQB_ZIZI;
    if (chosen()) {
      root.setAttribute('data-zizi', '');
      load();
      if (Z) Z.start();
    } else {
      root.removeAttribute('data-zizi');
      if (Z) Z.stop();
    }
  }
  apply();
  window.addEventListener('ialqb:settings', (e) => { const k = e.detail ? e.detail.key : null; if (k === KEY || k == null) apply(); });
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key == null) apply(); });
})();

(function () {
  'use strict';

  // Dark is the site's look; light mode is the reader's choice, kept in localStorage
  // (ialqb_theme: 'dark', 'light', or 'system' to follow the device, live). The top bar's
  // "Light mode" / "Dark mode" button (js/nav.js) always switches to a plain light or dark;
  // Settings (js/settings.js) can also choose 'system'.
  // Text size (ialqb_textsize: 'normal' or 'large') is html[data-textsize="large"], set here before
  // the page is drawn; each page's stylesheet makes its reading text larger under it.
  const KEY = 'ialqb_theme';
  const KEY_TEXT = 'ialqb_textsize';
  const root = document.documentElement;
  const listeners = [];
  const device = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  let chosen = null;      // the choice made on this page, if storage is blocked

  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  const pref = () => { const v = chosen || read(KEY); return v === 'light' || v === 'system' ? v : 'dark'; };
  const resolve = (p) => (p === 'system' ? (device && device.matches ? 'light' : 'dark') : p);

  // Draws the page in the theme chosen; tells the listeners when it changed (or always, if asked).
  function apply(always) {
    const theme = resolve(pref());
    const changed = root.dataset.theme !== theme;
    root.dataset.theme = theme;
    if (changed || always) listeners.forEach((f) => f(theme));
  }
  function applyText() {
    if (read(KEY_TEXT) === 'large') root.dataset.textsize = 'large';
    else delete root.dataset.textsize;
  }

  root.dataset.theme = resolve(pref());
  applyText();

  // The device's own setting changes (at sunset, say): follow it while 'system' is chosen.
  const onDevice = () => { if (pref() === 'system') apply(); };
  if (device && device.addEventListener) device.addEventListener('change', onDevice);
  else if (device && device.addListener) device.addListener(onDevice);
  // A setting changed on this page (js/settings.js sends 'ialqb:settings') or in another tab.
  const onSetting = (key) => {
    if (key === KEY || key == null) { chosen = null; apply(); }
    if (key === KEY_TEXT || key == null) applyText();
  };
  window.addEventListener('ialqb:settings', (e) => onSetting(e.detail ? e.detail.key : null));
  window.addEventListener('storage', (e) => onSetting(e.key));

  window.IALQB_THEME = {
    get: () => root.dataset.theme,          // the theme showing: 'light' or 'dark'
    pref: pref,                             // the choice saved: 'dark', 'light' or 'system'
    set(theme) {
      const v = theme === 'light' || theme === 'system' ? theme : 'dark';
      try { localStorage.setItem(KEY, v); chosen = null; } catch (e) { chosen = v; /* storage blocked: the choice lasts on this page */ }
      apply(true);
    },
    toggle() { this.set(root.dataset.theme === 'light' ? 'dark' : 'light'); },
    onChange(f) { listeners.push(f); },
    textSize: () => (read(KEY_TEXT) === 'large' ? 'large' : 'normal'),
    setTextSize(v) {
      try { if (v === 'large') localStorage.setItem(KEY_TEXT, 'large'); else localStorage.setItem(KEY_TEXT, 'normal'); } catch (e) { /* storage blocked */ }
      if (v === 'large') root.dataset.textsize = 'large'; else delete root.dataset.textsize;
    }
  };
})();

/* The entrance plays once a visit: the typed-in title and the blocks drawing in come only on the
   first page opened in this tab; later pages just slide in (css/control.css). html.ctl-again marks
   a later page, and window.IALQB_ENTRANCE says whether this page plays it (js/control.js). */
(function () {
  let first = true;
  try {
    first = !sessionStorage.getItem('ialqb_entered');
    sessionStorage.setItem('ialqb_entered', '1');
  } catch (e) { /* storage blocked: every page plays it, as before */ }
  window.IALQB_ENTRANCE = first;
  if (!first) document.documentElement.classList.add('ctl-again');
})();

/* Notes pages: a topics sidebar the reader hid (its Hide button, js/script.js) stays hidden. It is
   set here, in <head>, so the page is drawn that way from the start instead of jumping. */
(function () {
  try {
    if (localStorage.getItem('ialqb_notes_nav_hidden') === '1') document.documentElement.classList.add('notes-nav-hidden');
  } catch (e) { /* storage blocked: the sidebar shows */ }
})();
