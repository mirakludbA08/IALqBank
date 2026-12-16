/* IAL Prep — the navigation bar along the top of every page.
   One menu per subject. On a wide screen each opens a panel of columns under the bar: the
   question bank's Units, the notes pages Unit by Unit, and the past papers, study report and
   paper-code guide. On a phone the bar shows a Menu button that opens the same menus as a
   full-screen list, one subject open at a time. "Continue" goes back to the topic and question
   last used in the question bank (saved by js/topicbank.js). The page's footer (support address,
   the AI notice, Privacy) is put at the end of every page here too.
   Built from js/sitemap.js. Load both with defer, sitemap.js first, and css/nav.css. */
(function () {
  'use strict';

  const SITE = window.IALQB_SITE;
  if (!SITE) return;
  const ORDER = ['physics', 'chemistry', 'biology', 'maths', 'it', 'cs'];
  // IT is taught to two boards, kept as two subjects that share a family in js/sitemap.js:
  // Cambridge 9626 ('it') and Edexcel ('it-edexcel'). The menu has one IT, whose panel opens with a
  // switch between them; the home page's IT card has the same switch (js/landing.js). The board
  // last used is kept in ialqb_board_<family>, so both open at it.
  const familyOf = (key) => {
    const f = SITE[key] && SITE[key].family;
    return f ? Object.keys(SITE).filter((k) => SITE[k].family === f) : [key];
  };
  // CRAZY mode (the old design, set by js/theme.js): the bar is built as the old design built it.
  const OG = window.IALQB_OG === true;
  // Subjects with a unit video on videos.html, and the unit it opens at (add one as each goes live).
  const UNIT_VIDEOS = { physics: 'phys-1', chemistry: 'chem-1', biology: 'biol-1', maths: 'math-P1' };
  const src = document.currentScript && document.currentScript.src;
  const ROOT = src ? new URL('../', src) : new URL('./', location.href);
  // Links use the address ialprep.com serves a page at (/questions, /pages/, /pages/Motion), so
  // following one never goes through a redirect. tools/serve.py serves them the same way locally.
  const clean = (href) => href.replace(/(\/)index\.html(?=[?#]|$)/, '$1').replace(/\.html(?=[?#]|$)/, '');
  const link = (path) => clean(new URL(path, ROOT).href);
  const wide = window.matchMedia('(min-width: 901px)');
  const params = new URLSearchParams(location.search);
  // This page's file name. ialprep.com serves pages without ".html" (/questions), so it is added back.
  const file = ((last) => (!last ? 'index.html' : /\.html$/.test(last) ? last : last + '.html'))(
    decodeURIComponent(location.pathname.split('/').pop() || ''));
  // An address without ".html" or "index.html", to compare pages however they were reached.
  const plain = (path) => path.replace(/index\.html$/, '').replace(/\.html$/, '');
  const appPage = /^(questions|papers|report)\.html$/.test(file);

  // The subject this page belongs to, if any: notes pages set NOTES_SUBJECT, and the question
  // bank, papers and report pages carry it as ?s= (Physics when it is missing, as they do).
  const pageSubject = window.NOTES_SUBJECT || (SITE[params.get('s')] ? params.get('s') : (appPage ? 'physics' : null));

  const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } };

  /* Until 2026-12-16 the site's IT was Edexcel's, saved under "it"; from then "it" is Cambridge 9626
     and Edexcel IT is "it-edexcel". Once per browser, whatever was saved for Edexcel IT (its
     question ids start WIT1) moves to "it-edexcel", so a student's ticks, reviews and place stay
     with the board they belong to. */
  (function moveEdexcelIt() {
    try {
      if (localStorage.getItem('ialqb_it_split')) return;
      const E = 'it-edexcel';
      const isEdx = (id) => /^WIT1/.test(String(id));
      const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      let moved = 0;
      ['ialqb_tb_done_', 'ialqb_tb_later_', 'ialqb_tb_sel_', 'ialqb_papers_done_'].forEach((p) => {
        const old = readJson(p + 'it');
        if (!Array.isArray(old) || !old.some(isEdx)) return;
        const mine = readJson(p + E);
        const into = Array.isArray(mine) ? mine : [];
        old.filter(isEdx).forEach((id) => { if (into.indexOf(id) < 0) into.push(id); });
        write(p + E, into);
        write(p + 'it', old.filter((id) => !isEdx(id)));
        moved++;
      });
      const rev = readJson('ialqb_review_it');
      if (rev && typeof rev === 'object' && !Array.isArray(rev) && Object.keys(rev).some(isEdx)) {
        const into = readJson('ialqb_review_' + E) || {};
        Object.keys(rev).filter(isEdx).forEach((id) => { into[id] = rev[id]; delete rev[id]; });
        write('ialqb_review_' + E, into);
        write('ialqb_review_it', rev);
      }
      // Progress counts and the places last studied, when they are Edexcel's.
      const done = readJson('ialqb_tb_done_' + E) || [];
      const cam = (readJson('ialqb_tb_done_it') || []).length;
      if (moved && done.length && !cam) {
        ['ialqb_tb_progress_', 'ialqb_tb_total_'].forEach((p) => {
          const v = localStorage.getItem(p + 'it');
          if (v != null) { localStorage.setItem(p + E, v); localStorage.removeItem(p + 'it'); }
        });
      }
      const OLD_NOTES = /^notes\/it\/(0[1-9]|1[0-9])-(hardware-and-software|networks|the-online-environment|it-systems|data-and-databases|wider-issues|understanding-the-functionality-of-html|understanding-the-functionality-of-css|understanding-the-functions-of-javascript|designing-web-pages|the-semantic-web|manipulating-data|enabling-technologies|using-it-systems-in-organisations|systems-development|emerging-technologies|use-of-features-of-database-solutions|relational-database-concepts|database-solutions)\.html/;
      const fix = (p) => {
        if (!p || p.s !== 'it') return null;
        if (p.kind === 'notes' && OLD_NOTES.test(p.href || '')) return Object.assign({}, p, { s: E, href: p.href.replace('notes/it/', 'notes/' + E + '/') });
        if (p.kind === 'papers' && /\bWIT1|Unit \d/.test(p.name || '')) return Object.assign({}, p, { s: E, href: String(p.href || '').replace('s=it', 's=' + E) });
        if (isEdx(p.item || '')) return Object.assign({}, p, { s: E });
        return null;
      };
      ['ialqb_last', 'ialqb_place_it', 'ialqb_last_it'].forEach((k) => {
        const v = readJson(k);
        const f = fix(v && v.s ? v : v ? Object.assign({ s: 'it' }, v) : null);
        if (!f) return;
        if (k === 'ialqb_last') write(k, f);
        else { if (!v.s) delete f.s; write(k.replace(/it$/, E), f); localStorage.removeItem(k); }
      });
      // The study planner's saved exams and tests: an Edexcel unit (WIT11 to WIT14) is Edexcel IT's.
      const plan = readJson('ialqb_plan');
      if (plan && typeof plan === 'object') {
        let changed = false;
        ['exams', 'tests'].forEach((k) => (Array.isArray(plan[k]) ? plan[k] : []).forEach((x) => {
          if (x && x.s === 'it' && /^WIT1/.test(String(x.u))) { x.s = E; changed = true; }
        }));
        if (changed) { write('ialqb_plan', plan); localStorage.removeItem('ialqb_plan_day'); }
      }
      localStorage.setItem('ialqb_it_split', '1');
    } catch (e) { /* storage blocked: nothing to move */ }
  })();

  // The board in use in each family: this page's when it is one of them, else the one last used.
  const boardOf = (key) => {
    const fam = familyOf(key);
    if (fam.length < 2) return key;
    if (fam.indexOf(pageSubject) >= 0) return pageSubject;
    let saved = null;
    try { saved = localStorage.getItem('ialqb_board_' + SITE[key].family); } catch (e) { /* storage blocked */ }
    return fam.indexOf(saved) >= 0 ? saved : fam[0];
  };
  if (pageSubject && familyOf(pageSubject).length > 1) {
    try { localStorage.setItem('ialqb_board_' + SITE[pageSubject].family, pageSubject); } catch (e) { /* storage blocked */ }
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  const CHEVRON = '<svg class="site-nav-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ARROW = '<svg class="site-nav-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const MENU = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const CLOSE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  // The light / dark switch names the mode it turns on: a sun for light mode, a moon for dark mode.
  const SUN = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 12.2A6 6 0 0 1 7.8 4.5a6 6 0 1 0 7.7 7.7z"/></svg>';
  const SLIDERS = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h7.5M15.5 6H17M3 14h1.5M9.5 14H17"/><circle cx="13" cy="6" r="2.2"/><circle cx="7" cy="14" r="2.2"/></svg>';
  const CALENDAR = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 5.5h13v11h-13zM3.5 9h13M7 3.5v3.5M13 3.5v3.5"/><path d="m7.5 12.5 1.8 1.8 3.4-3.6"/></svg>';

  /* The planner (planner.html): its link says how many of today's tasks are left, from the list
     js/plan.js keeps for the day (ialqb_plan_day) and what has been marked since (ialqb_activity),
     by the same rule as IALQB_PLAN.progress there. */
  function plannerLeft() {
    const day = readJson('ialqb_plan_day');
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (!day || day.date !== today || !Array.isArray(day.tasks) || !readJson('ialqb_plan')) return null;
    const act = ((readJson('ialqb_activity') || {})[today]) || {};
    const ticked = Array.isArray(day.ticked) ? day.ticked : [];
    return day.tasks.filter((t) => {
      if (t.type === 'exam' || ticked.indexOf(t.id) >= 0) return false;
      const a = act[t.s] || {};
      if (t.type === 'review') {
        if ((a._r || 0) >= t.n) return false;
        // Nothing left due after some reviewing counts as done, as in js/plan.js.
        const q = readJson('ialqb_review_' + t.s) || {};
        const left = Object.keys(q).filter((id) => q[id] && String(q[id].due) <= today).length;
        return !(a._r > 0 && !left);
      }
      if (t.type === 'paper') return !((a._m || []).indexOf(t.u) >= 0 || (a._p || []).some((p) => String(p).indexOf(t.u) === 0));
      return (t.pts || []).reduce((n, c) => n + (a[c] > 0 ? a[c] : 0), 0) < t.n;
    }).length;
  }
  function plannerLink() {
    const a = el('a', 'site-nav-planner');
    a.href = link('planner.html');
    a.innerHTML = CALENDAR + '<span class="site-nav-planner-t">Planner</span>';
    const n = el('span', 'site-nav-planner-n');
    a.appendChild(n);
    const paint = () => {
      const left = plannerLeft();
      n.textContent = left ? left + ' left' : '';
      n.hidden = !left;
      a.setAttribute('aria-label', left ? 'Planner, ' + left + (left === 1 ? ' task' : ' tasks') + ' left today' : 'Planner');
    };
    paint();
    // js/plan.js says when today's list is made or ticked; the question bank when a question is
    // marked; another tab through the browser's storage event.
    let t = 0;
    const later = () => { clearTimeout(t); t = setTimeout(paint, 60); };
    window.addEventListener('ialqb:planday', later);
    window.addEventListener('ialqb:mark', later);
    window.addEventListener('storage', (e) => { if (!e.key || /^ialqb_(plan|activity)/.test(e.key)) later(); });
    a.title = 'Study planner';
    if (file === 'planner.html') a.setAttribute('aria-current', 'page');
    return a;
  }

  function themeButton() {
    const T = window.IALQB_THEME;
    if (!T) return null;
    const b = el('button', 'site-nav-theme');
    b.type = 'button';
    const paint = (theme) => {
      const light = theme === 'light';
      b.innerHTML = (light ? MOON : SUN) + '<span>' + (light ? 'Dark mode' : 'Light mode') + '</span>';
      b.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
      b.title = light ? 'Dark mode' : 'Light mode';
    };
    paint(T.get());
    T.onChange(paint);
    b.addEventListener('click', () => T.toggle());
    return b;
  }

  const bankUrl = (key, unit) => link('questions.html?s=' + key + (unit ? '&unit=' + encodeURIComponent(unit) : ''));

  // A link is the current page when it opens this notes page, or this subject's papers page
  // or study report.
  function isHere(href) {
    const u = new URL(href);
    if (plain(u.pathname) !== plain(location.pathname)) return false;
    const s = u.searchParams.get('s');
    if (!s) return true;
    return (file === 'papers.html' || file === 'report.html') && s === (params.get('s') || 'physics');
  }

  // A menu link: its title, and under it how much of that Unit is done, when there is any.
  function item(href, title, note) {
    const li = el('li');
    const a = el('a', 'site-nav-link');
    a.href = href;
    a.appendChild(el('span', 'site-nav-link-title', title));
    if (note) a.appendChild(el('span', 'site-nav-link-note', note));
    if (isHere(href)) a.setAttribute('aria-current', 'page');
    li.appendChild(a);
    return li;
  }

  // kind: a small word after the title ("Unit 1" + "notes"), for the notes columns.
  function column(id, title, items, kind) {
    const col = el('section', 'site-nav-col');
    const head = el('span', 'site-nav-col-title', title);
    if (kind) head.appendChild(el('span', 'site-nav-col-kind', ' ' + kind));
    head.id = id;
    const ul = el('ul', 'site-nav-links');
    ul.setAttribute('aria-labelledby', id);
    items.forEach((li) => ul.appendChild(li));
    col.append(head, ul);
    return col;
  }

  /* Maths has 14 Units, too many for a column each: one column per strand (Pure, Further Pure,
     Mechanics, Statistics, Decision), and under each Unit its questions and its notes (the notes
     open at the Unit's first topic; the notes sidebar lists the rest). */
  function mathsColumns(s, prog) {
    const notesOf = {};
    (s.notes || []).forEach((g) => { notesOf[g.unit.replace(/^Unit\s+/, '')] = g; });
    return s.bank.map((group, gi) => {
      const col = el('section', 'site-nav-col');
      const head = el('span', 'site-nav-col-title', group.name);
      head.id = 'site-nav-maths-strand-' + gi;
      const ul = el('ul', 'site-nav-links');
      ul.setAttribute('aria-labelledby', head.id);
      group.units.forEach((u) => {
        const li = el('li', 'site-nav-unit');
        const name = el('span', 'site-nav-unit-name');
        name.append(el('b', null, u[0]), ' ' + u[1]);
        name.id = 'site-nav-maths-' + u[0];
        const row = el('div', 'site-nav-unit-links');
        row.setAttribute('role', 'group');
        row.setAttribute('aria-labelledby', name.id);
        const q = el('a', 'site-nav-link');
        q.href = bankUrl('maths', u[0]);
        q.appendChild(el('span', 'site-nav-link-title', 'Questions'));
        const done = doneNote((prog.units || {})[u[0]]);
        if (done) q.appendChild(el('span', 'site-nav-link-note', done));
        row.appendChild(q);
        const g = notesOf[u[0]];
        if (g && g.pages.length) {
          const n = el('a', 'site-nav-link');
          n.href = link(s.notesDir + g.pages[0][0]);
          n.appendChild(el('span', 'site-nav-link-title', 'Notes'));
          n.appendChild(el('span', 'site-nav-link-note site-nav-link-count', g.pages.length + ' topics'));
          if (g.pages.some((p) => isHere(link(s.notesDir + p[0])))) n.setAttribute('aria-current', 'page');
          row.appendChild(n);
        }
        li.append(name, row);
        ul.appendChild(li);
      });
      col.append(head, ul);
      return col;
    });
  }

  // Questions marked done, per Unit, as the question bank last saved them.
  function progressOf(key) {
    return readJson('ialqb_tb_progress_' + key) || { units: {}, all: null };
  }
  const doneNote = (p) => (p && p[0] ? p[0].toLocaleString() + ' of ' + p[1].toLocaleString() + ' done' : null);

  function panel(key) {
    const box = el('div', 'site-nav-panel');
    box.id = 'site-nav-panel-' + key;
    box.dataset.navSubject = key;
    box.dataset.subject = key;   // the subject's accent (css/control.css)
    box.hidden = true;
    const fam = familyOf(key);
    if (fam.length < 2) { fillPanel(box, key); return box; }

    // A subject taught to two boards: a switch, then each board's columns, one shown at a time.
    const on = boardOf(key);
    const sw = el('div', 'site-nav-boards');
    sw.setAttribute('role', 'group');
    sw.setAttribute('aria-label', SITE[key].label + ': exam board');
    box.appendChild(sw);
    const parts = fam.map((k) => {
      const b = el('button', 'site-nav-board-pick', SITE[k].boardName || SITE[k].label);
      b.type = 'button';
      b.dataset.pick = k;
      sw.appendChild(b);
      const part = el('div', 'site-nav-board');
      part.dataset.board = k;
      fillPanel(part, k);
      box.appendChild(part);
      return [b, part];
    });
    const show = (k, keep) => {
      parts.forEach(([b, part]) => {
        b.setAttribute('aria-pressed', String(b.dataset.pick === k));
        part.hidden = part.dataset.board !== k;
      });
      if (keep) {
        try { localStorage.setItem('ialqb_board_' + SITE[key].family, k); } catch (e) { /* storage blocked */ }
        // The home page's IT card follows (js/landing.js), and this follows the card.
        window.dispatchEvent(new CustomEvent('ialqb-board', { detail: { family: SITE[key].family, board: k } }));
      }
    };
    sw.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.pick, true); });
    window.addEventListener('ialqb-board', (e) => {
      if (e.detail && e.detail.family === SITE[key].family && fam.indexOf(e.detail.board) >= 0) show(e.detail.board, false);
    });
    show(on, false);
    return box;
  }

  // One subject's columns and foot, in box (a panel, or one board's part of it).
  function fillPanel(box, key) {
    const s = SITE[key];
    const prog = progressOf(key);
    const cols = el('div', 'site-nav-cols');
    if (key === 'maths') {
      box.classList.add('is-strands');
      mathsColumns(s, prog).forEach((c) => cols.appendChild(c));
    } else s.bank.forEach((group, gi) => {
      const isMaths = key === 'maths';
      cols.appendChild(column('site-nav-' + key + '-bank-' + gi, group.name, group.units.map((u) => item(
        bankUrl(key, u[0]),
        isMaths ? u[1] : (s.unitWord || 'Unit') + ' ' + u[0],
        doneNote((prog.units || {})[u[0]])
      ))));
    });

    // Every link is listed by its title alone. The practical notes page joins "Papers and more".
    const practical = [];
    (key === 'maths' ? [] : s.notes || []).forEach((g, gi) => {
      const pages = g.pages.map((p) => item(link(s.notesDir + p[0]), p[1]));
      if (/practical/i.test(g.name)) { practical.push(...pages); return; }
      cols.appendChild(column('site-nav-' + key + '-notes-' + gi, g.unit, pages, 'notes'));
    });

    // A subject without unit pages or a study report (IT) has the past papers alone here.
    const more = [];
    if (s.unitPages !== false) more.push(item(link(key + '/'), 'Units at a glance'));
    more.push(item(link('papers.html?s=' + key), 'Past papers'));
    if (s.report) more.push(item(link('report.html?s=' + key), 'Study report'));
    // The code lab (lab.html): write and run code, for the subjects that have one.
    if (s.lab) more.push(item(link('lab.html?s=' + key), 'Code lab'));
    // The unit videos page (videos.html), for subjects that have a unit video so far.
    const unitVideo = UNIT_VIDEOS[key];
    if (unitVideo) more.push(item(link('videos.html?u=' + unitVideo), 'Unit videos'));
    more.push(...practical);
    cols.appendChild(column('site-nav-' + key + '-more', 'Papers and more', more));
    box.appendChild(cols);

    const foot = el('div', 'site-nav-foot');
    const all = el('a', 'site-nav-all');
    all.href = bankUrl(key);
    all.innerHTML = '<span></span>' + ARROW;
    all.firstChild.textContent = 'All ' + s.label + ' questions';
    foot.appendChild(all);
    const side = el('div', 'site-nav-foot-side');
    if (prog.all && prog.all[0]) side.appendChild(el('span', 'site-nav-foot-progress', doneNote(prog.all) + ' in the question bank'));
    if (s.notesHome) {
      const n = el('a', null, s.label + ' notes home');
      n.href = link(s.notesHome);
      side.appendChild(n);
    }
    foot.appendChild(side);
    box.appendChild(foot);
  }

  /* ---------- Where you left off ----------
     The last place studied is one of three kinds: a question in the question bank (saved by
     js/topicbank.js as kind 'bank'), a section of a notes page, or the past papers page with
     its filters (both saved below). ialqb_last holds the latest place in any subject, for
     Continue here and on the landing page; ialqb_place_<subject> the latest in each subject,
     for picking up a subject where it was left. */
  // The topics chosen in the bank: paths when there are several, otherwise the one path.
  const bankTopics = (p) => (p.paths && p.paths.length ? p.paths : p.path && p.path.length ? [p.path.join(' > ')] : []);
  const PLACE = {
    href(p) {
      if (p.kind === 'notes') return link(p.href) + (p.section ? '#' + p.section : '');
      if (p.kind === 'papers') return link(p.href);
      let h = 'questions.html?s=' + p.s;
      bankTopics(p).forEach((k) => { h += '&t=' + encodeURIComponent(k); });
      if (p.item) h += '&at=' + encodeURIComponent(p.item);
      return link(h);
    },
    // [short label for the button, a sentence for its tooltip and the landing page]
    describe(p) {
      const label = SITE[p.s].label;
      if (p.kind === 'notes') return [label + ' notes', label + ' notes: ' + (p.name || 'notes') + (p.sectionName ? ', ' + p.sectionName : '')];
      if (p.kind === 'papers') return [label + ' papers', label + ' past papers' + (p.name ? ' (' + p.name + ')' : '')];
      const where = PLACE.parts(p).where;
      return [label, label + ' question bank: ' + where + (p.name ? ', at "' + p.name + '"' : '')];
    },
    // The same in three parts, for the landing page's card: what it is, where in it, and the
    // question or section reached.
    parts(p) {
      const label = SITE[p.s].label;
      if (p.kind === 'notes') return { what: label + ' notes', where: p.name || '', at: p.sectionName || '' };
      if (p.kind === 'papers') return { what: label + ' past papers', where: p.name || '', at: '' };
      // The readable names the bank saves with the place; for a place saved before it did, a spec
      // point's key ("S25 - a be able to use the equation for viscous dra", cut short) gives its code.
      const names = p.names && p.names.length ? p.names
        : bankTopics(p).map((k) => { const last = k.split(' > ').pop(); const m = /^(\S+)\s+-\s+/.exec(last); return m ? m[1] : last; });
      const where = !names.length ? 'all topics' : names.length <= 2 ? names.join(' and ') : names[0] + ' and ' + (names.length - 1) + ' more';
      return { what: label + ' question bank', where: where, at: p.name ? '“' + p.name + '”' : '' };
    },
    save(p) {
      p.at = Date.now();
      try {
        localStorage.setItem('ialqb_last', JSON.stringify(p));
        localStorage.setItem('ialqb_place_' + p.s, JSON.stringify(p));
      } catch (e) { /* storage blocked: nothing to continue from */ }
    }
  };
  window.IALQB_PLACE = PLACE;

  function continueLink() {
    const last = readJson('ialqb_last');
    if (!last || !SITE[last.s]) return null;
    const words = PLACE.describe(last);
    const a = el('a', 'site-nav-continue');
    a.href = PLACE.href(last);
    a.appendChild(el('span', 'site-nav-continue-label', 'Continue'));
    a.appendChild(el('span', 'site-nav-continue-where', words[0]));
    a.title = 'Back to ' + words[1];
    a.dataset.subject = last.s;    // its edge in that subject's colour (css/nav.css)
    return a;
  }

  // Notes pages save the section being read; the papers page its filters.
  function trackPlace() {
    const subject = window.NOTES_SUBJECT;
    if (subject && SITE[subject]) {
      let rel = location.pathname.indexOf(ROOT.pathname) === 0 ? location.pathname.slice(ROOT.pathname.length) : file;
      if (rel && !/\.html$/.test(rel) && !rel.endsWith('/')) rel += '.html';   // saved as a file, so it opens anywhere
      const save = () => {
        const line = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-nav-h')) || 0) + 90;
        let at = null;
        document.querySelectorAll('h2.section-title[id]').forEach((h) => { if (h.getBoundingClientRect().top <= line) at = h; });
        const title = document.querySelector('.main-title');
        PLACE.save({
          kind: 'notes', s: subject, href: rel,
          name: title ? title.textContent.trim() : document.title.split(' · ')[0],
          section: at ? at.id : null, sectionName: at ? at.textContent.trim() : null
        });
      };
      // After js/script.js has given the section headings their ids.
      if (document.readyState === 'complete') save(); else window.addEventListener('load', save);
      let t = 0;
      window.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(save, 600); }, { passive: true });
    } else if (file === 'papers.html' && pageSubject) {
      const save = () => {
        const filters = ['#f-unit', '#f-year', '#f-show'].map((id) => document.querySelector(id))
          .filter((s) => s && s.value).map((s) => s.options[s.selectedIndex].textContent);
        PLACE.save({ kind: 'papers', s: pageSubject, href: 'papers.html' + location.search, name: filters.join(', ') });
      };
      save();
      window.addEventListener('ialqb-papers', save);   // js/papers.js, when the filters change
    }
  }

  function build() {
    let header = document.querySelector('header.site-nav');
    if (!header) {
      header = el('header', 'site-nav');
      document.body.prepend(header);
    }
    header.textContent = '';
    header.dataset.subject = pageSubject || 'home';

    const bar = el('div', 'site-nav-bar');
    // The mark (selection brackets round I P, one subject colour per corner, as assets/favicon.svg) and the name.
    // CRAZY mode (the old design): the name alone.
    const logo = el('a', 'site-nav-logo');
    if (OG) logo.textContent = 'IAL Prep';
    else logo.innerHTML = '<svg class="site-nav-mark" viewBox="0 0 64 64" aria-hidden="true">' +
      '<g class="site-nav-mark-b"><path d="M6 18V6h12"/><path d="M46 6h12v12"/><path d="M58 46v12H46"/><path d="M18 58H6V46"/></g>' +
      '<path class="site-nav-mark-l" d="M16 16h8v32h-8zM28 16h8v32h-8z"/><path class="site-nav-mark-p" d="M32 20h8a8 8 0 0 1 0 16h-8"/></svg>' +
      '<span>IAL Prep</span>';
    logo.href = link('index.html');

    const menu = el('nav', 'site-nav-menu');
    menu.id = 'site-nav-menu';
    menu.setAttribute('aria-label', 'Subjects');
    const list = el('ul', 'site-nav-list');
    ORDER.forEach((key) => {
      const li = el('li', 'site-nav-item');
      const btn = el('button', 'site-nav-trigger' + (familyOf(key).indexOf(pageSubject) >= 0 ? ' is-current' : ''));
      btn.type = 'button';
      btn.innerHTML = '<span></span>' + CHEVRON;
      btn.firstChild.textContent = SITE[key].short || SITE[key].label;
      btn.dataset.key = key;
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', 'site-nav-panel-' + key);
      li.append(btn, panel(key));
      list.appendChild(li);
    });
    menu.appendChild(list);

    if (OG) { ogBar(header, bar, logo, menu, list); return; }

    const end = el('div', 'site-nav-end');
    end.appendChild(plannerLink());
    // About is in the foot of every page (footer()), and the last row of the phone menu.
    const cont = continueLink();
    if (cont) end.appendChild(cont);
    // Settings (settings.html): light or dark mode, and how the question bank shows mark schemes.
    const settings = el('a', 'site-nav-settings');
    settings.href = link('settings.html');
    settings.innerHTML = SLIDERS + '<span>Settings</span>';
    settings.setAttribute('aria-label', 'Settings');
    settings.title = 'Settings';
    if (file === 'settings.html') settings.setAttribute('aria-current', 'page');
    end.appendChild(settings);
    const theme = themeButton();
    if (theme) end.appendChild(theme);
    const burger = el('button', 'site-nav-burger');
    burger.type = 'button';
    burger.setAttribute('aria-controls', 'site-nav-menu');
    end.appendChild(burger);
    // On a phone the bar keeps Continue and Menu: the planner, Settings and light / dark move into
    // the menu, as its last rows (css/nav.css shows them there only).
    const extra = (node) => {
      if (!node) return;
      const li = el('li', 'site-nav-item site-nav-extra');
      node.className = 'site-nav-extra-link';
      li.appendChild(node);
      list.appendChild(li);
    };
    const planRow = plannerLink();
    planRow.querySelector('.site-nav-planner-t').textContent = 'Study planner';
    extra(planRow);
    const setRow = el('a');
    setRow.href = link('settings.html');
    setRow.innerHTML = SLIDERS + '<span>Settings</span>';
    if (file === 'settings.html') setRow.setAttribute('aria-current', 'page');
    extra(setRow);
    extra(themeButton());
    const aboutRow = el('a', null, 'About IAL Prep');
    aboutRow.href = link('index.html#about');
    extra(aboutRow);

    bar.append(logo, menu, end);
    header.appendChild(bar);
    wire(header, list, burger);

    trackPlace();
    footer();
  }

  /* ---------- CRAZY mode's bar (the old design, js/theme.js) ----------
     The support address beside the links (a strip of its own under the bar on a narrower screen),
     the planner, About and Settings as small text links, and no light / dark button (the old
     design's is the round one in the corner, js/control.js). On a phone the study planner and
     Settings are the last rows of the Menu list. */
  function ogBar(header, bar, logo, menu, list) {
    const row = (text, page) => {
      const li = el('li', 'site-nav-item site-nav-setitem');
      const a = el('a', 'site-nav-setlink', text);
      a.href = link(page);
      li.appendChild(a);
      list.appendChild(li);
    };
    row('Study planner', 'planner.html');
    row('Settings', 'settings.html');

    const contact = el('a', 'site-nav-contact');
    contact.href = 'mailto:support@ialprep.com';
    contact.append('Feedback and Queries: ', el('strong', null, 'support@ialprep.com'));

    const end = el('div', 'site-nav-end');
    const planner = el('a', 'site-nav-about site-nav-planner', 'Planner');
    planner.href = link('planner.html');
    if (file === 'planner.html') planner.setAttribute('aria-current', 'page');
    const paint = () => {
      const left = plannerLeft();
      planner.textContent = left ? 'Planner (' + left + ' left)' : 'Planner';
      planner.setAttribute('aria-label', left ? 'Study planner, ' + left + (left === 1 ? ' task' : ' tasks') + ' left today' : 'Study planner');
    };
    paint();
    let t = 0;
    const later = () => { clearTimeout(t); t = setTimeout(paint, 60); };
    window.addEventListener('ialqb:planday', later);
    window.addEventListener('ialqb:mark', later);
    window.addEventListener('storage', (e) => { if (!e.key || /^ialqb_(plan|activity)/.test(e.key)) later(); });
    end.appendChild(planner);
    const about = el('a', 'site-nav-about', 'About');
    about.href = link('index.html#about');
    end.appendChild(about);
    const settings = el('a', 'site-nav-about site-nav-settings', 'Settings');
    settings.href = link('settings.html');
    if (file === 'settings.html') settings.setAttribute('aria-current', 'page');
    end.appendChild(settings);
    const cont = continueLink();
    if (cont) end.appendChild(cont);
    const burger = el('button', 'site-nav-burger');
    burger.type = 'button';
    burger.setAttribute('aria-controls', 'site-nav-menu');
    end.appendChild(burger);

    bar.append(logo, menu, contact, end);
    header.appendChild(bar);
    wire(header, list, burger);
    trackPlace();
    footer();
  }

  /* ---------- The foot of every page ----------
     One hairline row at the very end of the page (never fixed): the support address, what is
     written by AI and whose the questions are, and the privacy notice. Notes pages have a sidebar
     down the left, so there it goes at the end of their content column. The question bank has a
     bar fixed along the foot of the screen; the footer keeps clear of it (css/nav.css). */
  function footer() {
    if (document.querySelector('.site-foot')) return;
    const foot = el('footer', 'site-foot');
    const inner = el('div', 'site-foot-in');
    const mail = el('p', 'site-foot-mail', 'Feedback and queries: ');
    const a = el('a', null, 'support@ialprep.com');
    a.href = 'mailto:support@ialprep.com';
    mail.appendChild(a);
    const note = el('p', 'site-foot-note', 'Notes, topic sorting and AI practice questions are written by AI for IAL Prep and are not checked by Pearson or a teacher. Past-paper questions and mark schemes are Pearson Edexcel material, for study only.');
    const priv = el('a', 'site-foot-privacy', 'Privacy');
    priv.href = link('privacy.html');
    if (file === 'privacy.html') priv.setAttribute('aria-current', 'page');
    // About (the home page's own section): the bar has no room for it (CRAZY mode's bar keeps it).
    if (OG) inner.append(mail, note, priv);
    else {
      const about = el('a', 'site-foot-privacy', 'About');
      about.href = link('index.html#about');
      const links = el('p', 'site-foot-links');
      links.append(about, priv);
      inner.append(mail, note, links);
    }
    foot.appendChild(inner);
    const column = document.querySelector('main.content');
    (column || document.body).appendChild(foot);
    // The question bank's download bar: the footer ends above it, however tall it has wrapped.
    const bar = document.querySelector('.tb-dl');
    if (bar && window.ResizeObserver) {
      new ResizeObserver(() => foot.style.setProperty('--foot-clear', bar.offsetHeight + 'px')).observe(bar);
    }
  }

  function wire(header, list, burger) {
    const triggers = Array.from(list.querySelectorAll('.site-nav-trigger'));
    const panelOf = (btn) => document.getElementById(btn.getAttribute('aria-controls'));
    let openBtn = null;
    let openedBy = null;      // 'hover' or 'click'
    let hoverTimer = 0;
    let leaveTimer = 0;

    function show(btn, how) {
      triggers.forEach((b) => {
        const on = b === btn;
        b.setAttribute('aria-expanded', String(on));
        b.parentElement.classList.toggle('is-open', on);
        panelOf(b).hidden = !on;
      });
      openBtn = btn;
      openedBy = btn ? how : null;
      header.classList.toggle('has-panel', !!btn && wide.matches);
      // Notes pages: the topic sidebar slides out of the way while a menu panel is open (css/nav.css).
      document.documentElement.classList.toggle('site-nav-panel-open', !!btn && wide.matches);
    }

    function setSheet(open) {
      header.classList.toggle('is-open', open);
      document.documentElement.classList.toggle('site-nav-lock', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close the menu' : 'Open the menu');
      burger.innerHTML = (open ? CLOSE : MENU) + '<span>' + (open ? 'Close' : 'Menu') + '</span>';
      if (open && !openBtn) show(triggers.find((b) => b.dataset.key === pageSubject) || triggers[0], 'click');
      if (!open) show(null);
    }
    setSheet(false);

    triggers.forEach((btn) => {
      btn.addEventListener('click', () => {
        clearTimeout(hoverTimer);
        // A panel the mouse opened stays open when its button is then clicked.
        if (openBtn === btn && openedBy === 'hover') { openedBy = 'click'; return; }
        show(openBtn === btn ? null : btn, 'click');
      });
      btn.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse' || !wide.matches) return;
        clearTimeout(hoverTimer);
        // Wait a moment before the first panel opens, so passing over the bar does not
        // flash one open; move straight between panels once one is open.
        hoverTimer = setTimeout(() => { if (openBtn !== btn) show(btn, 'hover'); }, openBtn ? 0 : 140);
      });
      btn.addEventListener('pointerleave', () => clearTimeout(hoverTimer));
    });

    header.addEventListener('pointerenter', () => clearTimeout(leaveTimer));
    header.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse' || !wide.matches || openedBy !== 'hover') return;
      leaveTimer = setTimeout(() => show(null), 260);
    });

    burger.addEventListener('click', () => setSheet(!header.classList.contains('is-open')));

    // Following a link closes the menus (a link to a place on this same page does not reload it).
    header.addEventListener('click', (e) => {
      if (e.target.closest('a')) { show(null); if (header.classList.contains('is-open')) setSheet(false); }
    });

    document.addEventListener('click', (e) => {
      if (header.contains(e.target)) return;
      if (openBtn && wide.matches) show(null);
    });

    // Tabbing out of an open panel closes it.
    header.addEventListener('focusout', (e) => {
      if (!wide.matches || !openBtn) return;
      const to = e.relatedTarget;
      if (to && !openBtn.parentElement.contains(to)) show(null);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (header.classList.contains('is-open')) { setSheet(false); burger.focus(); return; }
      if (openBtn) { const b = openBtn; show(null); b.focus(); }
    });

    const onWidth = () => { if (wide.matches && header.classList.contains('is-open')) setSheet(false); else show(null); };
    if (wide.addEventListener) wide.addEventListener('change', onWidth);
    else if (wide.addListener) wide.addListener(onWidth);
  }

  /* A page of a subject taught to two boards (IT) that has a twin on the other board (the question
     bank, past papers, study report and notes home) gets a switch under its heading, to the same
     page for the other board. A notes topic page has no twin: the menu's switch covers it. */
  function boardSwitch() {
    const fam = pageSubject ? familyOf(pageSubject) : [];
    if (fam.length < 2) return;
    const notesHome = !!window.NOTES_SUBJECT && /\/notes\/[^/]+\/(index(\.html)?)?$/.test(location.pathname);
    const h1 = document.querySelector('main h1') || document.querySelector('h1');
    if (!h1 || !(appPage || notesHome) || document.querySelector('.board-switch')) return;
    const box = el('nav', 'board-switch');
    box.setAttribute('aria-label', (SITE[pageSubject].short || SITE[pageSubject].label) + ': exam board');
    fam.forEach((k) => {
      const a = el('a', null, SITE[k].boardName || SITE[k].label);
      a.href = notesHome ? link(SITE[k].notesHome || SITE[k].notesDir || '') : link(file + '?s=' + k);
      if (k === pageSubject) a.setAttribute('aria-current', 'page');
      box.appendChild(a);
    });
    h1.after(box);
  }

  function start() { build(); boardSwitch(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
