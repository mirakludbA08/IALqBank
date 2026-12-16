/* Notes — site-wide behaviour, shared by every subject.
   Builds the sidebar, the "on this page" list, prev/next links, step-by-step
   derivations and quick-check questions. Every page loads this file.
   To add a page: add it to the subject config (js/notes-<subject>.js) and it appears everywhere. */
(function () {
  'use strict';

  // The topic list comes from the subject config loaded before this file
  // (js/notes-physics.js, js/notes-biology.js, ...).
  const SITE = (window.NOTES_SITE || []).filter((g) => g.pages.length);   // skip units with no pages yet

  const scriptSrc = document.currentScript && document.currentScript.src;
  const ROOT = scriptSrc ? new URL('../', scriptSrc) : new URL('./', location.href);
  // This page's file name. ialprep.com serves pages without ".html" (/pages/Motion), so it is added back.
  const here = ((last) => (!last ? 'index.html' : /\.html$/.test(last) ? last : last + '.html'))(
    decodeURIComponent(location.pathname.split('/').pop() || ''));
  // Links use the address ialprep.com serves a page at (/pages/Motion, /pages/), so following one
  // never goes through a redirect. tools/serve.py serves them the same way locally.
  const clean = (url) => url.replace(/(\/)index\.html(?=[?#]|$)/, '$1').replace(/\.html(?=[?#]|$)/, '');
  const href = (file) => clean(new URL((window.NOTES_DIR || 'pages/') + file, ROOT).href);
  const flat = [];
  SITE.forEach((g) => g.pages.forEach((p) => flat.push({ file: p[0], title: p[1], blurb: p[2], group: g })));
  const current = flat.find((p) => p.file === here);

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  const levelClass = (level) => (level === 'AS' ? 'level-as' : level === 'A2' ? 'level-a2' : '');

  /* ---------- Sidebar ---------- */
  function buildSidebar() {
    let nav = document.querySelector('nav.sidebar');
    if (!nav) {
      nav = el('nav', 'sidebar');
      document.body.prepend(nav);
    }
    nav.setAttribute('aria-label', 'Topics');
    nav.id = 'site-nav';
    nav.innerHTML = '';

    const logo = el('a', 'logo', window.NOTES_LOGO || 'Physics Notes');
    logo.href = href('index.html');
    nav.appendChild(logo);

    const bankLink = el('a', 'bank-back', '← Question bank');
    bankLink.href = new URL('questions?s=' + (window.NOTES_SUBJECT || 'physics'), ROOT).href;
    nav.appendChild(bankLink);

    const homeList = el('ul', 'nav-links');
    const homeLi = el('li');
    const homeA = el('a', 'nav-link' + (here === 'index.html' ? ' active' : ''), 'Home');
    homeA.href = href('index.html');
    homeLi.appendChild(homeA);
    homeList.appendChild(homeLi);
    nav.appendChild(homeList);

    SITE.forEach((g, gi) => {
      const isCurrent = g.pages.some((p) => p[0] === here);
      const wasOpen = isCurrent || openState.units.includes(g.unit);
      const group = el('div', 'nav-group' + (wasOpen ? ' open' : ''));
      const head = el('button', 'nav-group-head');
      head.type = 'button';
      // Just the level and Unit ("AS  Unit 2", spaced by the layout rather than a dot); the Unit's
      // full name shows on hover. The Unit never breaks across lines ("Units 3 & 6").
      head.innerHTML =
        '<span class="nav-group-name"><span class="nav-level">' + g.level + '</span><span>' + g.unit.replace(/ /g, '&nbsp;') + '</span></span>' +
        '<span class="chev" aria-hidden="true">›</span>';
      head.title = g.name;
      head.setAttribute('aria-expanded', String(wasOpen));
      head.setAttribute('aria-controls', 'nav-group-' + gi);
      head.addEventListener('click', () => {
        const open = group.classList.toggle('open');
        head.setAttribute('aria-expanded', String(open));
        remember('units', g.unit, open);
      });
      const list = el('ul', 'nav-links');
      list.id = 'nav-group-' + gi;
      g.pages.forEach(([file, title]) => {
        const li = el('li');
        const a = el('a', 'nav-link' + (file === here ? ' active' : ''));
        a.textContent = title;
        a.href = href(file);
        if (file === here) a.setAttribute('aria-current', 'page');
        li.appendChild(a);
        addSectionToggle(li, file, title);
        li.appendChild(pagePdf(file, title));
        list.appendChild(li);
      });
      group.append(head, unitPdf(g, 'nav-group-pdf'), list);
      nav.appendChild(group);
    });

    // The Topics bar under the site's bar (styles.css shows it at 900px and under, and on wide
    // screens once the reader has hidden the sidebar). It names the section being read; on narrow
    // screens it opens the sidebar as a drawer, on wide ones it brings the hidden sidebar back.
    // Its icon is a side panel, not the three lines of the site's Menu button.
    const ICON_PANEL = '<svg class="notes-topicbar-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M2.75 3.75h14.5v12.5H2.75zM7.75 3.75v12.5M4.6 7h1.3M4.6 10h1.3"/></svg>';
    const CHEV = '<svg class="notes-topicbar-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const bar = el('button', 'notes-topicbar', ICON_PANEL + '<span class="notes-topicbar-label">Topics</span><span class="notes-topicbar-now"></span>' + CHEV);
    bar.type = 'button';
    bar.setAttribute('aria-controls', 'site-nav');
    bar.setAttribute('aria-expanded', 'false');
    topicBar = bar;
    setNow(null);
    const scrim = el('div', 'nav-scrim');
    const setOpen = (open) => {
      document.body.classList.toggle('nav-open', open);
      bar.setAttribute('aria-expanded', String(open));
    };
    // Wide screens: the Hide button at the top of the sidebar puts it away so the notes get the
    // whole width, and the Topics bar brings it back. Remembered in this browser; js/theme.js
    // applies it in <head> so the page is drawn that way from the start. (Narrow screens keep the
    // sidebar behind the Topics bar.)
    const KEY_HIDDEN = 'ialqb_notes_nav_hidden';
    const wide = window.matchMedia('(min-width: 901px)');
    const hide = el('button', 'nav-hide', '<span aria-hidden="true">«</span> Hide');
    hide.type = 'button';
    hide.title = 'Hide the topics list';
    hide.setAttribute('aria-label', 'Hide the topics list');
    hide.setAttribute('aria-controls', 'site-nav');
    nav.prepend(hide);
    const setHidden = (on) => {
      document.documentElement.classList.toggle('notes-nav-hidden', on);
      try { localStorage.setItem(KEY_HIDDEN, on ? '1' : ''); } catch (e) { /* storage blocked: lasts until the page is left */ }
      // Keyboard users carry on from the button that does the opposite.
      (on ? bar : hide).focus({ preventScroll: true });
    };
    hide.addEventListener('click', () => setHidden(true));

    bar.addEventListener('click', () => {
      if (wide.matches) { setHidden(false); return; }
      const open = !document.body.classList.contains('nav-open');
      setOpen(open);
      // Opened: the list starts at the section being read, and the keyboard carries on from there.
      if (!open) return;
      const at = nav.querySelector('.nav-sections a.current') || nav.querySelector('a.active') || nav.querySelector('a');
      if (at) {
        nav.scrollTop += at.getBoundingClientRect().top - nav.getBoundingClientRect().top - nav.clientHeight / 3;
        // The sidebar may still be turning visible (a short transition): if so, try again a moment later.
        at.focus({ preventScroll: true });
        if (document.activeElement !== at) setTimeout(() => at.focus({ preventScroll: true }), 60);
      }
    });
    scrim.addEventListener('click', () => setOpen(false));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !document.body.classList.contains('nav-open')) return;
      setOpen(false);
      if (!wide.matches) bar.focus({ preventScroll: true });
    });
    document.body.append(scrim);
    const main = document.querySelector('main.content');
    if (main) main.before(bar); else document.body.prepend(bar);

    const active = nav.querySelector('a.active');
    if (active) nav.scrollTop = Math.max(0, active.getBoundingClientRect().top - nav.getBoundingClientRect().top - nav.clientHeight / 2);
  }

  /* ---------- Each page's sections, as a drop-down in the sidebar ----------
     Every page link gets an arrow that opens a list of that page's sections, so
     you can jump straight to one. Other pages are fetched the first time their
     arrow is opened; the current page's list starts open and highlights the
     section being read. */

  // A page's sections as [id, title], with ids given the same way as
  // buildTopicChrome gives them, so links from other pages land on the right heading.
  function sectionsOf(doc) {
    const page = doc.querySelector('.content .page') || doc.querySelector('.content');
    if (!page) return [];
    const used = new Set();
    return Array.from(page.querySelectorAll('h2.section-title')).map((h) => {
      let id = h.id;
      if (!id) {
        id = slug(headText(h));
        while (used.has(id) || doc.getElementById(id)) id += '-x';
      }
      used.add(id);
      return [id].concat(headParts(h));
    });
  }

  function fillSections(sub, base, list) {
    sub.innerHTML = '';
    if (!list.length) {
      sub.appendChild(el('li', 'nav-sections-note', 'No sections on this page.'));
      return;
    }
    list.forEach(([id, title, code]) => {
      const item = el('li');
      const a = el('a', null);
      // The spec point's code in a column of its own, in the subject colour, then the heading.
      // CRAZY mode (the old design) lists a numbered physics point as it did: "1", not "S1".
      if (code) a.appendChild(el('span', 'nav-sec-code')).textContent = window.IALQB_OG === true ? code.replace(/^S(?=\d)/, '') : code;
      a.appendChild(el('span')).textContent = title;
      a.href = base + '#' + id;
      item.appendChild(a);
      sub.appendChild(item);
    });
  }

  function loadSections(file, sub) {
    sub.innerHTML = '';
    sub.appendChild(el('li', 'nav-sections-note', 'Loading…'));
    fetch(href(file))
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then((html) => fillSections(sub, href(file), sectionsOf(new DOMParser().parseFromString(html, 'text/html'))))
      .catch(() => {
        sub.innerHTML = '';
        sub.appendChild(el('li', 'nav-sections-note', 'Could not load the sections. Open the page instead.'));
      });
  }

  /* Which units and section lists are open is kept for this tab (sessionStorage), so opening a
     page keeps open what was open on the last one. */
  const OPEN_KEY = 'ialqb_nav_open_' + (window.NOTES_SUBJECT || 'physics');
  const openState = (() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(OPEN_KEY) || '{}');
      return { units: Array.isArray(v.units) ? v.units : [], pages: Array.isArray(v.pages) ? v.pages : [] };
    } catch (e) { return { units: [], pages: [] }; }
  })();
  function remember(kind, name, open) {
    const list = openState[kind].filter((x) => x !== name);
    if (open) list.push(name);
    openState[kind] = list;
    try { sessionStorage.setItem(OPEN_KEY, JSON.stringify(openState)); } catch (e) { /* storage blocked */ }
  }

  function addSectionToggle(li, file, title) {
    li.classList.add('has-sections');
    const sub = el('ol', 'nav-sections');
    sub.id = 'nav-sections-' + slug(file);
    const btn = el('button', 'nav-sections-toggle', '<span aria-hidden="true">›</span>');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Sections of ' + title);
    btn.setAttribute('aria-controls', sub.id);
    btn.setAttribute('aria-expanded', 'false');
    const setOpen = (open) => {
      li.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      if (open && !li.dataset.loaded) {
        li.dataset.loaded = '1';
        loadSections(file, sub);
      }
    };
    btn.addEventListener('click', () => {
      const open = !li.classList.contains('open');
      setOpen(open);
      remember('pages', file, open);
    });
    li.append(btn, sub);
    // Opened on an earlier page in this tab: open again. (This page's own list is opened by buildSectionMenu.)
    if (openState.pages.includes(file) && file !== here) setOpen(true);
  }

  function buildSectionMenu(heads) {
    const active = document.querySelector('nav.sidebar a.nav-link.active');
    const li = active && active.parentElement;
    if (!li || !li.classList.contains('has-sections')) return;
    const sub = li.querySelector('.nav-sections');
    fillSections(sub, '', heads.map((h) => [h.id].concat(headParts(h))));
    li.dataset.loaded = '1';
    li.classList.add('open');
    li.querySelector('.nav-sections-toggle').setAttribute('aria-expanded', 'true');
    if (!heads.length) return;

    const links = Array.from(sub.querySelectorAll('a'));
    let ticking = false;
    let shown = null;
    const mark = () => {
      ticking = false;
      // A heading counts as reached once it is near the top, under the site's bar (and the
      // Topics bar on narrow screens).
      const line = readLine();
      let at = -1;
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < line) at = i; });
      links.forEach((a, i) => a.classList.toggle('current', i === Math.max(at, 0)));
      if (at !== shown) { shown = at; setNow(at < 0 ? null : heads[at]); }
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(mark); }
    }, { passive: true });
    mark();
  }

  /* ---------- The Topics bar's words: the section being read ---------- */
  let topicBar = null;
  function setNow(head) {
    const now = topicBar && topicBar.querySelector('.notes-topicbar-now');
    if (!now) return;
    now.innerHTML = '';
    let code = '';
    let words = current ? current.title : document.title.replace(/ · .*$/, '');
    if (head) [words, code] = headParts(head);
    if (code) now.appendChild(el('span', 'notes-topicbar-code')).textContent = code;
    now.appendChild(el('span', 'notes-topicbar-words')).textContent = words;
    topicBar.setAttribute('aria-label', 'Topics. Now reading: ' + (code ? code + ' ' : '') + words);
  }
  // How far down the window a heading must come to count as the one being read.
  function readLine() {
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-nav-h')) || 58;
    const barH = topicBar && topicBar.offsetParent ? topicBar.offsetHeight : 0;
    return navH + barH + 40;
  }

  /* ---------- Topic chips, prev/next ---------- */
  function slug(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section';
  }

  // A section heading's words for menus and ids. A spec badge's small "Spec" label is
  // left out, so "<small>Spec</small>1.4 Water" reads "1.4 Water".
  function headText(h) {
    const c = h.cloneNode(true);
    c.querySelectorAll('.spec-badge small, .sp-qlink').forEach((s) => s.remove());
    c.querySelectorAll('.spec-badge').forEach((b) => b.append(' '));
    return c.textContent.replace(/\s+/g, ' ').trim();
  }

  // The spec point's code as it is shown ("S7" for a numbered physics point; "1.4" and "CP9" as
  // they are) and the heading's words without it, for the sidebar's list of sections.
  function specCode(badge) {
    const c = badge.cloneNode(true);
    c.querySelectorAll('small').forEach((s) => s.remove());
    const code = c.textContent.replace(/\s+/g, ' ').trim();
    return /^\d+$/.test(code) ? 'S' + code : code;
  }
  function headParts(h) {
    const badge = h.querySelector('.spec-badge');
    if (!badge) return [headText(h), ''];
    const c = h.cloneNode(true);
    c.querySelectorAll('.spec-badge, .sp-qlink').forEach((s) => s.remove());
    return [c.textContent.replace(/\s+/g, ' ').trim(), specCode(badge)];
  }

  // A spec point heading: the code beside the words, as in the question bank ("S7" in the
  // subject colour). The words go in a span of their own, so a long heading wraps beside the code.
  function shapeSpecHeading(h) {
    const badge = h.querySelector(':scope > .spec-badge');
    if (!badge || h.classList.contains('has-code')) return;
    if (/^S\d/.test(specCode(badge))) badge.dataset.prefix = 'S';
    const words = el('span', 'section-words');
    while (badge.nextSibling) words.appendChild(badge.nextSibling);
    h.appendChild(words);
    h.classList.add('has-code');
  }

  /* ---------- The trail at the top, and the Unit pages ----------
     IAL Prep / Physics / Unit 1 / Motion. The Units link to the subject's Unit pages
     (physics/unit-1, written by tools/build-unit-pages.py); "Units 3 & 6" is two links. */
  const SUBJECT = window.NOTES_SUBJECT || 'physics';
  const subjectLabel = () => (window.IALQB_SITE && window.IALQB_SITE[SUBJECT] && window.IALQB_SITE[SUBJECT].label) ||
    SUBJECT[0].toUpperCase() + SUBJECT.slice(1);
  // Maths Units are named by letters and number ("Unit P2"), and their pages are maths/p2.
  // A subject without Unit pages (Computer Science, IT) links a Unit or Paper to its questions in
  // the bank, and the subject's name to its notes home.
  const siteOf = () => (window.IALQB_SITE && window.IALQB_SITE[SUBJECT]) || {};
  const noUnitPages = () => siteOf().unitPages === false;
  const unitLinks = (g) => noUnitPages()
    ? (g.unit.match(/\d+/g) || []).map((n) => '<a class="chip-link" href="' +
        clean(new URL('questions.html?s=' + SUBJECT + '&unit=' + n, ROOT).href) + '" title="' +
        (siteOf().unitWord || 'Unit') + ' ' + n + ' questions in the bank">' + (siteOf().unitWord || 'Unit') + ' ' + n + '</a>')
    : SUBJECT === 'maths'
    ? [g.unit.replace(/^Unit\s+/, '')].map((u) => '<a class="chip-link" href="' +
        clean(new URL('maths/' + u.toLowerCase() + '.html', ROOT).href) + '">Unit ' + u + '</a>')
    : (g.unit.match(/\d+/g) || []).map((n) => '<a class="chip-link" href="' +
        clean(new URL(SUBJECT + '/unit-' + n + '.html', ROOT).href) + '">Unit ' + n + '</a>');
  function buildCrumbs(page) {
    if (!page || page.querySelector('.notes-crumbs')) return;
    const sep = '<span class="crumb-sep" aria-hidden="true">/</span>';
    const nav = el('nav', 'notes-crumbs ctl-in');
    nav.setAttribute('aria-label', 'Breadcrumb');
    let html = '<a href="' + clean(new URL('index.html', ROOT).href) + '">IAL Prep</a>' + sep +
      '<a href="' + clean(new URL(noUnitPages() ? siteOf().notesHome : SUBJECT + '/index.html', ROOT).href) + '">' + subjectLabel() + '</a>' + sep;
    if (current) {
      const units = unitLinks(current.group).map((a) => a.replace(' class="chip-link"', ''));
      if (units.length) html += units.join(' <span class="crumb-and">&amp;</span> ') + sep;
      html += '<span aria-current="page"></span>';
    } else {
      html += '<span aria-current="page">Notes</span>';
    }
    nav.innerHTML = html;
    if (current) nav.querySelector('[aria-current]').textContent = current.title;
    page.prepend(nav);
  }

  function buildTopicChrome() {
    const page = document.querySelector('.content .page') || document.querySelector('.content');
    if (!page) return;
    buildCrumbs(page);
    if (!current) return;
    const title = page.querySelector('.main-title');

    if (!page.querySelector('.topic-meta') && title) {
      // Plain facts side by side (the gaps come from the layout): level, Unit (a link to the
      // Unit's page), paper code, Unit name.
      const units = unitLinks(current.group);
      const meta = el('div', 'topic-meta ctl-in');
      meta.innerHTML =
        '<span class="chip ' + levelClass(current.group.level) + '"><b>' + current.group.level + '</b></span>' +
        '<span class="chip">' + (units.length ? units.join(' &amp; ') : current.group.unit) + '</span>' +
        '<span class="chip">' + current.group.code + '</span>' +
        '<span class="chip">' + current.group.name + '</span>';
      title.before(meta);
      title.classList.add('ctl-in');
    }

    // The ready-made PDF of these notes: pdf/<subject>/<page>.pdf, built by
    // tools/notes/build-pdfs.mjs.
    const meta = page.querySelector('.topic-meta');
    if (meta && !meta.querySelector('.pdf-download')) {
      const subject = window.NOTES_SUBJECT || 'physics';
      const pdf = el('a', 'pdf-download ctl-btn', DOWNLOAD_ICON + '<span>Download PDF</span>');
      pdf.href = pdfBase() + subject + '/' + current.file.replace(/\.html$/, '.pdf');
      pdf.download = (current.title + ' - ' + subject + ' notes.pdf').replace(/[\\/:*?"<>|]/g, '');
      meta.appendChild(pdf);
    }

    const heads = Array.from(page.querySelectorAll('h2.section-title'));
    heads.forEach(shapeSpecHeading);
    const used = new Set();
    heads.forEach((h) => {
      if (!h.id) {
        let id = slug(headText(h));
        while (used.has(id) || document.getElementById(id)) id += '-x';
        h.id = id;
      }
      used.add(h.id);
    });
    // The page's sections live in the sidebar now (buildSectionMenu), so drop any
    // contents box written into the page itself.
    const oldToc = page.querySelector('nav.toc');
    if (oldToc) oldToc.remove();
    buildSectionMenu(heads);
    addQuestionLinks(heads);
    addExplainers(heads);

    const i = flat.indexOf(current);
    const prev = flat[i - 1];
    const next = flat[i + 1];
    let pn = page.querySelector('.page-nav');
    if (!pn) {
      pn = el('nav', 'page-nav');
      page.appendChild(pn);
    }
    pn.setAttribute('aria-label', 'Previous and next topic');
    pn.innerHTML =
      (prev ? '<a class="prev" href="' + href(prev.file) + '"><small>‹ Previous</small><strong>' + prev.title + '</strong></a>' : '') +
      (next ? '<a class="next" href="' + href(next.file) + '"><small>Next ›</small><strong>' + next.title + '</strong></a>' : '');
  }

  /* ---------- Each spec point's questions in the bank ----------
     "41 questions →" at the right of a spec point's heading opens that spec point in the
     question bank (questions?s=<subject>&code=<code>). The counts come from the small
     data/notes-links-<subject>.json (tools/build-notes-links.py), never from the bank's own
     multi-MB files. They follow the bank's choice of past papers, AI practice or both. */
  function bankCode(shown, links, h) {
    // Maths numbers repeat in every unit, so its headings carry the bank code: data-code="P1.1.1".
    if (SUBJECT === 'maths') return (h && h.dataset.code) || null;
    const cp = /^CP\d+/.exec(shown);
    if (cp) return (links.cp || {})[cp[0]] || null;
    if (SUBJECT === 'physics') return /^S\d+$/.test(shown) ? shown : null;
    const prefix = { chemistry: 'C', biology: 'B', cs: 'CS', it: 'IT', 'it-edexcel': 'IT' }[SUBJECT];
    return prefix && /^\d+\.\d+$/.test(shown) ? prefix + shown : null;
  }
  function addQuestionLinks(heads) {
    const spec = heads.filter((h) => h.querySelector(':scope > .spec-badge'));
    if (!spec.length || location.protocol === 'file:') return;   // the PDF builder opens files
    fetch(new URL('data/notes-links-' + SUBJECT + '.json', ROOT).href, { cache: 'no-cache' })   // rebuilt with the bank
      .then((r) => (r.ok ? r.json() : null))
      .then((links) => {
        if (!links || !links.codes) return;
        let source = '';
        try { source = localStorage.getItem('ialqb_tb_source') || ''; } catch (e) { /* storage blocked: both */ }
        spec.forEach((h) => {
          if (h.querySelector('.sp-qlink')) return;
          const shown = specCode(h.querySelector(':scope > .spec-badge'));
          const code = bankCode(shown, links, h);
          const c = code && links.codes[code];
          if (!c) return;
          const n = source === 'past' ? c[0] : source === 'ai' ? c[1] : c[0] + c[1];
          if (!n) return;
          const words = n + (n === 1 ? ' question' : ' questions');
          const a = el('a', 'sp-qlink');
          a.href = new URL('questions?s=' + SUBJECT + '&code=' + encodeURIComponent(code), ROOT).href;
          a.innerHTML = '<span></span><span class="sp-qlink-arrow" aria-hidden="true">→</span>';
          a.firstChild.textContent = words;
          a.setAttribute('aria-label', words + ' on ' + shown + ' in the question bank');
          h.appendChild(a);
        });
      })
      .catch(() => { /* no counts: the headings stay as they are */ });
  }

  /* ---------- Each spec point's explainer video ----------
     data/explainers.json (tools/build-explainers.py) lists every spec point's video by page and
     heading id. A finished one starts folded under its heading, as a card with its cover, "Watch
     the explainer" and its length; a press opens and plays it, and from then on every video starts
     open (ialqb_video_open) until one is folded again. Open, a bar above the player holds
     "Hide the explainer 1:53" (folds the player away and pauses it) and the speed, 0.5x to 2x (remembered in ialqb_video_rate, for every video). The player
     shows the video's cover picture (explainer/<id>.jpg, its title card) and loads nothing more until
     play is pressed, so a page with fifteen of them stays light. The video comes from R2 at
     /explainer/<id>.mp4 (functions/explainer), or from YouTube when the entry carries a YouTube id
     (the cover is then YouTube's, and the YouTube player only loads on the first press).
     A spec point whose video is still being made gets a quiet "Explainer video: in progress" line;
     it becomes the player as soon as the file says the video is ready. */
  const PLAY_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6L12.6 8z" fill="currentColor"/></svg>';
  const RATES = [0.5, 1, 1.5, 2];
  const clock = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function videoRate() {
    let r = 1;
    try { r = parseFloat(localStorage.getItem('ialqb_video_rate')) || 1; } catch (e) { /* storage blocked */ }
    return RATES.indexOf(r) >= 0 ? r : 1;
  }
  function ytCommand(frame, func, args) {
    const f = frame && frame.querySelector('iframe');
    if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*');
  }
  // One speed for every explainer on the page: pressing a speed on any of them sets them all.
  function setVideoRate(rate) {
    try { localStorage.setItem('ialqb_video_rate', String(rate)); } catch (e) { /* storage blocked */ }
    document.querySelectorAll('.sp-video').forEach((box) => {
      box.querySelectorAll('.sp-video-speed button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.rate === rate)));
      const vid = box.querySelector('video');
      if (vid) vid.playbackRate = rate;
      ytCommand(box.querySelector('.sp-video-frame'), 'setPlaybackRate', [rate]);
    });
  }
  /* Previous / next video and auto-next. The videos run in order through a unit: down this page,
     then on to the unit's next topic page (the sidebar's order, NOTES_SITE), skipping spec points
     whose video is not made yet. Auto-next (ialqb_video_auto, on unless '0') plays the next one when
     a video ends, scrolling to it, and stops after the unit's last video. Going to another page
     leaves a note in sessionStorage so that page scrolls to the video (and plays it if the browser
     allows; otherwise its cover waits for a press). */
  const SKIP_ICON = (dir) => '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="' + (dir > 0
    ? 'M3.5 3.2v9.6L10.4 8zM11.2 3.2h1.8v9.6h-1.8z' : 'M12.5 3.2v9.6L5.6 8zM3 3.2h1.8v9.6H3z') + '" fill="currentColor"/></svg>';
  let explainerPages = null;   // data/explainers.json "pages", once loaded
  let explainerPage = '';      // this page as both lists name it ("notes/chemistry/11-kinetics")
  const unitVideos = {};       // data/unit-videos.json's units by key ("chem-4")
  const notesKey = (file) => (window.NOTES_DIR || 'pages/') + file.replace(/\.html$/, '');
  // Whether the videos start open: once a reader opens one, they all do, until one is folded again.
  function videoOpen() {
    try { return localStorage.getItem('ialqb_video_open') === '1'; } catch (e) { return false; }
  }
  function autoNext() {
    try { return localStorage.getItem('ialqb_video_auto') !== '0'; } catch (e) { return true; }
  }
  function setAutoNext(on) {
    try { localStorage.setItem('ialqb_video_auto', on ? '1' : '0'); } catch (e) { /* storage blocked */ }
    document.querySelectorAll('.sp-video-auto').forEach((b) => b.setAttribute('aria-pressed', String(on)));
  }
  const readyBoxes = () => Array.from(document.querySelectorAll('.sp-video:not(.is-wip)'));
  // A unit video's chapters follow the unit video's own order: the chapter before or after, here or
  // on another topic page (the intro has no spec point, so the first chapter has nothing before it).
  function unitNeighbour(box, dir) {
    const u = unitVideos[box.dataset.unit];
    const c = u && u.chapters[+box.dataset.chapter + dir];
    if (!c || !c[3] || !c[4]) return null;
    if (c[3] !== explainerPage) return { href: new URL(c[3], ROOT).href, anchor: c[4] };
    const head = document.getElementById(c[4]);
    const b = head && head.nextElementSibling;
    return b && b.classList.contains('sp-video') && !b.classList.contains('is-wip') ? { box: b } : null;
  }
  // The video before (dir -1) or after (+1) this one in its unit: { box } on this page,
  // { href, anchor } on another topic page of the same unit, or null at the unit's ends.
  function neighbour(box, dir) {
    if (box.dataset.unit) return unitNeighbour(box, dir);
    const boxes = readyBoxes().filter((b) => !b.dataset.unit);
    const i = boxes.indexOf(box);
    if (i >= 0 && boxes[i + dir]) return { box: boxes[i + dir] };
    if (!current || !explainerPages) return null;
    for (let j = flat.indexOf(current) + dir; flat[j] && flat[j].group === current.group; j += dir) {
      const p = explainerPages[notesKey(flat[j].file)] || {};
      const ready = Object.keys(p).filter((a) => p[a][1] > 0);
      if (ready.length) return { href: href(flat[j].file), anchor: dir > 0 ? ready[0] : ready[ready.length - 1] };
    }
    return null;
  }
  function playBox(box, play) {
    if (box.classList.contains('is-hidden')) box.querySelector('.sp-video-toggle').click();
    const head = box.previousElementSibling || box;
    const smooth = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    window.scrollTo({ top: head.getBoundingClientRect().top + window.scrollY - 84, behavior: smooth ? 'smooth' : 'auto' });
    const vid = box.querySelector('video');
    if (play && vid) vid.play().catch(() => { /* the browser wants a press first: the cover waits */ });
  }
  function goToVideo(n, play) {
    if (!n) return;
    readyBoxes().forEach((b) => {
      const vid = b.querySelector('video');
      if (vid && !vid.paused) vid.pause();
      ytCommand(b.querySelector('.sp-video-frame'), 'pauseVideo');
    });
    if (n.box) return playBox(n.box, play);
    try { sessionStorage.setItem('ialqb_video_go', JSON.stringify({ anchor: n.anchor, play: !!play })); } catch (e) { /* storage blocked */ }
    location.href = n.href + '#' + n.anchor;
  }
  function refreshVideoNav() {
    readyBoxes().forEach((box) => box.querySelectorAll('.sp-video-skip').forEach((b) => {
      b.disabled = !neighbour(box, +b.dataset.dir);
    }));
  }
  /* A unit video's chapter (data/unit-videos.json) gets the same block, built from
     unitChapter(): its cover is the chapter card, it plays the chapter's file from the chapter's
     start and stops at its end (or, with auto-next, goes on to the next chapter's block, as an
     explainer goes on to the next video). Seeking outside the chapter in the player lets the
     video play on freely. "Whole unit" opens videos.html at this chapter. */
  function unitChapter(u, i) {
    const c = u.chapters[i], f = u.files[c[5]];
    return { unit: u, i: i, code: c[0], file: f[0], start: c[6], end: c[7], v: [c[9], Math.max(1, Math.round(c[7] - c[6])), '', f[2]] };
  }
  function explainerBlock(v, base, shown, chap) {
    // [id, seconds, YouTube id or "", version]: the version (the upload's size) goes on the R2
    // addresses as ?v=, so a remade video is a new address Cloudflare has not cached yet.
    const id = v[0], secs = v[1], yt = v[2], ver = v[3] ? '?v=' + encodeURIComponent(v[3]) : '';
    const box = el('div', 'sp-video' + (secs ? '' : ' is-wip'));
    if (!secs) {
      box.innerHTML = '<p class="sp-video-wip"><span class="sp-video-mark" aria-hidden="true"></span>' +
        (SUBJECT === 'chemistry' ? 'Unit video' : 'Explainer video') + ': in progress</p>';
      return box;
    }
    const noun = chap ? 'video' : 'explainer';
    if (chap) {
      box.dataset.unit = chap.unit.key;
      box.dataset.chapter = String(chap.i);
    }
    const time = secs > 1 ? clock(secs) : '';
    const what = chap ? chap.unit.subject.replace(/^./, (s) => s.toUpperCase()) + ' ' + chap.unit.unit + ' video: spec point ' + shown
      : 'Explainer video: spec point ' + shown;
    const bar = el('div', 'sp-video-bar');
    // Folded (the start, until a video is opened: ialqb_video_open), the button is a card: the
    // video's cover, "Watch the explainer" and its length. Open, it is the bar's "Hide the explainer".
    const btn = el('button', 'sp-video-toggle',
      '<span class="sp-video-thumb" aria-hidden="true"><img alt="" loading="lazy" decoding="async"></span>' +
      '<span class="sp-video-play">' + PLAY_ICON + '</span><span class="sp-video-words"><span class="sp-video-label">Hide the ' + noun + '</span>' +
      (time ? '<span class="sp-video-time">' + time + '</span>' : '') +
      '<span class="sp-video-sub">' + (time ? time + ' · ' : '') + 'spec point ' + shown + '</span></span>');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', 'true');
    btn.querySelector('.sp-video-thumb img').src = yt ? 'https://i.ytimg.com/vi/' + encodeURIComponent(yt) + '/mqdefault.jpg'
      : new URL(base + id + '.jpg' + ver, ROOT).href;
    const speed = el('div', 'sp-video-speed', '<span class="sp-video-speed-name">Speed</span><div class="ctl-seg"></div>');
    speed.setAttribute('role', 'group');
    speed.setAttribute('aria-label', 'Playback speed');
    const rate = videoRate();
    RATES.forEach((r) => {
      const b = el('button');
      b.type = 'button';
      b.dataset.rate = String(r);
      b.textContent = r + '×';
      b.setAttribute('aria-pressed', String(r === rate));
      b.setAttribute('aria-label', r + ' times speed');
      b.addEventListener('click', () => setVideoRate(r));
      speed.lastChild.appendChild(b);
    });
    // Previous, next and auto-next, beside the speed.
    const nav = el('div', 'sp-video-nav');
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Other videos in this unit');
    [[-1, 'Previous video'], [1, 'Next video']].forEach(([dir, label]) => {
      const b = el('button', 'sp-video-skip', SKIP_ICON(dir));
      b.type = 'button';
      b.dataset.dir = String(dir);
      b.title = label;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', () => goToVideo(neighbour(box, dir), true));
      nav.appendChild(b);
    });
    const autoSeg = el('div', 'ctl-seg');
    const auto = el('button', 'sp-video-auto', 'Auto-next');
    auto.type = 'button';
    auto.title = 'Play the next video in this unit when this one ends';
    auto.setAttribute('aria-pressed', String(autoNext()));
    auto.addEventListener('click', () => setAutoNext(auto.getAttribute('aria-pressed') !== 'true'));
    autoSeg.appendChild(auto);
    nav.appendChild(autoSeg);
    const controls = el('div', 'sp-video-controls');
    controls.appendChild(nav);
    controls.appendChild(speed);
    if (chap) {
      const whole = el('a', 'sp-video-unit', 'Whole unit');
      whole.href = new URL('videos?u=' + encodeURIComponent(chap.unit.key) + '&c=' + encodeURIComponent(chap.code), ROOT).href;
      whole.title = 'The whole ' + chap.unit.unit + ' video, from this spec point, with every chapter listed';
      controls.appendChild(whole);
    }
    bar.appendChild(btn);
    bar.appendChild(controls);
    box.appendChild(bar);

    const frame = el('div', 'sp-video-frame');
    const frameId = 'spv-' + id.replace(/[^A-Za-z0-9-]/g, '-') + (chap ? '-u' : '');
    frame.id = frameId;
    btn.setAttribute('aria-controls', frameId);
    if (yt) {
      // YouTube: its cover and a play button until pressed, then the YouTube player (speed by its API).
      const cover = el('button', 'sp-video-cover', '<span class="sp-video-bigplay">' + PLAY_ICON + '</span>');
      cover.type = 'button';
      cover.style.backgroundImage = 'url("https://i.ytimg.com/vi/' + encodeURIComponent(yt) + '/hqdefault.jpg")';
      cover.setAttribute('aria-label', 'Play the ' + what.toLowerCase());
      cover.addEventListener('click', () => {
        const f = el('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yt) + '?autoplay=1&rel=0&enablejsapi=1';
        f.title = what;
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        f.allowFullscreen = true;
        f.addEventListener('load', () => setTimeout(() => ytCommand(frame, 'setPlaybackRate', [videoRate()]), 400));
        frame.replaceChildren(f);
      });
      frame.appendChild(cover);
    } else {
      const vid = el('video');
      vid.controls = true;
      vid.playsInline = true;
      vid.preload = 'none';
      vid.poster = new URL(base + id + '.jpg' + ver, ROOT).href;
      // A chapter: its file from the chapter's start (#t= is where the browser begins).
      vid.src = new URL(base + (chap ? chap.file : id) + '.mp4' + ver, ROOT).href + (chap ? '#t=' + chap.start : '');
      vid.setAttribute('aria-label', what);
      vid.addEventListener('play', () => { vid.playbackRate = videoRate(); });
      vid.addEventListener('ended', () => { if (autoNext()) goToVideo(neighbour(box, 1), true); });
      if (chap) {
        let free = false, own = false, last = 0;
        const toStart = () => { own = true; vid.currentTime = chap.start; };
        vid.addEventListener('play', () => {
          if (!free && (vid.currentTime < chap.start - 0.5 || vid.currentTime >= chap.end - 0.3)) toStart();
        });
        vid.addEventListener('seeked', () => {
          if (own) { own = false; return; }
          free = vid.currentTime < chap.start - 0.5 || vid.currentTime > chap.end;
        });
        vid.addEventListener('timeupdate', () => {
          const t = vid.currentTime;
          if (!free && last < chap.end - 0.15 && t >= chap.end - 0.15 && t - chap.end < 3) {
            vid.pause();
            if (autoNext()) goToVideo(neighbour(box, 1), true);
          }
          last = t;
        });
      }
      // The player's own menu can change the speed too: keep the buttons in step.
      vid.addEventListener('ratechange', () => {
        if (RATES.indexOf(vid.playbackRate) >= 0 && vid.playbackRate !== videoRate()) setVideoRate(vid.playbackRate);
      });
      frame.appendChild(vid);
    }
    box.appendChild(frame);

    const fold = (open) => {
      frame.hidden = !open;
      controls.hidden = !open;
      box.classList.toggle('is-hidden', !open);
      btn.setAttribute('aria-expanded', String(open));
      btn.querySelector('.sp-video-label').textContent = (open ? 'Hide the ' : 'Watch the ') + noun;
    };
    if (!videoOpen()) fold(false);
    btn.addEventListener('click', (e) => {
      const open = frame.hidden;
      fold(open);
      if (!open) {
        const vid = frame.querySelector('video');
        if (vid) vid.pause();
        ytCommand(frame, 'pauseVideo');
      }
      // Pressed by the reader (not opened by the previous / next buttons): remembered for every
      // video, and opening one plays it.
      if (!e.isTrusted) return;
      try { localStorage.setItem('ialqb_video_open', open ? '1' : '0'); } catch (err) { /* storage blocked */ }
      if (open) {
        const vid = frame.querySelector('video');
        const cover = frame.querySelector('.sp-video-cover');
        if (vid) vid.play().catch(() => { /* the browser wants a press on the player itself */ });
        else if (cover) cover.click();
      }
    });
    return box;
  }
  function addExplainers(heads) {
    const spec = heads.filter((h) => h.id && h.querySelector(':scope > .spec-badge'));
    if (!spec.length || location.protocol === 'file:') return;   // the PDF builder opens files
    // This page as data/explainers.json names it: its path from the site root, without ".html".
    const page = decodeURIComponent(location.pathname).slice(decodeURIComponent(ROOT.pathname).length).replace(/\.html$/, '');
    explainerPage = page;
    const getJson = (file) => fetch(new URL(file, ROOT).href, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([getJson('data/explainers.json'), getJson('data/unit-videos.json')])
      .then(([data, uv]) => {
        const here = (data && data.pages && data.pages[page]) || {};
        // This page's spec points that are a unit video's chapter: heading id -> unitChapter().
        const chapters = {};
        ((uv && uv.units) || []).forEach((u) => {
          unitVideos[u.key] = u;
          u.chapters.forEach((c, i) => { if (c[3] === page && c[4]) chapters[c[4]] = unitChapter(u, i); });
        });
        if (!Object.keys(here).length && !Object.keys(chapters).length) return;
        if (!document.querySelector('link[href*="css/explainer.css"]')) {
          const css = el('link');
          css.rel = 'stylesheet';
          css.href = new URL('css/explainer.css?v=20261216-ui1', ROOT).href;
          document.head.appendChild(css);
        }
        explainerPages = (data && data.pages) || {};
        spec.forEach((h) => {
          const chap = chapters[h.id];
          const v = chap ? chap.v : here[h.id];
          const after = h.nextElementSibling;
          if (!v || (after && after.classList.contains('sp-video'))) return;
          const base = chap ? uv.base || 'explainer/' : data.base || 'explainer/';
          h.insertAdjacentElement('afterend', explainerBlock(v, base, specCode(h.querySelector(':scope > .spec-badge')), chap));
        });
        refreshVideoNav();
        // Arrived from the previous or next topic page's video buttons (or auto-next): go to that video.
        let go = null;
        try { go = JSON.parse(sessionStorage.getItem('ialqb_video_go') || 'null'); sessionStorage.removeItem('ialqb_video_go'); } catch (e) { /* storage blocked */ }
        const target = go && document.getElementById(go.anchor);
        const box = target && target.nextElementSibling;
        if (box && box.classList.contains('sp-video') && !box.classList.contains('is-wip')) setTimeout(() => playBox(box, go.play), 300);
      })
      .catch(() => { /* no list: no video blocks */ });
  }

  /* ---------- A whole unit's notes as one PDF ----------
     pdf/<subject>/unit-1.pdf and so on, built by tools/notes/build-pdfs.mjs from the topic PDFs
     (which leave out the interactive diagrams). The file name follows the unit's label. */
  // Where the ready-made PDFs are: pdf/ on the site, or the folder a subject's notes script names
  // (Computer Science and IT keep theirs in the extra bank).
  const pdfBase = () => window.NOTES_PDF_BASE || new URL('pdf/', ROOT).href;
  const DOWNLOAD_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.5v9m0 0-3.6-3.6M10 12.5l3.6-3.6M4 16h12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function unitPdf(g, cls) {
    const subject = window.NOTES_SUBJECT || 'physics';
    const file = g.unit.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.pdf';
    const a = el('a', cls, DOWNLOAD_ICON);
    a.href = pdfBase() + subject + '/' + file;
    a.download = (g.unit + ' ' + g.name + ' - ' + subject + ' notes.pdf').replace(/[\\/:*?"<>|&]/g, '').replace(/\s+/g, ' ');
    const words = 'Download all of ' + g.unit + ' (' + g.name.replace(/&/g, 'and') + ') as one PDF';
    a.title = words;
    a.setAttribute('aria-label', words);
    return a;
  }

  // One topic's notes as a PDF (pdf/<subject>/<page>.pdf), for the icon beside it in the sidebar.
  function pagePdf(file, title) {
    const subject = window.NOTES_SUBJECT || 'physics';
    const a = el('a', 'nav-page-pdf', DOWNLOAD_ICON);
    a.href = pdfBase() + subject + '/' + file.replace(/\.html$/, '.pdf');
    a.download = (title + ' - ' + subject + ' notes.pdf').replace(/[\\/:*?"<>|&]/g, '').replace(/\s+/g, ' ');
    const words = 'Download ' + title.replace(/&/g, 'and') + ' as a PDF';
    a.title = words;
    a.setAttribute('aria-label', words);
    return a;
  }

  /* ---------- Home page unit cards ---------- */
  function buildUnitGrid() {
    const grid = document.querySelector('[data-fill="units"]');
    if (!grid) return;
    grid.innerHTML = '';
    SITE.forEach((g) => {
      const kind = g.level === 'AS' ? 'as' : g.level === 'A2' ? 'a2' : 'prac';
      const card = el('section', 'unit-card ' + kind);
      // The level in the subject colour beside the Unit, and the Unit's name under them.
      card.innerHTML = '<header><h3><span class="unit-level">' + g.level + '</span><span>' + g.unit + '</span></h3>' +
        '<p class="unit-name">' + g.name + '</p></header>';
      card.querySelector('header').title = g.name;
      card.querySelector('header').appendChild(unitPdf(g, 'unit-pdf'));
      const ul = el('ul');
      g.pages.forEach(([file, title, blurb]) => {
        const li = el('li');
        li.innerHTML = '<a href="' + href(file) + '"><strong>' + title + '</strong><span>' + blurb + '</span></a>';
        ul.appendChild(li);
      });
      card.appendChild(ul);
      grid.appendChild(card);
    });
  }

  /* ---------- Step-by-step derivations ----------
     <div class="derive" data-title="Deriving ..." data-spec="derive|use|off">
       <div class="step"> ... </div> ...
     </div> */
  const SPEC_TAGS = {
    derive: ['req', 'Spec: you must be able to derive this'],
    use: ['use', 'Derivation not required: you only need to use the result'],
    off: ['offspec', 'Not part of the Edexcel spec']
  };
  function buildDerivations() {
    document.querySelectorAll('.derive').forEach((box) => {
      if (box.dataset.ready) return;
      box.dataset.ready = '1';
      const steps = Array.from(box.querySelectorAll(':scope > .step'));
      const head = el('div', 'derive-head');
      const t = el('span', 'derive-title');
      t.textContent = box.dataset.title || 'Derivation';
      head.appendChild(t);
      // The derive/use/off labels describe physics derivations; other subjects
      // use these blocks for step-through processes, so they get no label.
      const spec = (window.NOTES_SUBJECT || 'physics') === 'physics' && SPEC_TAGS[box.dataset.spec];
      if (spec) head.appendChild(el('span', 'tag ' + spec[0], spec[1]));
      const wrap = el('div', 'derive-steps');
      steps.forEach((s) => wrap.appendChild(s));
      box.prepend(head);
      box.appendChild(wrap);
      if (steps.length < 2) return;

      box.classList.add('js');
      const controls = el('div', 'derive-controls');
      const next = el('button', 'btn ctl-btn ctl-btn-solid', 'Next step');
      const all = el('button', 'btn ghost ctl-btn', 'Show all');
      const reset = el('button', 'btn ghost ctl-btn', 'Reset');
      const count = el('span', 'derive-count');
      [next, all, reset].forEach((b) => (b.type = 'button'));
      controls.append(next, all, reset, count);
      box.appendChild(controls);

      let shown = 1;
      const render = (animateFrom) => {
        steps.forEach((s, i) => {
          s.classList.toggle('hidden', i >= shown);
          s.classList.toggle('revealed', animateFrom != null && i >= animateFrom && i < shown);
        });
        count.textContent = 'Step ' + shown + ' of ' + steps.length;
        next.disabled = all.disabled = shown >= steps.length;
      };
      next.addEventListener('click', () => {
        if (shown < steps.length) { shown++; render(shown - 1); }
      });
      all.addEventListener('click', () => { const from = shown; shown = steps.length; render(from); });
      reset.addEventListener('click', () => { shown = 1; render(); });
      render();
    });
  }

  /* ---------- Quick-check multiple choice ----------
     <div class="mcq"><p class="mcq-q">..</p><div class="mcq-options">
       <button data-why="why it is wrong">..</button><button data-correct>..</button></div>
       <div class="mcq-why">..</div></div>
     A wrong answer shows its data-why under the options. The explanation that opens with the right
     answer (and in print) ends with every wrong option and why it is wrong. */
  function buildQuizzes() {
    document.querySelectorAll('.mcq').forEach((q) => {
      if (q.dataset.ready) return;
      q.dataset.ready = '1';
      if (!q.querySelector('.mcq-label')) q.prepend(el('span', 'mcq-label', q.dataset.label || 'Quick check'));
      const options = Array.from(q.querySelectorAll('.mcq-options button'));
      const wrong = options.filter((b) => !b.hasAttribute('data-correct') && b.dataset.why);
      const box = q.querySelector('.mcq-options');
      const miss = el('p', 'mcq-miss');
      miss.setAttribute('aria-live', 'polite');
      if (box) box.after(miss);
      const why = q.querySelector('.mcq-why');
      if (why && wrong.length && !why.querySelector('.mcq-others')) {
        why.appendChild(el('p', 'mcq-others-h', 'Why the other answers are wrong'));
        const ul = el('ul', 'mcq-others');
        wrong.forEach((b) => {
          const li = document.createElement('li');
          const o = el('span', 'mcq-others-o');
          b.childNodes.forEach((n) => o.appendChild(n.cloneNode(true)));
          li.append(o, ' ' + b.dataset.why);
          ul.appendChild(li);
        });
        why.appendChild(ul);
      }
      options.forEach((b) => {
        b.type = 'button';
        b.addEventListener('click', () => {
          if (q.classList.contains('done')) return;
          if (b.hasAttribute('data-correct')) {
            b.classList.add('correct');
            q.classList.add('done');
          } else {
            b.classList.remove('wrong');
            void b.offsetWidth;
            b.classList.add('wrong');
            miss.textContent = b.dataset.why || '';
          }
        });
      });
    });
  }

  /* ---------- Printing ----------
     Printing (or "Save as PDF" from the print menu, also on iPhone and iPad) gets
     the whole page: every worked solution open, in light mode. The print styles in
     styles.css hide the sidebar and the interactive diagrams. build-pdfs.mjs fires
     the same event when it makes the downloadable PDFs. */
  function setUpPrinting() {
    const root = document.documentElement;
    let opened = [];
    let theme = null;
    window.addEventListener('beforeprint', () => {
      opened = Array.from(document.querySelectorAll('.content details:not([open])'));
      opened.forEach((d) => (d.open = true));
      theme = root.dataset.theme;
      root.dataset.theme = 'light';
    });
    window.addEventListener('afterprint', () => {
      opened.forEach((d) => (d.open = false));
      opened = [];
      if (theme) root.dataset.theme = theme;
      else delete root.dataset.theme;
    });
  }

  function init() {
    setUpPrinting();
    buildSidebar();
    buildTopicChrome();
    buildUnitGrid();
    buildDerivations();
    buildQuizzes();
    if (location.hash) {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) setTimeout(() => target.scrollIntoView(), 0);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
