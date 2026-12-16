/* IAL Prep past papers.
   Loads data/papers-<subject>.json (built by tools/papers/build-manifest.mjs) and lists every
   International A Level paper by exam session, with the question paper and mark scheme. The PDFs
   are assets on the repository's GitHub releases (one release per subject); on ialprep.com they
   open in the browser's PDF viewer in a new tab (functions/paper-pdf), to read and then save.
   Opening a question paper puts the paper in the done list; its Done tick box does it by hand.
   The done list is kept in this browser (localStorage), like the question bank's, and so is the
   last Unit chosen in the filters (ialqb_papers_unit_<subject>), which the page starts on next
   time unless the address names one (?unit=WPH11). */
(function () {
  'use strict';

  const SUBJECTS = {
    physics: { label: 'Physics', notes: 'pages/', bank: true },
    chemistry: { label: 'Chemistry', notes: 'notes/chemistry/', bank: true },
    biology: { label: 'Biology', notes: 'notes/biology/', bank: true },
    maths: { label: 'Maths', bank: true },
    // IT: Cambridge (CAIE 9626) papers, in the extra bank; notes, a question bank and past papers.
    it: { label: 'IT', notes: 'notes/it/', bank: true, drive: false, board: 'Cambridge International AS & A Level' },
    // Edexcel IT (WIT11 to WIT14): papers in the extra bank too.
    'it-edexcel': { label: 'IT', notes: 'notes/it-edexcel/', bank: true, drive: false },
    // Computer Science: Cambridge (CAIE 9618 and 9608) papers, in the extra bank like IT's.
    cs: { label: 'Computer Science', notes: 'notes/cs/', bank: true, drive: false, board: 'Cambridge International AS & A Level' }
  };
  const RELEASES = 'https://ialprep.com/paper-pdf/';   // functions/paper-pdf (the PDFs are in Cloudflare R2)
  const SESSIONS = { Jan: 'January', Jun: 'May/June', Oct: 'October' };

  const params = new URLSearchParams(location.search);
  let subject = params.get('s');
  if (!SUBJECTS[subject]) subject = 'physics';
  document.body.dataset.subject = subject;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const ARROW = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11.5m0 0-5-5m5 5-5 5"/></svg>';
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const KEY_DONE = 'ialqb_papers_done_' + subject;
  const KEY_UNIT = 'ialqb_papers_unit_' + subject;
  const done = new Set((() => {
    try { return JSON.parse(localStorage.getItem(KEY_DONE) || '[]'); } catch (e) { return []; }
  })());
  const save = () => {
    try { localStorage.setItem(KEY_DONE, JSON.stringify([...done])); } catch (e) { /* storage blocked: the list lasts until the page is closed */ }
  };

  let data = null;
  let units = new Map();
  const state = { unit: '', year: '', show: '' };

  // The subject menus are in the navigation bar (js/nav.js); this names the page and links
  // to the subject's question bank and notes.
  // Search engines: this subject's own title, description and address on ialprep.com.
  function seo(title, desc, path) {
    document.title = title;
    const m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute('content', desc);
    let l = document.querySelector('link[rel="canonical"]');
    if (!l) { l = document.createElement('link'); l.rel = 'canonical'; document.head.appendChild(l); }
    l.href = 'https://ialprep.com/' + path;
  }

  // The page's title, description and address for search engines; years ("2019 to 2026") once the list is in.
  function describe(years) {
    const s = SUBJECTS[subject];
    seo(s.label + ' past papers · ' + (s.board ? 'Cambridge' : 'Edexcel IAL') + ' · IAL Prep',
      'Every ' + (s.board || 'Edexcel IAL') + ' ' + s.label + ' past paper and mark scheme' + (years ? ', ' + years : '') + ', to download free.',
      'papers?s=' + subject);
  }

  function buildHeading() {
    const s = SUBJECTS[subject];
    $('#subject-title').textContent = s.label + ' past papers';
    describe('');
    const links = $('#subject-links');
    const link = (text, href) => {
      const a = el('a', 'ctl-btn');
      a.innerHTML = ARROW;
      a.prepend(el('span', null, text));
      a.href = href;
      links.appendChild(a);
    };
    if (s.bank) link(s.label + ' question bank', 'questions?s=' + subject);
    if (s.notes) link(s.label + ' notes', s.notes);
    if (s.report !== false) link(s.label + ' study report', 'report?s=' + subject);
    // The Google Drive folder of every paper has no IT papers: its link is left out for IT.
    if (s.drive === false && $('#drive-all')) $('#drive-all').hidden = true;
  }

  // On ialprep.com, and in a local preview (tools/serve.py copies its rules), a paper opens through
  // functions/paper-pdf: its Google Drive page when data/drive-pdfs.json lists it, else the PDF from
  // R2. Anywhere else (a pages.dev preview) it goes to ialprep.com's copy of the function.
  const LOCAL = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const VIEW = location.hostname === 'ialprep.com' || LOCAL ? '/paper-pdf/' : RELEASES;
  // A paper with a Google Drive copy (data/drive-pdfs.json, tools/build-drive-pdfs.py) links straight
  // to its Drive page: an address without ".pdf", so download managers leave it to the browser.
  let drive = {};
  const url = (file) => {
    // A list with "base" (IT: tools/papers/stage-it-papers.py) keeps its files at that address, in
    // the extra bank, not behind /paper-pdf/.
    // (A local preview, tools/serve.py, has the extra bank's folder at /_xbank/.)
    // A single paper can be there too: its files carry their own "base" (Chemistry and Biology
    // Unit 4, June 2026).
    const base = file.base || data.base;
    if (base) {
      const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
      return (local ? base.replace('https://ialprep-bank.pages.dev/', '/_xbank/') : base) + encodeURIComponent(file.file);
    }
    const id = drive[data.tag + '/' + file.file];
    return id ? 'https://drive.google.com/file/d/' + id + '/view' : VIEW + data.tag + '/' + encodeURIComponent(file.file);
  };
  const newTab = (a) => { a.target = '_blank'; a.rel = 'noopener'; return a; };
  const size = (file) => (file.bytes ? ' (' + (file.bytes / 1048576).toFixed(1) + ' MB)' : '');
  const sessionKey = (p) => p.year + '-' + p.month;
  const sessionLabel = (p) => (SESSIONS[p.month] || p.month) + ' ' + p.year;

  // A unit as students know it: "Unit 1: Mechanics and Materials", or for maths "P1: Pure Mathematics 1".
  const MATHS_SHORT = {
    WMA11: 'P1', WMA12: 'P2', WMA13: 'P3', WMA14: 'P4', WFM01: 'FP1', WFM02: 'FP2', WFM03: 'FP3',
    WME01: 'M1', WME02: 'M2', WME03: 'M3', WST01: 'S1', WST02: 'S2', WST03: 'S3', WDM11: 'D1'
  };
  function unitName(code) {
    const u = units.get(code);
    if (!u) return code;
    return MATHS_SHORT[code] ? MATHS_SHORT[code] + ': ' + u.name : u.name;
  }

  function unitLabel(p) {
    return unitName(p.code) + (p.variant ? ' (paper ' + p.variant + ')' : '');
  }

  function buildFilters() {
    const us = $('#f-unit');
    data.units.forEach((u) => {
      const o = el('option', null, unitName(u.code));
      o.value = u.code;
      us.appendChild(o);
    });
    const ys = $('#f-year');
    [...new Set(data.papers.map((p) => p.year))].sort((a, b) => b - a).forEach((y) => {
      const o = el('option', null, String(y));
      o.value = String(y);
      ys.appendChild(o);
    });
  }

  function matches(p) {
    if (state.unit && p.code !== state.unit) return false;
    if (state.year && String(p.year) !== state.year) return false;
    if (state.show === 'done' && !done.has(p.id)) return false;
    if (state.show === 'todo' && done.has(p.id)) return false;
    return true;
  }

  function row(p) {
    const isDone = done.has(p.id);
    const li = el('li', 'pp-row' + (isDone ? ' is-done' : ''));
    li.dataset.id = p.id;
    const info = el('div', 'pp-info');
    info.appendChild(el('strong', 'pp-name', unitLabel(p)));
    li.appendChild(info);

    // The two PDFs as hairline buttons, then a tick box for done.
    const acts = el('div', 'pp-actions');
    const qp = newTab(el('a', 'ctl-btn pp-dl pp-qp', 'Question paper'));
    qp.href = url(p.qp);
    qp.dataset.qp = p.id;
    qp.title = 'Open the question paper' + size(p.qp) + ' to read or save. This marks the paper done.';
    acts.appendChild(qp);
    if (p.ms) {
      const ms = newTab(el('a', 'ctl-btn pp-dl', 'Mark scheme'));
      ms.href = url(p.ms);
      ms.title = 'Open the mark scheme' + size(p.ms) + ' to read or save';
      acts.appendChild(ms);
    }
    (p.extra || []).forEach((x) => {
      const a = newTab(el('a', 'ctl-btn pp-dl', x.label));
      a.href = url(x);
      a.title = 'Open' + size(x) + ' to read or save';
      acts.appendChild(a);
    });
    const tick = el('label', 'pp-done');
    const box = el('input', 'ctl-check');
    box.type = 'checkbox';
    box.checked = isDone;
    box.dataset.done = p.id;
    tick.append(box, el('span', null, 'Done'), el('span', 'ctl-sr', ': ' + unitLabel(p) + ', ' + sessionLabel(p)));
    acts.appendChild(tick);
    li.appendChild(acts);
    return li;
  }

  function render() {
    const list = $('#list');
    list.textContent = '';
    const shown = data.papers.filter(matches);
    const groups = new Map();
    shown.forEach((p) => {
      const k = sessionKey(p);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(p);
    });
    const frag = document.createDocumentFragment();
    groups.forEach((papers) => {
      const sec = el('section', 'pp-session');
      sec.dataset.session = sessionKey(papers[0]);
      const h = el('h2', null, sessionLabel(papers[0]));
      h.appendChild(el('span', 'pp-session-count'));
      sec.appendChild(h);
      // How much of the session is done, as a thin bar under its heading.
      const bar = el('div', 'ctl-meter pp-meter');
      bar.setAttribute('aria-hidden', 'true');
      bar.appendChild(el('span'));
      sec.appendChild(bar);
      sessionCount(sec);
      const ul = el('ul');
      papers.forEach((p) => ul.appendChild(row(p)));
      sec.appendChild(ul);
      frag.appendChild(sec);
    });
    list.appendChild(frag);
    $('#count').textContent = shown.length + ' of ' + data.papers.length + ' papers';
    $('#empty').hidden = shown.length > 0;
    paintSheet();
  }

  // The chosen unit's formula sheet, under the filters: the sheet given with its papers in the exam
  // (data/formulae.json, tools/build-formula-sheets.py). Nothing for All units, or for a unit whose
  // exams give none (Biology, D1, the previous specification's papers).
  let sheets = null;
  fetch('data/formulae.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
    const units = d && d[subject] && d[subject].units;
    sheets = {};
    Object.keys(units || {}).forEach((k) => { sheets[units[k].code] = units[k]; });
    if (data) paintSheet();
  });
  function paintSheet() {
    let box = $('#pp-sheet');
    if (!box) {
      box = el('div', 'pp-sheet');
      box.id = 'pp-sheet';
      $('#count').after(box);
    }
    const s = sheets && state.unit && sheets[state.unit];
    box.hidden = !s;
    box.textContent = '';
    if (!s) return;
    box.appendChild(el('p', 'pp-sheet-t', s.about));
    const a = newTab(el('a', 'ctl-btn'));
    a.href = s.pdf;
    const kb = s.bytes >= 1048576 ? (s.bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(s.bytes / 1024)) + ' KB';
    a.append(el('span', null, s.label), el('small', null, 'PDF, ' + kb));
    a.title = s.title + ': open it to read, save or print beside the paper';
    box.appendChild(a);
  }

  // A session's "3 of 12 done" and its bar, counted over all its papers, not just those shown.
  function sessionCount(sec) {
    const all = data.papers.filter((p) => sessionKey(p) === sec.dataset.session);
    const n = all.filter((p) => done.has(p.id)).length;
    sec.querySelector('.pp-session-count').textContent = n + ' of ' + all.length + ' done';
    sec.querySelector('.pp-meter').style.setProperty('--p', all.length ? String(n / all.length) : '0');
  }

  // byHand: ticked in its box (opening a paper also marks it done, but only a tick counts as
  // sitting it for the study planner).
  function setDone(id, on, byHand) {
    if (on) done.add(id); else done.delete(id);
    save();
    // The study planner's log (js/plan.js): a past paper ticked today does a timed paper task.
    if (on && byHand) {
      try {
        const act = JSON.parse(localStorage.getItem('ialqb_activity') || '{}') || {};
        const d = new Date();
        const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const per = ((act[day] = act[day] || {})[subject] = act[day][subject] || {});
        per._p = Array.isArray(per._p) ? per._p : [];
        // The planner matches a paper to its unit by how the id starts (WPH14_Jan2024 is WPH14's).
        // A Computer Science id starts with its syllabus and variant (CS9618_12_...), so the
        // planner's code for its paper goes in front: 9618/1_CS9618_12_Jun2025.
        // IT the same (IT9626_11_...: 9626/1_...; its practical papers are components 02 and 04).
        const m = subject === 'cs' && /^CS96\d8_(\d)\d_/.exec(id);
        const t = subject === 'it' && /^IT9626_(\d)(\d)_/.exec(id);
        const logged = m ? '9618/' + m[1] + '_' + id : t ? '9626/' + (t[1] === '0' ? t[2] : t[1]) + '_' + id : id;
        if (per._p.indexOf(logged) < 0) per._p.push(logged);
        localStorage.setItem('ialqb_activity', JSON.stringify(act));
      } catch (e) { /* storage blocked: the planner cannot see it */ }
    }
    paintGridFor(id);
    // Change just this paper (and its session's count) in place, so the list does not jump and
    // the tick box keeps the focus.
    const li = Array.from(document.querySelectorAll('#list .pp-row')).find((r) => r.dataset.id === id);
    if (state.show && li) { render(); return; }
    if (!li) return;
    li.classList.toggle('is-done', on);
    const box = li.querySelector('input[data-done]');
    if (box) box.checked = on;
    sessionCount(li.closest('.pp-session'));
  }

  function bind() {
    $('#f-unit').addEventListener('change', (e) => { state.unit = e.target.value; render(); keepFilters(); });
    $('#f-year').addEventListener('change', (e) => { state.year = e.target.value; render(); keepFilters(); });
    $('#f-show').addEventListener('change', (e) => { state.show = e.target.value; render(); keepFilters(); });
    $('#list').addEventListener('click', (e) => {
      const qp = e.target.closest('a[data-qp]');
      // Let the paper open; just record it. Done after the browser has started opening it,
      // so a redraw cannot get in the way of the tap.
      if (qp) setTimeout(() => setDone(qp.dataset.qp, true), 0);
    });
    $('#list').addEventListener('change', (e) => {
      const box = e.target.closest('input[data-done]');
      if (box) setDone(box.dataset.done, box.checked, true);
    });
  }

  // The filters are kept in the address (?unit=, ?year=, ?show=), so reloading the page or
  // "Continue" in the navigation bar (js/nav.js, told by the ialqb-papers event) brings them back.
  function keepFilters() {
    try { localStorage.setItem(KEY_UNIT, state.unit); } catch (e) { /* storage blocked */ }
    const u = new URL(location.href);
    [['unit', state.unit], ['year', state.year], ['show', state.show]].forEach(([k, v]) => {
      if (v) u.searchParams.set(k, v); else u.searchParams.delete(k);
    });
    try { history.replaceState(null, '', u.href); } catch (e) { /* address cannot change here */ }
    window.dispatchEvent(new Event('ialqb-papers'));
  }

  // The address first; with no Unit in it, the Unit chosen last time on this subject's page.
  function readFilters() {
    let lastUnit = null;
    try { lastUnit = localStorage.getItem(KEY_UNIT); } catch (e) { /* storage blocked */ }
    [['unit', '#f-unit'], ['year', '#f-year'], ['show', '#f-show']].forEach(([k, sel]) => {
      let v = params.get(k) || (k === 'unit' && !params.has('unit') ? lastUnit : null);
      // The study planner names a Computer Science paper 9618/1; this page's lists call it P1.
      if (k === 'unit' && v && /^96(18|26)\/\d$/.test(v)) v = 'P' + v.slice(-1);
      const box = $(sel);
      if (v && Array.from(box.options).some((o) => o.value === v)) {
        box.value = v;
        state[k] = v;
      }
    });
    if (state.unit && !params.get('unit')) keepFilters();   // the address shows the Unit as well
  }

  /* ---------- The grid ----------
     Every paper at a glance: a row for each Unit, a column for each exam session (the newest
     first), each square filled once its paper is done; a hatched square is a session with no
     paper for that Unit. A square can hold more than one paper (a paper A, a replacement R, the
     Cambridge variants 11, 12 and 13): a dot in its corner says so, and it fills once all are
     done (half while some are). A square opens a small panel with its papers, to open one or tick
     it done. The list, with its filters, is the other view; the view chosen last is kept
     (ialqb_papers_view), unless the address names a Unit, year or show filter, which the list
     shows. The arrow keys move between the squares. */
  const KEY_VIEW = 'ialqb_papers_view';
  const MONTHS = { Jan: 1, Feb: 2, Mar: 3, May: 5, Jun: 6, Oct: 10, Nov: 11 };
  const ICON_TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 10.5 3.5 3.5 7.5-8"/></svg>';
  const ICON_X = '<svg class="ctl-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>';
  let view = 'grid';
  try { if (localStorage.getItem(KEY_VIEW) === 'list') view = 'list'; } catch (e) { /* storage blocked */ }
  if (params.get('unit') || params.get('year') || params.get('show')) view = 'list';
  const cells = new Map();     // 'WPH11|2024-Jan' -> { b, ps, unit, sk, row, col }
  const cellOf = new Map();    // paper id -> its cell
  const unitN = new Map();     // Unit code -> its "3/22" in the row's heading
  let sessionsAll = [];
  let pop = null;

  function buildGrid() {
    if (window.IALQB_OG === true) return;   // CRAZY mode (the old design) has the list alone
    const col = $('.pp-col');
    // The switch between the two views, and what the squares mean.
    const bar = el('div', 'pg-bar');
    const tabs = el('div', 'ctl-tabs pg-views');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'View');
    const ink = el('span', 'ctl-ink');
    ink.setAttribute('aria-hidden', 'true');
    tabs.appendChild(ink);
    ['grid', 'list'].forEach((v) => {
      const b = el('button', 'ctl-tab', v === 'grid' ? 'Grid' : 'List');
      b.type = 'button';
      b.dataset.view = v;
      tabs.appendChild(b);
    });
    tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view, true); });
    const key = el('p', 'pg-key');
    key.setAttribute('aria-hidden', 'true');
    [['is-done', 'Done'], ['', 'Not done'], ['is-none', 'No paper'], ['is-more', 'More than one paper']].forEach(([c, t]) => {
      const k = el('span');
      k.append(el('i', c), t);
      key.appendChild(k);
    });
    bar.append(tabs, key);
    const box = el('section', 'pg');
    box.id = 'pg';
    box.setAttribute('aria-label', 'Every paper, by unit and session');
    col.prepend(bar, box);
    drawGrid(box);
    setView(view, false);
    // The panel closes on a click elsewhere, Escape, or once the grid scrolls sideways.
    document.addEventListener('click', (e) => { if (pop && !pop.el.contains(e.target) && !e.target.closest('.pg-cell')) closePop(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop) closePop(true); });
    box.querySelector('.pg-wrap').addEventListener('scroll', () => { if (pop) closePop(false); }, { passive: true });
    window.addEventListener('resize', () => { if (pop) closePop(false); });
  }

  function setView(v, keep) {
    view = v;
    const grid = v === 'grid';
    $('#app').classList.toggle('is-grid', grid);
    $('#pg').hidden = !grid;
    $('#list').hidden = grid;
    $('.pg-key').hidden = !grid;
    if (grid) $('#empty').hidden = true;
    else $('#empty').hidden = data.papers.filter(matches).length > 0;
    if (!grid) closePop(false);
    document.querySelectorAll('.pg-views [data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    if (window.CTL) requestAnimationFrame(() => window.CTL.placeInk($('.pg-views'), keep));
    if (keep) { try { localStorage.setItem(KEY_VIEW, v); } catch (e) { /* storage blocked */ } }
  }

  function drawGrid(box) {
    const order = (k) => { const [y, m] = k.split('-'); return +y * 100 + (MONTHS[m] || 0); };
    sessionsAll = [...new Set(data.papers.map(sessionKey))].sort((a, b) => order(b) - order(a));
    const byCell = new Map();
    data.papers.forEach((p) => {
      const k = p.code + '|' + sessionKey(p);
      if (!byCell.has(k)) byCell.set(k, []);
      byCell.get(k).push(p);
    });
    // The main paper first, then its others in order (A, R; 11, 12, 13).
    byCell.forEach((ps) => ps.sort((a, b) => (a.variant ? 1 : 0) - (b.variant ? 1 : 0) || String(a.variant || '').localeCompare(String(b.variant || ''))));
    const year = (k) => k.split('-')[0];
    const wrap = el('div', 'pg-wrap');
    const t = el('table', 'pg-table');
    t.appendChild(el('caption', 'ctl-sr', SUBJECTS[subject].label + ' past papers, a row for each unit and a column for each exam session, the newest first'));
    const hr = el('tr');
    hr.appendChild(el('td', 'pg-corner'));
    sessionsAll.forEach((k, i) => {
      const [y, m] = k.split('-');
      const th = el('th', i && year(sessionsAll[i - 1]) !== y ? 'is-year' : null);
      th.scope = 'col';
      th.title = (SESSIONS[m] || m) + ' ' + y;
      th.append(el('span', null, m), el('b', null, '’' + y.slice(2)));
      hr.appendChild(th);
    });
    const thead = el('thead');
    thead.appendChild(hr);
    const tbody = el('tbody');
    data.units.forEach((u, row) => {
      const tr = el('tr');
      const th = el('th');
      th.scope = 'row';
      const name = unitName(u.code);
      const m = /^([^:]+):\s*(.+)$/.exec(name);
      const n = el('em');
      unitN.set(u.code, n);
      const head = el('b', null, m ? m[1] : u.code);
      head.append(' ', n);
      th.append(head, el('span', null, m ? m[2] : name));
      th.title = name;
      tr.appendChild(th);
      sessionsAll.forEach((k, colI) => {
        const td = el('td', colI && year(sessionsAll[colI - 1]) !== year(k) ? 'is-year' : null);
        const ps = byCell.get(u.code + '|' + k);
        if (!ps) { td.classList.add('is-none'); tr.appendChild(td); return; }
        const b = el('button', 'pg-cell' + (ps.length > 1 ? ' is-more' : ''));
        b.type = 'button';
        b.tabIndex = -1;
        b.dataset.cell = u.code + '|' + k;
        b.setAttribute('aria-haspopup', 'dialog');
        b.setAttribute('aria-expanded', 'false');
        b.innerHTML = ICON_TICK;
        td.appendChild(b);
        tr.appendChild(td);
        const c = { b: b, ps: ps, unit: name, sk: k, row: row, col: colI };
        cells.set(b.dataset.cell, c);
        ps.forEach((p) => cellOf.set(p.id, c));
        paintCell(c);
      });
      tbody.appendChild(tr);
    });
    t.append(thead, tbody);
    wrap.appendChild(t);
    const sum = el('p', 'pg-sum');
    sum.setAttribute('aria-live', 'polite');
    box.append(wrap, sum);
    // One square in the tab order (the first): the arrow keys move from it.
    const first = cells.values().next().value;
    if (first) first.b.tabIndex = 0;
    t.addEventListener('click', (e) => {
      const b = e.target.closest('.pg-cell');
      if (!b) return;
      const c = cells.get(b.dataset.cell);
      t.querySelectorAll('.pg-cell[tabindex="0"]').forEach((o) => { o.tabIndex = -1; });
      b.tabIndex = 0;
      if (pop && pop.c === c) closePop(false); else openPop(c);
    });
    t.addEventListener('keydown', (e) => {
      const b = e.target.closest('.pg-cell');
      const step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
      if (!b || !step) return;
      const c = cells.get(b.dataset.cell);
      // The next square that has a paper in that direction.
      let r = c.row;
      let k = c.col;
      for (;;) {
        r += step[0];
        k += step[1];
        if (r < 0 || r >= data.units.length || k < 0 || k >= sessionsAll.length) return;
        const next = cells.get(data.units[r].code + '|' + sessionsAll[k]);
        if (next) {
          b.tabIndex = -1;
          next.b.tabIndex = 0;
          next.b.focus();
          e.preventDefault();
          return;
        }
      }
    });
    paintSummary();
  }

  function paintCell(c) {
    const n = c.ps.filter((p) => done.has(p.id)).length;
    c.b.classList.toggle('is-done', n === c.ps.length);
    c.b.classList.toggle('is-part', n > 0 && n < c.ps.length);
    c.b.setAttribute('aria-label', c.unit + ', ' + sessionLabel(c.ps[0]) + ': ' +
      (c.ps.length > 1 ? c.ps.length + ' papers, ' + n + ' done' : n ? 'done' : 'not done'));
  }

  // "22 of 137 papers done · 3 units with none done · 7 sessions untouched", and each Unit's count.
  function paintSummary() {
    const sum = $('.pg-sum');
    if (!sum) return;
    const n = data.papers.filter((p) => done.has(p.id)).length;
    const none = data.units.filter((u) => !data.papers.some((p) => p.code === u.code && done.has(p.id))).length;
    const fresh = sessionsAll.filter((k) => !data.papers.some((p) => sessionKey(p) === k && done.has(p.id))).length;
    sum.textContent = '';
    const bit = (num, words) => { const sp = el('span'); sp.append(el('b', null, num.toLocaleString()), words); sum.appendChild(sp); };
    bit(n, ' of ' + data.papers.length.toLocaleString() + ' papers done');
    bit(none, none === 1 ? ' unit with none done' : ' units with none done');
    bit(fresh, fresh === 1 ? ' session untouched' : ' sessions untouched');
    data.units.forEach((u) => {
      const mine = data.papers.filter((p) => p.code === u.code);
      const box = unitN.get(u.code);
      if (box) box.textContent = mine.filter((p) => done.has(p.id)).length + '/' + mine.length;
    });
  }

  function paintGridFor(id) {
    const c = cellOf.get(id);   // (none in CRAZY mode, which has no grid)
    if (!c) return;
    paintCell(c);
    paintSummary();
    const box = pop && pop.el.querySelector('input[data-done="' + id + '"]');
    if (box) box.checked = done.has(id);
  }

  // The panel of a square's papers: each with its question paper, mark scheme and Done.
  function openPop(c) {
    closePop(false);
    const box = el('div', 'pg-pop');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', c.unit + ', ' + sessionLabel(c.ps[0]));
    const x = el('button', 'pg-pop-x');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.innerHTML = ICON_X;
    x.addEventListener('click', () => closePop(true));
    box.append(x, el('h3', null, c.unit), el('p', 'pg-pop-s', sessionLabel(c.ps[0])));
    c.ps.forEach((p) => {
      const row = el('div', 'pg-pop-row');
      if (c.ps.length > 1) row.appendChild(el('p', 'pg-pop-v', p.variant ? 'Paper ' + p.variant : 'The main paper'));
      const acts = el('div', 'pg-pop-acts');
      const qp = newTab(el('a', 'ctl-btn ctl-btn-solid', 'Question paper'));
      qp.href = url(p.qp);
      qp.dataset.qp = p.id;
      qp.title = 'Open the question paper' + size(p.qp) + ' to read or save. This marks the paper done.';
      acts.appendChild(qp);
      if (p.ms) {
        const ms = newTab(el('a', 'ctl-btn', 'Mark scheme'));
        ms.href = url(p.ms);
        ms.title = 'Open the mark scheme' + size(p.ms) + ' to read or save';
        acts.appendChild(ms);
      }
      (p.extra || []).forEach((xf) => {
        const a = newTab(el('a', 'ctl-btn', xf.label));
        a.href = url(xf);
        acts.appendChild(a);
      });
      const tick = el('label', 'pp-done');
      const cb = el('input', 'ctl-check');
      cb.type = 'checkbox';
      cb.checked = done.has(p.id);
      cb.dataset.done = p.id;
      tick.append(cb, el('span', null, 'Done'), el('span', 'ctl-sr', ': ' + unitLabel(p) + ', ' + sessionLabel(p)));
      acts.appendChild(tick);
      row.appendChild(acts);
      box.appendChild(row);
    });
    box.addEventListener('click', (e) => { const a = e.target.closest('a[data-qp]'); if (a) setTimeout(() => setDone(a.dataset.qp, true), 0); });
    box.addEventListener('change', (e) => { const cb = e.target.closest('input[data-done]'); if (cb) setDone(cb.dataset.done, cb.checked, true); });
    const host = $('#pg');
    host.appendChild(box);
    // Under its square, kept inside the grid's width.
    const hr = host.getBoundingClientRect();
    const cr = c.b.getBoundingClientRect();
    const w = box.offsetWidth;
    box.style.left = Math.max(0, Math.min(hr.width - w, cr.left - hr.left + cr.width / 2 - w / 2)) + 'px';
    box.style.top = (cr.bottom - hr.top + 6) + 'px';
    c.b.setAttribute('aria-expanded', 'true');
    c.b.classList.add('is-open');
    pop = { el: box, c: c };
    const go = box.querySelector('a');
    if (go) go.focus({ preventScroll: true });
  }

  function closePop(refocus) {
    if (!pop) return;
    const c = pop.c;
    pop.el.remove();
    pop = null;
    c.b.setAttribute('aria-expanded', 'false');
    c.b.classList.remove('is-open');
    if (refocus) c.b.focus();
  }

  function init(json) {
    data = json;
    units = new Map(data.units.map((u) => [u.code, u]));
    const ys = data.papers.map((p) => p.year);
    if (ys.length) describe(Math.min(...ys) + ' to ' + Math.max(...ys));
    buildFilters();
    readFilters();
    bind();
    render();
    buildGrid();
    window.dispatchEvent(new Event('ialqb-papers'));
    window.dispatchEvent(new CustomEvent('ialqb-units', { detail: data.units.map((u) => ({ code: u.code, label: unitName(u.code) })) }));   // js/mock.js
    $('#loading').hidden = true;
    $('#app').hidden = false;
  }

  buildHeading();
  const driveList = fetch('data/drive-pdfs.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : {})).catch(() => ({}));   // no list: the papers open through /paper-pdf/
  fetch('data/papers-' + subject + '.json', { cache: 'no-cache' })   // always check for a newer list
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((json) => driveList.then((d) => { drive = d || {}; init(json); }))
    .catch((err) => {
      $('#loading').hidden = true;
      const s = $('#soon');
      s.hidden = false;
      s.textContent = 'The list of papers could not be loaded (' + err.message + '). Try reloading the page.';
    });
})();
