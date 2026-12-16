/* IAL Prep topic bank.
   Loads data/<subject>.json (built from the sorted past-paper bank) and shows every question part as a
   screenshot with notes on how it is asked, what the mark scheme rewards, where the paper is, and which
   earlier questions it depends on. Questions are chosen from a tree of Units, topics and spec
   points (as on the site before the new look), with a tab for each Unit over it; a row shows how much of it
   is done. In Maths each spec point opens into its sub concepts (data/subspec-maths.json). Any number of Units, topics and spec points can be combined. Search, paper, year, marks and
   "show" filters narrow the list. "Hence" parts are shown bundled with the part they build on.
   Keyboard shortcuts move between questions and mark them; the topics are kept in the address, and
   where you left off is saved for "Continue" in the navigation bar and on the landing page.
   The look (css/topicbank.css) and the shared moving parts (js/control.js: CTL) follow the site's
   Control style: typed headings, notifications, a sliding tab block. */
(function () {
  'use strict';

  const SUBJECTS = {
    physics: { label: 'Physics' },
    chemistry: { label: 'Chemistry' },
    biology: { label: 'Biology' },
    maths: { label: 'Maths' },
    // Cambridge International AS & A Level Information Technology (CAIE 9626).
    it: { label: 'IT', board: 'Cambridge' },
    // Pearson Edexcel International A Level Information Technology (WIT11 to WIT14): IT's other board.
    'it-edexcel': { label: 'IT' },
    // Cambridge International AS & A Level Computer Science (CAIE 9618, and 9608 before it).
    cs: { label: 'Computer Science', board: 'Cambridge' }
  };
  const PAGE = 30;
  const params = new URLSearchParams(location.search);
  let subject = params.get('s');
  if (!SUBJECTS[subject]) subject = 'physics';
  document.body.dataset.subject = subject;
  // The subject tabs at the top are links to each subject's bank; Q and E move between them.
  // IT's two boards (Cambridge 'it', Edexcel 'it-edexcel') share the IT tab: it opens the board in
  // use, this page's or the one last used (ialqb_board_it, js/nav.js).
  let itBoard = null;
  try { itBoard = localStorage.getItem('ialqb_board_it'); } catch (e) { /* storage blocked */ }
  document.querySelectorAll('#subjects [data-s]').forEach((a) => {
    if (a.dataset.s === 'it' && (subject === 'it-edexcel' || (subject !== 'it' && itBoard === 'it-edexcel'))) {
      a.dataset.s = 'it-edexcel';
      a.href = 'questions?s=it-edexcel';
    }
    if (a.dataset.s === subject) a.setAttribute('aria-current', 'page');
  });
  // The leaner question card: notes links in its top line, the mark scheme behind a button with
  // the card's actions. CRAZY mode (js/theme.js) keeps the old design's card.
  const LEAN = window.IALQB_OG !== true;
  // The site's shared moving parts (js/control.js, loaded with defer, so after this file runs): looked
  // up each time they are used, with plain stand-ins until it has loaded.
  const CTL_PLAIN = { typeIn: (n, t) => { if (n) n.textContent = t; }, toast() {}, placeInk() {}, reduce: window.matchMedia('(prefers-reduced-motion: reduce)') };
  const CTL = new Proxy({}, { get: (o, k) => (window.CTL && window.CTL[k]) || CTL_PLAIN[k] });

  // Search engines: this subject's own title, description and address on ialprep.com.
  function seo(title, desc, path) {
    document.title = title;
    const m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute('content', desc);
    let l = document.querySelector('link[rel="canonical"]');
    if (!l) { l = document.createElement('link'); l.rel = 'canonical'; document.head.appendChild(l); }
    l.href = 'https://ialprep.com/' + path;
  }
  // Whose mark schemes these are, for the notes under a mark scheme.
  const MS_OWNER = SUBJECTS[subject].board || 'Pearson';
  const MS_LAYOUT = SUBJECTS[subject].board || 'Edexcel';
  // A Cambridge subject has four papers where an Edexcel one has units.
  const PAPERS = SUBJECTS[subject].board === 'Cambridge';
  seo(SUBJECTS[subject].label + ' question bank · ' + (SUBJECTS[subject].board || 'Edexcel IAL') + ' · IAL Prep',
    (SUBJECTS[subject].board || 'Edexcel IAL') + ' ' + SUBJECTS[subject].label + ' past-paper questions sorted by unit, topic and spec point, with mark-scheme notes and AI practice questions.',
    'questions?s=' + subject);

  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; } },
    set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage blocked */ } }
  };
  const KEY_DONE = 'ialqb_tb_done_' + subject;
  const KEY_LATER = 'ialqb_tb_later_' + subject;
  const KEY_SEL = 'ialqb_tb_sel_' + subject;
  // Read by the navigation bar (js/nav.js) and the landing page (js/landing.js).
  const KEY_TOTAL = 'ialqb_tb_total_' + subject;        // how many questions the subject has
  const KEY_PROGRESS = 'ialqb_tb_progress_' + subject;  // done and total per Unit
  const KEY_LAST = 'ialqb_last_' + subject;             // where this subject was left: topic and question
  const KEY_LAST_ANY = 'ialqb_last';                    // the same, for the subject used last
  const done = new Set(store.get(KEY_DONE));
  const later = new Set(store.get(KEY_LATER));
  const selected = new Set(store.get(KEY_SEL));   // questions picked for the QP / MS download
  const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } };
  const writeJson = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage blocked */ } };

  /* The review queue, { id: { due: "YYYY-MM-DD", step: 0-4 } }, shared with the home page (which
     shows how many are due). "Review later" puts a question in it for tomorrow; marking a due
     question Done moves it on to the next gap, and after the last one it leaves the queue. */
  const KEY_REVIEW = 'ialqb_review_' + subject;
  const REVIEW_DAYS = [1, 3, 7, 14, 30];
  const dayStr = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = () => dayStr(new Date());
  const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dayStr(d); };
  const readReview = () => { const r = readJson(KEY_REVIEW); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; };
  let review = readReview();
  const saveReview = () => writeJson(KEY_REVIEW, review);
  const isDue = (id) => !!review[id] && String(review[id].due) <= today();

  /* The study planner's log (js/plan.js reads it): questions marked done on each spec point each
     day, reviews as "_r" and finished mocks as "_m", in 'ialqb_activity'
     { "YYYY-MM-DD": { <subject>: { <spec code>: n, _r: n, _m: [unit codes] } } }. Planner tasks
     tick themselves from it. Kept for 400 days. */
  function logActivity(code, delta) {
    if (!code) return;
    const act = readJson('ialqb_activity') || {};
    const d = today();
    const day = act[d] = act[d] || {};
    const per = day[subject] = day[subject] || {};
    if (typeof delta === 'string') {
      per[code] = Array.isArray(per[code]) ? per[code] : [];
      if (per[code].indexOf(delta) < 0) per[code].push(delta);
    } else per[code] = Math.max(0, (per[code] || 0) + delta);
    const keys = Object.keys(act).sort();
    keys.slice(0, Math.max(0, keys.length - 400)).forEach((k) => { delete act[k]; });
    writeJson('ialqb_activity', act);
  }
  const tell = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) { /* very old browser */ } };

  // Single-key shortcuts can be turned off in Settings ('ialqb_keys' = '0'); read each time, so a
  // change in another tab counts at once.
  const keysOff = () => { try { return localStorage.getItem('ialqb_keys') === '0'; } catch (e) { return false; } };
  const paintKeys = () => document.body.classList.toggle('tb-nokeys', keysOff());
  paintKeys();
  // The filters are a sheet (the Filters button, or the tab on the right edge) below 1380px, and
  // while a mark scheme is beside its question: body.tb-fsheet (css/topicbank.css).
  const filtersSheet = window.matchMedia('(max-width: 1380px)');
  // The formula sheet docked on the right (js/formulae.js, body.fx-docked) takes the filters' place too.
  const paintFsheet = () => document.body.classList.toggle('tb-fsheet', filtersSheet.matches || document.body.classList.contains('tb-reading') || document.body.classList.contains('fx-docked'));
  paintFsheet();

  let data = null;
  let byId = new Map();
  // sel: the spec points ticked, as "Unit > Topic > point" keys; empty means all topics.
  // years: the years ticked in the Year menu ("2026"); empty means every year.
  let state = { sel: new Set(), q: '', years: new Set(), marks: '', unit: '', show: '', only: null, shown: PAGE, sort: 'new', source: '' };
  // Pictures with Pearson's own answer lines (data/answerlines-<subject>.json, tools/find-answer-lines.py):
  // the student writes on the paper itself there (js/ink.js IALQB_INK.paper).
  let paperIds = new Set();
  // Photographs inside question pictures (data/qphotos-<subject>.json, tools/tidy-question-images.py):
  // id -> [[x, y, w, h], ...] as fractions of the picture. See addPhotos.
  let photoBoxes = {};
  // A mock paper sat on screen (?mock=<id>, made by js/mock.js on the past papers page).
  const mockId = params.get('mock');
  let mock = null;          // the mock as js/mock.js saved it, while sitting one
  let mockSet = new Set();  // its question parts in the bank
  let mockOrder = new Map(); // part id -> [place in the mock, question number]
  let mockFinished = false;

  // Which questions the bank shows: past papers and the AI practice questions together (''),
  // past papers only ('past') or AI practice only ('ai'). Remembered in this browser.
  const KEY_SOURCE = 'ialqb_tb_source';
  try { const v = localStorage.getItem(KEY_SOURCE); if (v === 'past' || v === 'ai') state.source = v; } catch (e) { /* storage blocked */ }
  // Pearson's regional papers (paper A, "WPH11/01A", set since 2025 alongside the main paper) can be
  // left out with a tick box. Remembered in this browser.
  const KEY_REGIONAL = 'ialqb_tb_noregional';
  const isRegional = (it) => !it.ai && /^W[A-Z]{2}\d{2}A_/.test(it.paper || '');
  try { state.noRegional = localStorage.getItem(KEY_REGIONAL) === '1'; } catch (e) { /* storage blocked */ }
  const inSource = (it) => !(state.noRegional && isRegional(it)) &&
    (state.source === 'past' ? !it.ai : state.source === 'ai' ? !!it.ai : true);

  // Pearson paper codes: W + PH/CH + spec digit + unit digit. WPH11 = Physics, current (2018) spec, Unit 1;
  // WPH04 = Physics, previous (2013) spec, Unit 4. Units 1-3 are International AS, units 4-6 are A2.
  const UNIT_NAMES = {
    physics: {
      1: 'Mechanics and Materials', 2: 'Waves and Electricity', 3: 'Practical Skills in Physics I',
      4: 'Further Mechanics, Fields and Particles', 5: 'Thermodynamics, Radiation, Oscillations and Cosmology',
      6: 'Practical Skills in Physics II', 7: 'Physics Practical Examination'
    },
    chemistry: {
      1: 'Structure, Bonding and Introduction to Organic Chemistry',
      2: 'Energetics, Group Chemistry, Halogenoalkanes and Analytical Techniques',
      3: 'Practical Skills in Chemistry I', 4: 'Rates, Equilibria and Further Organic Chemistry',
      5: 'Transition Metals and Organic Nitrogen Chemistry', 6: 'Practical Skills in Chemistry II',
      7: 'Chemistry Practical Examination'
    },
    biology: {
      1: 'Molecules, Diet, Transport and Health', 2: 'Cells, Development, Biodiversity and Conservation',
      3: 'Practical Skills in Biology I', 4: 'Energy, Environment, Microbiology and Immunity',
      5: 'Respiration, Internal Environment, Coordination and Gene Technology', 6: 'Practical Skills in Biology II'
    },
    // IT (Cambridge 9626): its topics, grouped under the paper that is set on them. Paper 1 also
    // asks theory questions on topics 8 to 11, and Paper 3 on topics 17 to 21: those are filed
    // with their topics, so the names say which topics each group holds.
    it: {
      1: 'Theory, topics 1 to 7', 2: 'Practical, topics 8 to 11',
      3: 'Advanced Theory, topics 12 to 16', 4: 'Advanced Practical, topics 17 to 21'
    },
    // Edexcel IT: Pearson gives the units no titles; these say what each covers (as in js/sitemap.js).
    'it-edexcel': {
      1: 'IT systems, networks and data', 2: 'Web development (HTML, CSS, JavaScript)',
      3: 'Data, enabling and emerging technologies', 4: 'Relational database development'
    },
    // Computer Science: the four papers stand where the other subjects have units.
    cs: {
      1: 'Theory Fundamentals', 2: 'Fundamental Problem-solving and Programming Skills',
      3: 'Advanced Theory', 4: 'Practical: Further Problem-solving and Programming'
    }
  };
  // IT's four papers, as the syllabus names them (a question's own paper, not the group it is filed in).
  const IT_PAPERS = { 1: 'Theory', 2: 'Practical', 3: 'Advanced Theory', 4: 'Advanced Practical' };
  // Maths paper codes: the two letters after W name the strand (MA Pure, FM Further Pure, ME Mechanics,
  // ST Statistics, DM Decision) and the two digits the unit in that strand. WMA01/WMA02 are the earlier
  // versions of Pure 1 and Pure 2; WDM01 is the earlier Decision 1.
  const MATHS_UNITS = {
    WMA11: ['P1', 'Pure Mathematics 1'], WMA01: ['P1', 'Pure Mathematics 1'],
    WMA12: ['P2', 'Pure Mathematics 2'], WMA02: ['P2', 'Pure Mathematics 2'],
    WMA13: ['P3', 'Pure Mathematics 3'], WMA14: ['P4', 'Pure Mathematics 4'],
    WFM01: ['FP1', 'Further Pure Mathematics 1'], WFM02: ['FP2', 'Further Pure Mathematics 2'], WFM03: ['FP3', 'Further Pure Mathematics 3'],
    WME01: ['M1', 'Mechanics 1'], WME02: ['M2', 'Mechanics 2'], WME03: ['M3', 'Mechanics 3'],
    WST01: ['S1', 'Statistics 1'], WST02: ['S2', 'Statistics 2'], WST03: ['S3', 'Statistics 3'],
    WDM11: ['D1', 'Decision Mathematics 1'], WDM01: ['D1', 'Decision Mathematics 1']
  };
  const MATHS_ORDER = ['P1', 'P2', 'P3', 'P4', 'FP1', 'FP2', 'FP3', 'M1', 'M2', 'M3', 'S1', 'S2', 'S3', 'D1'];
  const MATHS_OLD = ['WMA01', 'WMA02', 'WDM01'];
  const MONTHS = { Jan: 'January', Feb: 'February', May: 'May', Jun: 'June', Oct: 'October', Nov: 'November' };

  function unitInfo(code) {
    if (subject === 'maths') {
      const mu = MATHS_UNITS[code];
      if (!mu) return { code: code, n: 99, short: code, name: '', level: '', spec: '' };
      return { code: code, n: MATHS_ORDER.indexOf(mu[0]) + 1, short: 'Unit ' + mu[0], label: mu[0], name: mu[1], level: '',
        spec: MATHS_OLD.indexOf(code) >= 0 ? 'previous specification' : 'current specification' };
    }
    // A Cambridge Computer Science component: CS9618_12 is syllabus 9618, Paper 1, variant 2.
    const c = /^CS(9608|9618)_(\d)(\d)$/.exec(code || '');
    if (c) {
      const pn = parseInt(c[2], 10);
      return { code: code, n: pn, short: 'Paper ' + c[2] + c[3], name: (UNIT_NAMES.cs || {})[pn] || '',
        level: pn <= 2 ? 'International AS Level' : 'International A Level',
        spec: c[1] === '9618' ? 'current syllabus (9618)' : 'previous syllabus (9608)' };
    }
    // A Cambridge IT component: IT9626_12 is Paper 1, variant 2; the practical papers have one
    // version each, written 02 and 04.
    const t = /^IT9626_(\d)(\d)$/.exec(code || '');
    if (t) {
      const pn = parseInt(t[1] === '0' ? t[2] : t[1], 10);
      return { code: code, n: pn, short: 'Paper ' + (t[1] === '0' ? t[2] : t[1] + t[2]), name: IT_PAPERS[pn] || '',
        level: pn <= 2 ? 'International AS Level' : 'International A Level', spec: 'syllabus 9626' };
    }
    const m = /^W(PH|CH|BI|IT)(\d)(\d)$/.exec(code || '');
    if (!m) return { code: code, short: code, name: '', level: '', spec: '' };
    const spec = m[2] === '1' ? 'current 2018 specification' : 'previous 2013 specification';
    const n = parseInt(m[3], 10);
    // The sciences have six units, three for the AS; Edexcel IT has four, two for the AS.
    const level = n === 7 ? 'practical examination' : (n <= (m[1] === 'IT' ? 2 : 3) ? 'International AS' : 'International A2');
    const name = (UNIT_NAMES[subject] || {})[n] || '';
    return { code: code, n: n, short: 'Unit ' + n, name: name, level: level, spec: spec };
  }

  function sessionLabel(it) { return (MONTHS[it.month] || it.month) + ' ' + it.year; }

  function paperLabel(it) {
    if (it.ai) return it.pred ? 'AI predicted question' : 'AI practice question';
    const u = unitInfo(it.unit);
    // 2025 and 2026 sessions have a regional "A" version of some papers (WPH11A_Jan2026): a different paper.
    const variant = isRegional(it) ? ' (regional paper A)' : '';
    return SUBJECTS[subject].label + ' ' + u.short + variant + ' · ' + sessionLabel(it);
  }

  function partLabel(it) {
    if (it.ai) return '';
    if (!it.part) return 'Q' + it.q;
    return 'Q' + it.q + '(' + it.part.split('+').join(') + (') + ')';
  }

  function pathKey(path) { return path.join(' > '); }

  /* ---------- Progress through the topic tree ----------
     Every Unit, topic and spec point in the tree shows how many of its questions are done, and
     each Unit has a bar. Keys: '' for everything, then the Unit, "Unit > Topic" and
     "Unit > Topic > point". Marking a question done updates the four counts it belongs to. */
  const nodes = new Map();
  const itemPath = (it) => it.path || ['Unmapped', 'Unmapped', 'none'];
  const keysOf = (it) => {
    const p = itemPath(it);
    return ['', p[0], pathKey([p[0], p[1]]), pathKey(p)].concat(subKeys(it));
  };

  /* ---------- Sub concepts (Maths) ----------
     Each Maths spec point is split into sub concepts, one technique each (data/subspec-maths.json,
     made by tools/build-subspec.py), shown as one more level of the tree. A question is filed under
     one or more of its spec point's sub concepts. A sub concept's key is its spec point's key and its
     code ("... > P1.4.3 - Applications... > P1.4.3b"); ?code=P1.4.3b in the address opens it.
     subList: spec code -> [[letter, name], ...]; subOf: question id -> its letters. A question under a
     split spec point that is not filed yet goes under "Other questions" (letter "?"), so none is lost. */
  let subList = new Map();
  let subOf = new Map();
  const OTHER = '?';
  function subKeys(it) {
    if (it._subs) return it._subs;
    const list = it.path ? subList.get(it.topic) : null;
    let out = [];
    if (list) {
      const pk = pathKey(itemPath(it));
      const mine = (subOf.get(it.id) || []).filter((x) => list.some((s) => s[0] === x));
      out = (mine.length ? mine : [OTHER]).map((x) => pk + ' > ' + it.topic + x);
    }
    it._subs = out;
    return out;
  }
  // The rows of the tree a question is in at the bottom level: its sub concepts, or its spec point
  // when that is not split in the tree (splitPoints: the spec points shown with two or more sub
  // concepts; with the AI questions left out, say, a spec point can be down to one).
  let splitPoints = new Set();
  const itemLeaves = (it) => { const pk = pathKey(itemPath(it)); return splitPoints.has(pk) ? subKeys(it) : [pk]; };
  // A sub concept's code ("P1.4.3b"), name and spec point key; null for any other row.
  function subInfo(key) {
    const p = key.split(' > ');
    if (p.length < 4) return null;
    const code = p[3].slice(0, -1);
    const letter = p[3].slice(-1);
    const s = (subList.get(code) || []).find((x) => x[0] === letter);
    return { code: p[3], letter: letter, point: p.slice(0, 3).join(' > '), text: s ? s[1] : 'Other questions' };
  }
  const subNames = (it) => subKeys(it).map((k) => subInfo(k).text).join(' ');

  // A node's row in the tree shows its progress: its number is the questions in it ("937"), or
  // those done of them once started ("12/937"); --p, the part done, fills a Unit's line.
  function paintNode(key) {
    const n = nodes.get(key);
    if (!n || !n.els) return;
    const p = n.total ? n.done / n.total : 0;
    n.els.forEach((e) => {
      e.style.setProperty('--p', p.toFixed(3));
      e.classList.toggle('is-full', n.total > 0 && n.done === n.total);
      e.classList.toggle('is-started', n.done > 0 && n.done < n.total);
      if (e.dataset.label) e.setAttribute('aria-label', e.dataset.label + ', ' + n.done + ' of ' + n.total + ' done');
      const c = e.querySelector('.tree-count');
      // A Unit's row (the leaner card's design) gives its part done; its title, the counts.
      if (c && e.classList.contains('is-pc')) {
        const pc = Math.round(100 * p);
        c.textContent = n.done && !pc ? '<1%' : pc + '%';
        e.title = e.dataset.label + ': ' + n.done.toLocaleString() + ' of ' + n.total.toLocaleString() + ' questions done';
      } else if (c) c.textContent = n.done ? n.done.toLocaleString() + '/' + n.total.toLocaleString() : n.total.toLocaleString();
    });
  }

  // Done and total per Unit, for the navigation bar's menus and the landing page.
  function saveProgress() {
    const units = {};
    nodes.forEach((n, key) => {
      const m = !key.includes(' > ') && /^Unit (\S+)/.exec(key);
      if (m) units[m[1]] = [n.done, n.total];
    });
    const all = nodes.get('');
    writeJson(KEY_PROGRESS, { units: units, all: all ? [all.done, all.total] : null });
  }

  function bumpProgress(it, delta) {
    keysOf(it).forEach((k) => {
      const n = nodes.get(k);
      if (n) { n.done += delta; paintNode(k); }
    });
    saveProgress();
    paintMenus();
    paintGridCount();
  }

  // The tree as built, in its order: [{ name, kids: [{ name, kids: [{ name }] }] }]. The Unit,
  // Topic and Spec point menus over the questions are filled from it.
  let treeData = [];
  // The spec point keys under every row of the tree ('' for all of them), the rows' tick boxes,
  // and the rows themselves (a Unit or topic's summary, a spec point's line).
  const leaves = new Map();
  const ticks = new Map();
  const rowOf = new Map();
  let allPoints = [];          // every spec point's key, in the tree's order
  let subCodeKey = new Map();  // a sub concept's code (P1.4.3b) -> its key

  // The tick box sits in a label that is its hit area: the 16px square on a mouse, 44px on touch.
  function tickBox(key, name) {
    const box = el('input', 'ctl-check tree-tick');
    box.type = 'checkbox';
    box.dataset.key = key;
    box.setAttribute('aria-label', 'Include ' + name);
    ticks.set(key, box);
    const hit = el('label', 'tree-hit');
    hit.appendChild(box);
    return hit;
  }

  /* ---------- Ready-made topic PDFs ----------
     Every topic's questions and mark schemes as PDFs made ahead of time (tools/notes/
     build-bank-pdfs.mjs), so they open at once. data/bank-pdfs-<subject>.json lists them; the
     files are on the GitHub release bank-<subject> and open in the browser on ialprep.com. */
  let readyMade = null;
  // A 6-marker: one part of a question worth 6 marks on its own (usually an extended explain or a
  // longer calculation). Parts the bank joined together (a+b, part "b+c") are left out, even when
  // they add up to 6.
  const isSixer = (it) => it.marks === 6 && !(it.bundle && it.bundle.length) && !/\+/.test(it.part || '');
  // PDFs with a Google Drive copy (data/drive-pdfs.json, "<release>/<file>" -> Drive id) link straight
  // to their Drive page: an address without ".pdf", so download managers leave it to the browser.
  let driveIds = {};
  const driveHref = (key) => (driveIds[key] ? 'https://drive.google.com/file/d/' + driveIds[key] + '/view' : null);
  const FILE_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.5v9m0 0-3.6-3.6M10 12.5l3.6-3.6M4 16h12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const mb = (bytes) => (bytes / 1048576 < 0.95 ? Math.max(0.1, bytes / 1048576).toFixed(1) : Math.round(bytes / 1048576)) + ' MB';
  function readyHref(f) {
    // On ialprep.com and in a local preview (tools/serve.py copies its rules) the PDFs open through
    // functions/paper-pdf: the Google Drive copy (data/drive-pdfs.json), else R2. Add ?pdfpreview=1
    // to a local address to read them from bank-pdfs-preview/ instead, where build-bank-pdfs.mjs
    // --preview puts fresh copies to look at before they are uploaded.
    const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    const preview = local && /[?&]pdfpreview=1\b/.test(location.search);
    // A subject kept in the extra bank (readyMade.extra: Computer Science, IT) has its PDFs there too.
    if (readyMade.extra) return EXTRA + 'bankpdf/' + subject + '/' + encodeURIComponent(f.file) + (f.bytes ? '?v=' + f.bytes : '');
    const drive = !preview && driveHref(readyMade.tag + '/' + f.file);
    if (drive) return drive;
    const base = preview ? 'bank-pdfs-preview/' : (location.hostname === 'ialprep.com' || local ? '/paper-pdf/' : RELEASES);
    // The file's size is on the link, so a rebuilt PDF has a new address: browsers and the
    // site's PDF cache (functions/paper-pdf) fetch it again instead of keeping the old one a day.
    return base + readyMade.tag + '/' + encodeURIComponent(f.file) + (f.bytes ? '?v=' + f.bytes : '');
  }
  // One download button: kind 'qp' is the questions PDF, 'ms' the mark scheme PDF; the file size is on it.
  function pdfButton(f, kind, title) {
    const a = el('a', 'pb-btn' + (kind === 'ms' ? ' is-ms' : ''));
    a.innerHTML = FILE_ICON;
    a.append(kind === 'ms' ? 'Mark scheme PDF' : 'Questions PDF', el('small', null, mb(f.bytes)));
    a.href = readyHref(f);
    a.target = '_blank';
    a.rel = 'noopener';
    a.title = title;
    a.setAttribute('aria-label', title + ' (' + mb(f.bytes) + ')');
    return a;
  }
  // The Questions and Mark scheme buttons of one ready-made paper. what: where its questions are
  // from, for the button's description ("on Mechanics", "in Unit 1 Mechanics and Materials").
  function pdfButtons(ready, what) {
    const box = el('div', 'pb-btns');
    if (ready.qp) box.appendChild(pdfButton(ready.qp, 'qp', 'Open all ' + ready.n + ' questions ' + what + ' as a PDF'));
    if (ready.ms) box.appendChild(pdfButton(ready.ms, 'ms', 'Open the mark scheme for all ' + ready.n + ' questions ' + what + ' as a PDF'));
    return box;
  }

  function buildTree() {
    const tree = new Map();
    nodes.clear();
    data.items.filter(inSource).forEach((it) => {
      const p = itemPath(it);
      keysOf(it).forEach((k) => {
        let n = nodes.get(k);
        if (!n) { n = { total: 0, done: 0, els: [] }; nodes.set(k, n); }
        n.total++;
        if (done.has(it.id)) n.done++;
      });
      let u = tree.get(p[0]);
      if (!u) { u = { name: p[0], kids: new Map() }; tree.set(p[0], u); }
      let t = u.kids.get(p[1]);
      if (!t) { t = { name: p[1], kids: new Map() }; u.kids.set(p[1], t); }
      let s = t.kids.get(p[2]);
      if (!s) { s = { name: p[2], kids: new Map() }; t.kids.set(p[2], s); }
      subKeys(it).forEach((k) => { const c = k.split(' > ')[3]; if (!s.kids.has(c)) s.kids.set(c, { name: c }); });
    });
    // Sub concepts in the order of their list, "Other questions" last.
    const subOrder = (s) => {
      const list = subList.get(s.name.split(' - ')[0]) || [];
      const at = (x) => { const i = list.findIndex((r) => r[0] === x.name.slice(-1)); return i < 0 ? 99 : i; };
      return [...s.kids.values()].sort((a, b) => at(a) - at(b));
    };
    const unitKey = (name) => {
      if (subject !== 'maths') return null;
      const m = /^Unit (\S+)/.exec(name);
      const i = m ? MATHS_ORDER.indexOf(m[1]) : -1;
      return i < 0 ? 99 : i;
    };
    const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
    treeData = [...tree.values()].sort((a, b) => {
      const ka = unitKey(a.name);
      const kb = unitKey(b.name);
      if (ka !== null && ka !== kb) return ka - kb;
      // General skills after the Units.
      const ga = /^General/.test(a.name) ? 1 : 0;
      const gb = /^General/.test(b.name) ? 1 : 0;
      return ga - gb || byName(a, b);
    }).map((u) => ({
      name: u.name,
      // Topics in specification order (by their first spec point: Mechanics S1 before Materials S23).
      kids: [...u.kids.values()].map((t) => ({ name: t.name, kids: [...t.kids.values()].sort(byName).map((s) => ({ name: s.name, kids: s.kids.size > 1 ? subOrder(s) : [] })) }))
        .sort((a, b) => /^Topic \d/.test(a.name) && /^Topic \d/.test(b.name) ? byName(a, b) : byName(a.kids[0], b.kids[0]))
    }));
    leaves.clear();
    leaves.set('', []);
    allPoints = [];
    subCodeKey = new Map();
    splitPoints = new Set();
    treeData.forEach((u) => {
      leaves.set(u.name, []);
      u.kids.forEach((t) => {
        const tk = pathKey([u.name, t.name]);
        leaves.set(tk, []);
        t.kids.forEach((s) => {
          const sk = pathKey([tk, s.name]);
          allPoints.push(sk);
          // A split spec point's leaves are its sub concepts; any other spec point is its own leaf.
          const ls = s.kids.length ? s.kids.map((x) => pathKey([sk, x.name])) : [sk];
          if (s.kids.length) splitPoints.add(sk);
          ls.forEach((lk) => {
            if (lk !== sk) subCodeKey.set(lk.split(' > ')[3], lk);
            [...new Set([lk, sk, tk, u.name, ''])].forEach((k) => { if (!leaves.has(k)) leaves.set(k, []); leaves.get(k).push(lk); });
          });
        });
      });
    });
    if (gridUnit >= treeData.length) gridUnit = -1;
    drawUnitTabs();
    drawTree();
  }

  /* ---------- Unit tabs and the tree of spec points ----------
     The tree is laid out as on the site before the new look: All topics, then every Unit, its
     topics and their spec points, each row with a tick box (to combine it with others), its name
     (to choose just it) and its number of questions; a line under each Unit fills as they are done.
     Units and topics open and close. gridUnit: the Unit tab lit (its index in treeData), or -1 for
     All; it follows the choice, and a tab chooses its Unit and opens it in the tree. */
  let gridUnit = -1;

  // "Unit 1", "P1", "Skills": the short name on a Unit's tab.
  function unitTab(name) {
    if (/^General/.test(name)) return 'Skills';
    const m = /^Unit (\S+)/.exec(name);
    if (!m) return name;
    // Computer Science is sorted by its four papers, not units.
    return subject === 'maths' ? m[1] : (PAPERS ? 'Paper ' : 'Unit ') + m[1];
  }
  // "Unit 1: Mechanics and Materials".
  function unitTitle(name) {
    const m = /^Unit (\S+)\s+(.*)$/.exec(name);
    if (!m) return name;
    // The data's own Unit names can be cut short; the full ones are in UNIT_NAMES.
    const full = subject !== 'maths' && (UNIT_NAMES[subject] || {})[m[1]];
    return unitTab(name) + ': ' + (full || m[2]);
  }
  const topicName = (name) => name.replace(/^Topic \d+\s+/, '');

  // A spec point's code, readable name and notes section, from data/specnames-<subject>.json
  // (named as on the unit pages), or worked out from the bank's own short form.
  let specNames = {};
  function pointInfo(key) {
    const p = key.split(' > ');
    const raw = p[2] || key;
    const known = specNames[key];
    const m = /^(\S+)\s+-\s+(.*)$/.exec(raw);
    let code = known ? known[0] : m ? m[1] : raw;
    let text = known ? known[1] : m ? m[2] : raw;
    if (!text || text === code) text = topicName(p[1] || code);
    text = text.charAt(0).toUpperCase() + text.slice(1);
    return { code: code, text: text, notes: known ? known[2] : null };
  }
  // The code at the start of a spec point's row: "S4", "B1.20", "D1.3.4"; a practical skill's stage
  // ("P3.planning") shows just its Unit's code, since its name says the stage.
  const rowCode = (code) => code.replace(/\.[a-z]+$/, '');

  function drawUnitTabs() {
    const host = $('#units');
    host.querySelectorAll('.ctl-tab').forEach((b) => b.remove());
    const tab = (i, label, title) => {
      const b = el('button', 'ctl-tab', label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.dataset.i = i;
      if (title) b.title = title;
      host.appendChild(b);
    };
    tab(-1, 'All', 'Every unit');
    treeData.forEach((u, i) => tab(i, unitTab(u.name), unitTitle(u.name)));
    paintUnitTabs(false);
  }
  function paintUnitTabs(flash) {
    const host = $('#units');
    host.querySelectorAll('.ctl-tab').forEach((b) => {
      const on = +b.dataset.i === gridUnit;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && b.scrollIntoView && host.scrollWidth > host.clientWidth) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    requestAnimationFrame(() => { CTL.placeInk(host, flash); paintTabFade(); });
    const line = $('#unit-name');
    line.textContent = '';
    // The line under the tabs names the Unit chosen, its level and paper codes. With All chosen it
    // would only repeat the tab, so it is hidden; Make a mock paper sits at the end of the tab row.
    line.hidden = gridUnit < 0;
    if (gridUnit < 0) {
      line.appendChild(el('b', null, PAPERS ? 'All papers' : 'All units'));
      line.appendChild(el('span', null, SUBJECTS[subject].label + (PAPERS ? ', every paper and topic' : ', every unit and topic')));
    } else {
      const u = treeData[gridUnit];
      line.appendChild(el('b', null, unitTitle(u.name)));
      // Only the Unit's own papers: a question from another paper can be filed under it (Maths' P1
      // holds questions from FP1 and M1 papers), and its code is not this Unit's.
      const m = /^Unit (\S+)/.exec(u.name);
      const own = (it) => {
        const info = unitInfo(it.unit);
        return subject === 'maths' ? !!m && info.label === m[1] : !!m && String(info.n) === m[1];
      };
      const mine = data.items.filter((it) => it.path && it.path[0] === u.name && !it.ai && own(it));
      if (mine.length) {
        const info = unitInfo(mine[0].unit);
        if (info.level) line.appendChild(el('span', null, (SUBJECTS[subject].board || 'Edexcel') + ' ' + info.level + ' ' + SUBJECTS[subject].label));
        line.appendChild(el('span', null, [...new Set(mine.map((it) => it.unit))].sort().join(', ')));
      }
      // IT: a theory paper also asks about the practical paper's topics.
      if (subject === 'it' && m && (m[1] === '2' || m[1] === '4')) {
        line.appendChild(el('span', null, 'with the theory questions Paper ' + (m[1] === '2' ? '1' : '3') + ' asks on these topics'));
      }
    }
    // (The Cambridge subjects and Edexcel IT have no mock paper maker.)
    const noMock = PAPERS || subject === 'it-edexcel';
    let mk = $('.tb-units-row .tb-unit-mock');
    if (!noMock && !mk) { mk = el('a', 'tb-unit-mock', 'Make a mock paper'); $('.tb-units-row').appendChild(mk); }
    if (mk) { mk.hidden = noMock; mk.href = 'papers?s=' + subject + '#mock'; }
    followSheet();
  }

  // The Unit tabs scroll sideways when they do not fit (Maths has 16): a fade at the edge that has
  // more tells the reader so.
  function paintTabFade() {
    const t = $('#units');
    const more = t.scrollWidth - t.clientWidth;
    t.classList.toggle('is-more-l', more > 2 && t.scrollLeft > 2);
    t.classList.toggle('is-more-r', more > 2 && t.scrollLeft < more - 2);
  }

  const CHEVRON = '<svg class="tree-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="m4.5 2.5 3.5 3.5-3.5 3.5"/></svg>';

  // A row's name (after a dim code, if it has one), its number and, for a Unit, its line.
  function rowParts(row, key, name, code, withBar) {
    const label = el('span', 'tree-name');
    if (code) label.append(el('span', 'tree-code', code), ' ');
    // A Unit's row: "Unit 1" over its name in small type (two lines at most; the full name in the
    // row's title), and its part done as a percentage.
    const unit = LEAN && withBar && key && /^([^:]+):\s*(.+)$/.exec(name);
    if (unit) {
      const t = el('span', 'tree-text tree-unit-t');
      t.append(el('b', null, unit[1]), el('span', null, unit[2]));
      label.appendChild(t);
      row.classList.add('is-pc');
    } else label.appendChild(el('span', 'tree-text', name));
    const count = el('span', 'tree-count');
    count.setAttribute('aria-hidden', 'true');
    row.append(label, count);
    if (withBar) {
      const bar = el('span', 'tree-bar');
      bar.setAttribute('aria-hidden', 'true');
      row.appendChild(bar);
    }
    row.dataset.label = (code ? code + ' ' : '') + name;
    const n = nodes.get(key);
    if (n) n.els.push(row);
    paintNode(key);
  }

  function drawTree() {
    const host = $('#tree');
    // Drawn again when a filter changes the counts: the Units and topics open stay open.
    const first = !host.firstChild;
    const wasOpen = new Set([...host.querySelectorAll('details[open] > summary')].map((x) => x.dataset.path));
    host.textContent = '';
    ticks.clear();
    rowOf.clear();
    nodes.forEach((n) => { n.els = []; });
    let i = 0;
    treeCodes = new Set();
    const all = el('button', 'tree-all');
    all.type = 'button';
    all.dataset.path = '';
    rowParts(all, '', 'All topics', null, true);
    all.style.setProperty('--i', i++);
    rowOf.set('', all);
    host.appendChild(all);
    treeData.forEach((u) => {
      const d1 = el('details', 'tree-unit');
      d1.open = wasOpen.has(u.name);
      d1.style.setProperty('--i', i++);
      const s1 = el('summary', 'tree-row');
      s1.dataset.path = u.name;
      s1.insertAdjacentHTML('beforeend', CHEVRON);
      s1.appendChild(tickBox(u.name, unitTitle(u.name)));
      rowParts(s1, u.name, unitTitle(u.name), null, true);
      rowOf.set(u.name, s1);
      const topics = el('div', 'tree-kids');
      u.kids.forEach((t) => {
        const tk = pathKey([u.name, t.name]);
        const d2 = el('details', 'tree-topic');
        d2.open = wasOpen.has(tk);
        const s2 = el('summary', 'tree-row');
        s2.dataset.path = tk;
        s2.insertAdjacentHTML('beforeend', CHEVRON);
        s2.appendChild(tickBox(tk, topicName(t.name)));
        const num = /^Topic (\d+)\s/.exec(t.name);
        rowParts(s2, tk, topicName(t.name), num ? 'Topic ' + num[1] : null, false);
        rowOf.set(tk, s2);
        const points = el('div', 'tree-kids');
        t.kids.forEach((s) => {
          const sk = pathKey([tk, s.name]);
          const info = pointInfo(sk);
          const code = rowCode(info.code);
          treeCodes.add(code);
          // A spec point split into sub concepts opens like a topic: its name chooses the whole spec
          // point, and its sub concepts are rows of their own under it.
          if (s.kids.length) {
            const d3 = el('details', 'tree-point');
            d3.open = wasOpen.has(sk);
            const s3 = el('summary', 'tree-row');
            s3.dataset.path = sk;
            s3.insertAdjacentHTML('beforeend', CHEVRON);
            s3.appendChild(tickBox(sk, info.code + ' ' + info.text));
            rowParts(s3, sk, info.text, code, false);
            rowOf.set(sk, s3);
            const subs = el('div', 'tree-kids');
            s.kids.forEach((x) => {
              const xk = pathKey([sk, x.name]);
              const sub = subInfo(xk);
              const row = el('div', 'tree-leaf tree-sub');
              row.appendChild(tickBox(xk, sub.text));
              const b = el('button', 'tree-go');
              b.type = 'button';
              b.dataset.path = xk;
              rowParts(b, xk, sub.text, null, false);
              rowOf.set(xk, b);
              row.appendChild(b);
              subs.appendChild(row);
            });
            d3.append(s3, subs);
            points.appendChild(d3);
            return;
          }
          const row = el('div', 'tree-leaf');
          row.appendChild(tickBox(sk, info.code + ' ' + info.text));
          const b = el('button', 'tree-go');
          b.type = 'button';
          b.dataset.path = sk;
          rowParts(b, sk, info.text, code, false);
          rowOf.set(sk, b);
          row.appendChild(b);
          points.appendChild(row);
        });
        d2.append(s2, points);
        topics.appendChild(d2);
      });
      d1.append(s1, topics);
      host.appendChild(d1);
    });
    sizeCodes();
    paintGridCount();
    if (first && !CTL.reduce.matches) {
      host.classList.remove('is-in');
      void host.offsetWidth;
      host.classList.add('is-in');
    }
  }

  // The spec points' codes in a column as wide as the longest code of the subject ("S12", "FP1.2.10"),
  // measured once in the codes' own type (again when the web font arrives).
  let treeCodes = new Set();
  function sizeCodes() {
    const host = $('#tree');
    const probe = el('span', 'tree-code');
    probe.style.cssText = 'position:absolute;visibility:hidden;display:inline-block;white-space:pre;font-size:13px';
    probe.textContent = [...treeCodes].join('\n');
    host.appendChild(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    if (w) host.style.setProperty('--code-w', Math.ceil(w) + 'px');
  }

  // "4/174": spec points with every question done, of all of them.
  function paintGridCount() {
    const keys = allPoints;
    const full = keys.filter((k) => { const n = nodes.get(k); return n && n.total && n.done === n.total; }).length;
    $('#grid-n').textContent = full + '/' + keys.length;
  }

  // Opens a Unit or topic in the tree, or closes it.
  function setOpen(det, open) {
    if (det.open === open) return;
    det.open = open;
  }

  // A Unit tab: its Unit open in the tree (the others closed) and scrolled to the top of the panel.
  // The All tab closes them all, so the tree is the list of Units again.
  function revealUnit(i) {
    document.querySelectorAll('#tree > .tree-unit').forEach((d, j) => setOpen(d, j === i));
    const sb = $('#sidebar');
    if (i < 0) { sb.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); return; }
    const row = rowOf.get(treeData[i].name);
    if (!row || narrow()) return;
    const top = sb.scrollTop + row.getBoundingClientRect().top - sb.getBoundingClientRect().top - 8;
    sb.scrollTo({ top: Math.max(0, top), behavior: calm() ? 'auto' : 'smooth' });
  }

  function setGridUnit(i, choose) {
    if (i < -1 || i >= treeData.length) return;
    gridUnit = i;
    paintUnitTabs(true);
    revealUnit(i);
    if (choose) {
      setChoice(i < 0 ? [] : [treeData[i].name]);
      applyChoice('unit');
    } else {
      showChoice(false);
    }
  }

  /* ---------- Prebuilt topical papers ----------
     A page of its own, the second button under the heading: every Unit and its topics, each with
     a Questions PDF and a Mark scheme PDF from the ready-made list. A Unit that has just one
     topic (General skills, the practical units) is a single row. The Units keep the tree's order. */
  let view = 'questions';   // 'questions' or 'papers'
  let pbOpen = true;        // do the Units' topic lists start open? (not when there are very many topics)
  const pbUnits = [];       // { box, rows: [{ li, text }], text, multi }, for the search box

  function practiseLink(key) {
    const b = el('button', 'pb-row-link', 'Practise online');
    b.type = 'button';
    b.addEventListener('click', () => practise(key));
    return b;
  }

  function buildPrebuilt() {
    const host = $('#pb-list');
    host.textContent = '';
    pbUnits.length = 0;
    if (!readyMade) return;
    pbOpen = Object.keys(readyMade.topics).length <= 40;
    treeData.forEach((u) => {
      const topics = u.kids.map((t) => ({ name: t.name, key: pathKey([u.name, t.name]) })).filter((t) => readyMade.topics[t.key]);
      // One topic: its questions are the Unit's, so it is one row, not a Unit with a topic inside it.
      const whole = (readyMade.units && readyMade.units[u.name]) || (topics.length === 1 ? readyMade.topics[topics[0].key] : null);
      if (!whole && !topics.length) return;
      const multi = topics.length > 1;
      const box = el(multi ? 'details' : 'div', 'pb-unit');
      if (multi) box.open = pbOpen;
      const head = el(multi ? 'summary' : 'div', 'pb-unit-head');
      const title = el('span', 'pb-unit-title');
      title.appendChild(el('strong', null, u.name));
      const sub = el('span');
      const nq = (whole ? whole.n : topics.reduce((t, x) => t + readyMade.topics[x.key].n, 0)).toLocaleString() + ' questions';
      if (multi) {
        // Closed, it says what is inside; the topics each have their own Questions and Mark scheme PDFs.
        sub.append(el('span', 'pb-when-open', nq + ' in ' + topics.length + ' topics'), el('span', 'pb-when-closed', nq + ', show the ' + topics.length + ' topics'));
      } else {
        sub.append(el('span', null, nq), practiseLink(u.name));
      }
      title.appendChild(sub);
      head.appendChild(title);
      const six = readyMade.six && readyMade.six[u.name];
      const wholes = el('div', 'pb-wholes');
      if (whole) {
        const wrap = el('div', 'pb-whole');
        if (multi || six) wrap.appendChild(el('span', null, multi ? 'Whole unit' : 'All questions'));
        wrap.appendChild(pdfButtons(whole, 'in ' + u.name));
        wholes.appendChild(wrap);
      }
      // The Unit's 6-markers: every question part worth 6 marks on its own, in one PDF.
      if (six) {
        const wrap = el('div', 'pb-whole pb-six');
        wrap.title = 'Every part of a question worth 6 marks on its own (' + six.n + ' in this unit)';
        wrap.appendChild(el('span', null, '6-markers (' + six.n + ')'));
        wrap.appendChild(pdfButtons(six, 'worth 6 marks in ' + u.name));
        wholes.appendChild(wrap);
      }
      if (wholes.firstChild) head.appendChild(wholes);
      box.appendChild(head);
      const rows = [];
      if (multi) {
        const list = el('ul', 'pb-topics');
        topics.forEach((t) => {
          const r = readyMade.topics[t.key];
          const li = el('li', 'pb-row');
          const name = el('p', 'pb-row-name', t.name);
          const note = el('span');
          note.append(el('span', null, r.n.toLocaleString() + ' questions'), practiseLink(t.key));
          name.appendChild(note);
          li.append(name, pdfButtons(r, 'on ' + t.name));
          list.appendChild(li);
          rows.push({ li: li, text: t.name.toLowerCase() });
        });
        box.appendChild(list);
      }
      host.appendChild(box);
      pbUnits.push({ box: box, rows: rows, multi: multi, text: (u.name + ' ' + (multi ? '' : topics.map((t) => t.name).join(' '))).toLowerCase() });
    });
    $('#pb-fold').hidden = !pbUnits.some((u) => u.multi);
    $('#pb-fold').textContent = pbOpen ? 'Collapse all' : 'Expand all';
    pbFilter();
  }

  // The search box: a Unit that matches shows all its topics, otherwise only the topics that do.
  function pbFilter() {
    const q = $('#pb-find').value.trim().toLowerCase();
    let shown = 0;
    pbUnits.forEach((u) => {
      const unitHit = !q || u.text.indexOf(q) >= 0;
      let any = false;
      u.rows.forEach((r) => {
        const hit = unitHit || r.text.indexOf(q) >= 0;
        r.li.hidden = !hit;
        if (hit) any = true;
      });
      u.box.hidden = !(unitHit || any);
      if (!u.box.hidden) shown++;
      if (u.multi && q) u.box.open = true;
    });
    $('#pb-empty').hidden = shown > 0;
  }

  // mode: 'push' or 'replace' also puts the view in the address (?view=papers); null leaves the address alone.
  function setView(v, mode) {
    if (v === 'papers' && focusMode) setFocus(false);
    view = v === 'papers' && readyMade ? 'papers' : 'questions';
    const papers = view === 'papers';
    $('#app').hidden = papers || !data;   // the keyboard shortcuts and "Continue" also check this
    $('#prebuilt').hidden = !papers;
    paintViews(!!mode);
    if (!mode) return;
    const u = new URL(location.href);
    if (papers) u.searchParams.set('view', 'papers'); else u.searchParams.delete('view');
    if (u.href !== location.href) {
      try { history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', u.href); } catch (err) { /* address cannot change here */ }
    }
    if (mode === 'push') $('#views').scrollIntoView({ block: 'start' });
  }

  // The tabs under the heading: Practice questions, Due for review (when any are due) and the papers.
  function paintViews(flash) {
    const papers = view === 'papers';
    const due = !papers && state.show === 'due';
    $('#view-q').setAttribute('aria-pressed', String(!papers && !due));
    $('#view-due').setAttribute('aria-pressed', String(due));
    $('#view-p').setAttribute('aria-pressed', String(papers));
    CTL.placeInk($('#views'), flash);
  }

  // How many questions are due for review today: on the Due for review tab and in the Show menu.
  function paintDue() {
    if (!data) return;
    const n = Object.keys(review).filter((id) => byId.has(id) && isDue(id)).length;
    const keep = n > 0 || state.show === 'due';
    const tab = $('#view-due');
    const was = tab.hidden;
    tab.hidden = !keep;
    $('#views').hidden = !readyMade && !keep;
    $('#due-n').textContent = '(' + n.toLocaleString() + ')';
    const opt = $('#f-show option[value="due"]');
    opt.hidden = !keep;
    opt.textContent = 'Due for review today (' + n.toLocaleString() + ')';
    if (was !== tab.hidden) requestAnimationFrame(() => CTL.placeInk($('#views'), false));
  }

  // The Show menu, also set by the Due for review tab and ?due=1.
  function setShow(v, push) {
    state.show = v;
    $('#f-show').value = v;
    state.only = null;
    render(true);
    paintDue();
    paintViews(true);
    syncUrl(!!push);
  }

  // From a prebuilt paper's "Practise online": the questions view, on that Unit or topic.
  function practise(key) {
    setView('questions', null);
    $('#resume').hidden = true;
    setChoice([key]);
    state.only = null;
    showChoice(true);
    render(true);
    syncUrl(true);
    $('#qlist').scrollIntoView({ block: 'start' });
  }

  // The year squares: "All years" is pressed when no year is picked.
  function paintYears() {
    document.querySelectorAll('#f-years button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.y ? state.years.has(b.dataset.y) : !state.years.size));
    });
  }

  function buildFilters() {
    const past = data.items.filter((i) => !i.ai);
    // Year: a square for each year, so several years can be chosen together; each says its number of questions.
    const perYear = new Map();
    past.forEach((i) => perYear.set(String(i.year), (perYear.get(String(i.year)) || 0) + 1));
    const yp = $('#f-years');
    yp.textContent = '';
    const allYears = el('button', 'is-all', 'All years');
    allYears.type = 'button';
    allYears.dataset.y = '';
    yp.appendChild(allYears);
    [...perYear.keys()].sort((a, b) => b - a).forEach((y) => {
      const b = el('button', null, y);
      b.type = 'button';
      b.dataset.y = y;
      b.title = perYear.get(y).toLocaleString() + ' questions from ' + y;
      yp.appendChild(b);
    });
    paintYears();
    const us = $('#f-unit');
    const groups = new Map();
    past.forEach((i) => {
      const n = unitInfo(i.unit).n;
      if (!groups.has(n)) groups.set(n, new Set());
      groups.get(n).add(i.unit);
    });
    [...groups.keys()].sort((a, b) => a - b).forEach((n) => {
      const codes = [...groups.get(n)].sort();
      const u = unitInfo(codes[0]);
      const o = el('option', null, PAPERS ? 'Paper ' + n + ': ' + u.name : 'Unit ' + (u.label || n) + ' papers: ' + u.name);
      o.value = codes.join(',');
      us.appendChild(o);
    });
  }

  /* ---------- Choosing topics ----------
     Any number of Units, topics and spec points can be ticked, and the questions shown are the
     ones in any of them. The choice is kept as the spec points it covers (state.sel), so a Unit
     ticked as a whole and the same Unit's topics ticked one by one are the same choice. */
  // A row's readable name. A spec point's key ends in the start of its specification text, cut
  // short ("S25 - a be able to use the equation for viscous dra"): it is named as in the tree.
  const nameOf = (key) => {
    const s = subInfo(key);
    if (s) return s.text;
    if (key.split(' > ').length === 3) { const p = pointInfo(key); return rowCode(p.code) + ' ' + p.text; }
    return key.split(' > ').pop();
  };
  const countIn = (key) => (leaves.get(key) || []).reduce((n, k) => n + (state.sel.has(k) ? 1 : 0), 0);
  const wholeIn = (key) => { const l = leaves.get(key) || []; return l.length > 0 && countIn(key) === l.length; };
  const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

  function setChoice(keys) {
    state.sel = new Set();
    keys.forEach((k) => (leaves.get(k) || []).forEach((l) => state.sel.add(l)));
  }

  // The fewest rows that make up the choice: a whole Unit as the Unit, a whole topic as the topic,
  // a whole spec point as the spec point.
  function chosen() {
    if (!state.sel.size) return [];
    const out = [];
    treeData.forEach((u) => {
      if (wholeIn(u.name)) { out.push(u.name); return; }
      u.kids.forEach((t) => {
        const tk = pathKey([u.name, t.name]);
        if (wholeIn(tk)) { out.push(tk); return; }
        t.kids.forEach((s) => {
          const sk = pathKey([tk, s.name]);
          if (wholeIn(sk)) { out.push(sk); return; }
          s.kids.forEach((x) => { const xk = pathKey([sk, x.name]); if (state.sel.has(xk)) out.push(xk); });
        });
      });
    });
    return out;
  }

  // "Momentum", "Momentum and Projectiles", "Momentum and 3 more".
  function chosenLabel(keys) {
    const names = keys.map(nameOf);
    return names.length <= 2 ? names.join(' and ') : names[0] + ' and ' + (names.length - 1) + ' more';
  }

  // Every row's tick box shows how much of it is chosen: ticked for all, a dash for part.
  function paintTicks() {
    ticks.forEach((box, key) => {
      const all = (leaves.get(key) || []).length;
      const n = countIn(key);
      box.checked = n > 0 && n === all;
      box.indeterminate = n > 0 && !box.checked;
    });
  }

  /* ---------- Unit, Topic and Spec point menus ----------
     The same choice as the tree, over the questions, as three menus of tick boxes. Each lists
     what is in the ticks of the one before it and narrows them: tick Units, then tick topics to
     keep only those topics of their Unit (a Unit with none of its topics ticked stays whole),
     then spec points the same way within topics. menuKeys holds the rows ticked in the menus;
     it is worked out again whenever the choice changes some other way (tree, address, Back). */
  const MENUS = [
    { level: 0, id: '#m-unit', all: ['All units', 'All units'], none: '', plural: 'units' },
    { level: 1, id: '#m-topic', all: ['All topics in this unit', 'All topics in these units'], none: 'Choose a unit first', plural: 'topics' },
    { level: 2, id: '#m-point', all: ['All points in this topic', 'All points in these topics'], none: 'Choose a topic first', plural: 'spec points' }
  ];
  let menuKeys = new Set();

  function menuFromChoice() {
    const out = new Set();
    treeData.forEach((u) => {
      if (!countIn(u.name)) return;
      out.add(u.name);
      if (wholeIn(u.name)) return;
      u.kids.forEach((t) => {
        const tk = pathKey([u.name, t.name]);
        if (!countIn(tk)) return;
        out.add(tk);
        if (wholeIn(tk)) return;
        t.kids.forEach((s) => { const sk = pathKey([tk, s.name]); if (countIn(sk)) out.add(sk); });
      });
    });
    return out;
  }

  function choiceFromMenu() {
    const sel = new Set();
    treeData.forEach((u) => {
      if (!menuKeys.has(u.name)) return;
      const ts = u.kids.filter((t) => menuKeys.has(pathKey([u.name, t.name])));
      (ts.length ? ts : u.kids).forEach((t) => {
        const tk = pathKey([u.name, t.name]);
        const ps = t.kids.filter((s) => menuKeys.has(pathKey([tk, s.name])));
        (ps.length ? ps : t.kids).forEach((s) => (leaves.get(pathKey([tk, s.name])) || []).forEach((l) => sel.add(l)));
      });
    });
    return sel;
  }

  // What a menu lists: [{ head, rows: [{ key, name }] }], one group per ticked row of the menu before.
  function menuGroups(level) {
    if (level === 0) return [{ head: '', rows: treeData.map((u) => ({ key: u.name, name: u.name })) }];
    if (level === 1) {
      return treeData.filter((u) => menuKeys.has(u.name))
        .map((u) => ({ head: u.name, rows: u.kids.map((t) => ({ key: pathKey([u.name, t.name]), name: t.name })) }));
    }
    const out = [];
    treeData.forEach((u) => u.kids.forEach((t) => {
      const tk = pathKey([u.name, t.name]);
      if (menuKeys.has(tk)) out.push({ head: t.name, rows: t.kids.map((s) => ({ key: pathKey([tk, s.name]), name: s.name })) });
    }));
    return out;
  }

  const doneText = (key) => {
    const n = nodes.get(key);
    return (n && n.done ? n.done + '/' : '') + (n ? n.total : 0);
  };

  function paintMenu(m) {
    const groups = menuGroups(m.level);
    const rows = [].concat(...groups.map((g) => g.rows));
    const ticked = rows.filter((r) => menuKeys.has(r.key));
    const all = m.all[groups.length > 1 ? 1 : 0];
    m.box.classList.toggle('is-disabled', !rows.length);
    m.sum.setAttribute('aria-disabled', String(!rows.length));
    if (!rows.length) m.det.open = false;
    m.sum.textContent = !rows.length ? m.none : !ticked.length ? all : ticked.length === 1 ? ticked[0].name : ticked.length + ' ' + m.plural;
    // The list is only rebuilt when what it lists changes, so ticking keeps the place and focus in it.
    const sig = rows.map((r) => r.key).join('\n');
    if (sig !== m.sig) {
      m.sig = sig;
      m.panel.textContent = '';
      if (rows.length) {
        const clear = el('button', 'tb-menu-all');
        clear.type = 'button';
        clear.dataset.clear = '';
        m.panel.appendChild(clear);
      }
      groups.forEach((g) => {
        if (groups.length > 1) m.panel.appendChild(el('p', 'tb-menu-head', g.head));
        g.rows.forEach((r) => {
          const row = el('label', 'tb-menu-row');
          const box = el('input');
          box.type = 'checkbox';
          box.dataset.key = r.key;
          row.appendChild(box);
          row.appendChild(el('span', 'tb-menu-name', r.name));
          const count = el('span', 'tb-menu-count');
          count.dataset.key = r.key;
          row.appendChild(count);
          m.panel.appendChild(row);
        });
      });
    }
    const clear = $('[data-clear]', m.panel);
    if (clear) {
      clear.textContent = all;
      clear.setAttribute('aria-pressed', String(!ticked.length));
    }
    m.panel.querySelectorAll('input[data-key]').forEach((b) => { b.checked = menuKeys.has(b.dataset.key); });
    m.panel.querySelectorAll('.tb-menu-count').forEach((c) => { c.textContent = doneText(c.dataset.key); });
  }

  function paintMenus() {
    if (!MENUS[0].box) return;
    if (!sameSet(choiceFromMenu(), state.sel)) menuKeys = menuFromChoice();
    MENUS.forEach(paintMenu);
  }

  // A menu opened near the right edge of a narrow screen is moved left to fit.
  function placeMenu(m) {
    m.panel.style.left = '';
    const over = m.panel.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
    if (over > 0) m.panel.style.left = -over + 'px';
  }

  function matches(it) {
    if (state.only) return it.id === state.only;
    if (mock) return mockSet.has(it.id);
    // Due for review: every Unit and either kind of question, whatever the tree has chosen.
    if (state.show === 'due') {
      if (!isDue(it.id)) return false;
    } else {
      if (!inSource(it)) return false;
      if (state.sel.size && !itemLeaves(it).some((k) => state.sel.has(k))) return false;
    }
    if (state.years.size && !state.years.has(String(it.year))) return false;
    if (state.unit && state.unit.split(',').indexOf(it.unit) === -1) return false;
    if (state.marks) {
      const m = it.marks || 0;
      if (state.marks === '1' && m !== 1) return false;
      if (state.marks === '2-4' && (m < 2 || m > 4)) return false;
      if (state.marks === '5-8' && (m < 5 || m > 8)) return false;
      if (state.marks === '9+' && m < 9) return false;
      if (state.marks === '6' && !isSixer(it)) return false;
    }
    if (state.show === 'todo' && done.has(it.id)) return false;
    if (state.show === 'done' && !done.has(it.id)) return false;
    if (state.show === 'later' && !later.has(it.id)) return false;
    if (state.show === 'sel' && !selected.has(it.id)) return false;
    if (state.q) {
      const ui = unitInfo(it.unit);
      const hay = (it.id + ' ' + (it.name || '') + ' ' + (it.how || '') + ' ' + (it.ms || '') + ' ' + (it.topic || '') + ' ' + (it.also || []).join(' ') + ' ' + subNames(it) + ' ' + (it.question || '') + ' ' + (it.keywords || []).join(' ') + ' ' + ui.short + ' ' + ui.name + ' ' + sessionLabel(it)).toLowerCase();
      return state.q.split(/\s+/).every((w) => hay.includes(w));
    }
    return true;
  }

  function sorted(list) {
    const key = state.sort;
    const c = list.slice();
    if (mock) return c.sort((a, b) => mockOrder.get(a.id)[0] - mockOrder.get(b.id)[0]);
    // Past papers, then the AI questions predicted for the next exams, then the other AI questions.
    const rank = (it) => (!it.ai ? 0 : it.pred ? 1 : 2);
    const ai = (a, b) => rank(a) - rank(b);
    if (key === 'new') c.sort((a, b) => ai(a, b) || b.year - a.year || a.paper.localeCompare(b.paper) || a.q - b.q || String(a.part).localeCompare(String(b.part)));
    else if (key === 'old') c.sort((a, b) => ai(a, b) || a.year - b.year || a.paper.localeCompare(b.paper) || a.q - b.q || String(a.part).localeCompare(String(b.part)));
    else if (key === 'marks') c.sort((a, b) => (b.marks || 0) - (a.marks || 0));
    else c.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return c;
  }

  function card(it) {
    const art = el('article', 'qcard' + (done.has(it.id) ? ' is-done' : '') + (later.has(it.id) ? ' is-later' : '') + (selected.has(it.id) ? ' is-selected' : '') + (it.id === currentId ? ' is-current' : ''));
    art.id = 'q-' + it.id;
    art.tabIndex = -1;   // the keyboard shortcuts move focus from card to card
    if (focusMode && splitNow) art.classList.add('is-split');
    art.appendChild(el('span', 'ctl-frame'));
    const head = el('header', 'qcard-head');
    const hd = el('div', 'qcard-title');
    hd.appendChild(el('h3', 'qcard-name', it.name || it.id));
    const meta = el('p', 'qcard-meta');
    if (it.ai) meta.appendChild(el('span', 'chip chip-ai', paperLabel(it)));
    else {
      paperLabel(it).split(' · ').forEach((x) => meta.appendChild(el('span', 'chip chip-paper', x)));
      meta.appendChild(el('span', 'chip', partLabel(it)));
    }
    if (it.marks != null) meta.appendChild(el('span', 'chip', it.marks + (it.marks === 1 ? ' mark' : ' marks')));
    if (it.topic) meta.appendChild(el('span', 'chip chip-topic', it.topic));
    (it.also || []).forEach((c) => meta.appendChild(el('span', 'chip chip-also', 'also ' + c)));
    if (it.bundle) meta.appendChild(el('span', 'chip chip-hence', 'Hence pair: saved together'));
    hd.appendChild(meta);
    head.appendChild(hd);
    const flags = el('div', 'qcard-flags');
    if (done.has(it.id)) { const f = el('span', 'qcard-flag is-done'); f.innerHTML = ICON_CHECK; f.append('Done'); flags.appendChild(f); }
    if (later.has(it.id)) { const f = el('span', 'qcard-flag'); f.innerHTML = ICON_CLOCK; f.append('Review later'); flags.appendChild(f); }
    head.appendChild(flags);
    art.appendChild(head);

    // The question, what it depends on and the notes, in one body: with the mark scheme beside the
    // question (Settings), an open card lays them out side by side.
    const body = el('div', 'qcard-body');
    art.appendChild(body);

    // The picture sits in a frame (.qcard-pic) that is also the place js/ink.js lays its writing
    // layer over, and holds the Enlarge button.
    if (it.img) {
      const pic = el('div', 'qcard-pic');
      const im = document.createElement('img');
      im.className = 'qcard-img';
      im.loading = 'lazy';
      im.decoding = 'async';
      im.src = it.img;
      im.alt = it.ai ? 'The question: ' + (it.question || it.name || it.id)
        : 'Screenshot of ' + (it.name || it.id) + ' from ' + paperLabel(it) + ', ' + partLabel(it);
      pic.append(im, zoomButton('Enlarge the question'));
      addPhotos(pic, im, it.id);
      body.appendChild(pic);
    }

    if (it.ai && !it.img) {
      const q = aiParts(it);
      const box = el('div', 'qcard-text');
      box.appendChild(el('p', null, q.stem));
      if (q.options.length) {
        const ol = el('ol', 'qcard-opts');
        q.options.forEach((o, i) => {
          const li = el('li');
          li.appendChild(el('b', null, 'ABCD'[i]));
          li.appendChild(document.createTextNode(' ' + o));
          ol.appendChild(li);
        });
        box.appendChild(ol);
      }
      body.appendChild(box);
    }

    // A multiple choice question: four squares to tap an answer, and no ruled answer space.
    const letter = mcqAnswer(it);
    if (letter) body.appendChild(mcqBox(it, letter));
    // Otherwise the answer space (js/ink.js), unless Settings has turned it off.
    else addInk(body, it);

    // What to read for this question's spec point, and the spec point's own list: small links at
    // the end of the line under the question's name (in CRAZY mode, the old row of buttons under
    // the question).
    if (!mock || mockFinished) {
      const learn = learnRow(it);
      if (learn && LEAN) meta.append(...learn.children);
      else if (learn) body.appendChild(learn);
    }

    if (it.deps && it.deps.length) {
      const box = el('div', 'qcard-deps');
      box.appendChild(el('strong', null, 'Do these first'));
      const ul = el('ul');
      it.deps.forEach((d) => {
        const li = el('li');
        const b = el('button', 'link-btn', d.name || d.id);
        b.type = 'button';
        b.dataset.goto = d.id;
        li.appendChild(b);
        li.appendChild(el('span', 'dep-meta', ', ' + d.id + (d.why ? ': ' + d.why : '')));
        ul.appendChild(li);
      });
      box.appendChild(ul);
      body.appendChild(box);
    }

    const notes = el('details', 'qcard-notes');
    const sum = el('summary');
    sum.appendChild(el('span', 'qcard-sum-t', it.ai ? 'Mark scheme' : 'How it is asked and the mark scheme'));
    const mk = el('kbd', 'ctl-key is-hint', 'M');
    mk.setAttribute('aria-hidden', 'true');
    sum.appendChild(mk);
    sum.insertAdjacentHTML('beforeend', ICON_CHEV);
    // In whiteboard mode a closed mark scheme is a cover beside the question, until it is clicked.
    const cover = el('span', 'qcard-cover');
    cover.append(el('b', null, 'Mark scheme hidden'), el('span', null, 'Click to show it, or press M'));
    sum.appendChild(cover);
    notes.appendChild(sum);
    if (!it.ai) {
      const n1 = el('p');
      n1.appendChild(el('strong', null, 'How it is asked: '));
      n1.appendChild(document.createTextNode(it.how || 'Not recorded.'));
      notes.appendChild(n1);
    }
    // The mark scheme (and its picture) is made when the reader opens the panel.
    notes.addEventListener('toggle', () => {
      if (notes.open && !notes.dataset.ms) { notes.dataset.ms = '1'; notes.appendChild(markScheme(it)); }
      const msBtn = art.querySelector('.act-ms');
      if (msBtn) msBtn.setAttribute('aria-expanded', String(notes.open));
      // Opening a mark scheme yourself makes its question the current one and closes any other open
      // one (not in whiteboard mode or a finished mock). A card drawn again with its mark scheme
      // open (data-quiet) leaves the others alone.
      if (notes.open && !notes.dataset.quiet && art.isConnected && !focusMode && !mock) {
        // This one goes beside its question first, so the page keeps its side-by-side layout while
        // the other closes (closing first switched the layout off and on again, and the page jumped).
        placeNotes(art);
        closeOthers(it.id);
        if (it.id !== currentId) setCurrent(it.id, false, false);
        revealNotes(art);
      }
      delete notes.dataset.quiet;
      placeNotes(art);
    });
    // In a mock the mark schemes stay hidden until Finish, then they are all open.
    if (mock && !mockFinished) notes.hidden = true;
    if (mock && mockFinished) { notes.dataset.quiet = '1'; notes.open = true; }
    body.appendChild(notes);

    const actions = el('div', 'qcard-actions');
    // Square option boxes, as in the game's option rows, each with its key.
    const act = (kind, on, label, key) => {
      const b = el('button', 'act' + (kind === 'sel' ? ' act-sel' : '') + (on ? ' on' : ''));
      b.type = 'button';
      b.dataset.act = kind;
      b.dataset.id = it.id;
      b.setAttribute('aria-pressed', String(on));
      const box = el('span', 'act-box');
      box.innerHTML = ICON_CHECK;
      const k = el('kbd', 'ctl-key is-hint', key);
      k.setAttribute('aria-hidden', 'true');
      b.append(box, el('span', null, label), k);
      return b;
    };
    actions.append(act('done', done.has(it.id), 'Mark done', 'D'), act('later', later.has(it.id), 'Review later', 'R'),
      act('sel', selected.has(it.id), 'Select for download', 'S'));
    // The mark scheme opens from a button here, with the card's other actions. Its panel's own
    // heading only shows once it is open (and in whiteboard mode, where it is the cover).
    if (LEAN && !notes.hidden) {
      const b = el('button', 'act act-ms');
      b.type = 'button';
      b.setAttribute('aria-expanded', String(notes.open));
      b.setAttribute('aria-controls', art.id + '-ms');
      notes.id = art.id + '-ms';
      const k = el('kbd', 'ctl-key is-hint', 'M');
      k.setAttribute('aria-hidden', 'true');
      b.append(el('span', null, 'Mark scheme'), k);
      b.insertAdjacentHTML('beforeend', ICON_CHEV);
      b.addEventListener('click', () => { notes.open = !notes.open; });
      actions.appendChild(b);
    }
    // Mark with AI (js/aimark.js): a picture of the question, the answer and the mark scheme, and a
    // prompt, to paste into any AI chat. Not in a mock until Finish, since it shows the mark scheme.
    if (window.IALQB_AIMARK && (!mock || mockFinished)) {
      const b = el('button', 'act act-aim');
      b.type = 'button';
      b.dataset.aimark = it.id;
      b.title = 'A picture of the question, your answer and the mark scheme, and a prompt, to paste into an AI to mark it';
      b.innerHTML = ICON_MARK;
      b.appendChild(el('span', null, 'Mark with AI'));
      actions.appendChild(b);
    }
    art.appendChild(actions);
    return art;
  }
  const ICON_MARK = '<svg class="act-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4.5h8.5M4 8.5h6M4 12.5h4"/><path d="m11 14 2.2 2.2 4.3-5"/></svg>';

  // What js/aimark.js needs to put the question, the answer and the mark scheme in one picture.
  function openAiMark(id) {
    const it = byId.get(id);
    if (!it || !window.IALQB_AIMARK) return;
    const c = !it.ai && msIndex[it.id];
    let msText = null;
    if (!c && !it.msc) {
      const m = msModel(it);
      msText = m.lines.map((l) => l.t + (l.m ? ' ' + l.m : '')).concat(m.guide).join('\n');
    }
    let question = null;
    if (it.ai && !it.img) {
      const q = aiParts(it);
      question = q.stem + (q.options.length ? '\n' + q.options.map((o, i) => 'ABCD'[i] + ' ' + o).join('\n') : '');
    }
    window.IALQB_AIMARK.open({
      id: it.id,
      subject: SUBJECTS[subject].label,
      board: SUBJECTS[subject].board || 'Pearson',
      title: (it.ai ? paperLabel(it) + (msLabel(it) ? ', Q' + msLabel(it) : '') : paperLabel(it) + ', ' + partLabel(it)).split(' · ').join(', '),
      name: it.name || '',
      marks: it.marks,
      img: it.img || null,
      question: question,
      mcq: mcqAnswer(it) ? (mcqPicked.get(it.id) || '') : null,
      msPicture: c ? () => msPicture(it, c) : it.msc ? () => msCropPicture(it.msc) : null,
      msText: msText,
      maths: subject === 'maths'
    });
  }
  // A predicted question's mark scheme, cut from its sheet ([sheet, top, height, width] in the
  // sheet's own pixels at that width).
  async function msCropPicture(msc) {
    const sheet = await loadImage(msc[0]);
    const s = sheet.naturalWidth / msc[3];
    const cv = document.createElement('canvas');
    cv.width = sheet.naturalWidth;
    cv.height = Math.round(msc[2] * s);
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(sheet, 0, Math.round(msc[1] * s), cv.width, cv.height, 0, 0, cv.width, cv.height);
    return cv;
  }
  const ICON_CHECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 10.5 3.5 3.5 7.5-8"/></svg>';
  const ICON_CLOCK = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.5 1.5"/></svg>';
  const ICON_CHEV = '<svg class="qcard-chev" viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg>';
  const ICON_ZOOM = '<svg class="ctl-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 8V3.5H8M12 3.5h4.5V8M16.5 12v4.5H12M8 16.5H3.5V12"/></svg>';
  const ICON_BOOK = '<svg class="ctl-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 4.5h4.2c1.3 0 2.3 1 2.3 2.3v9.2c0-1-.8-1.8-1.8-1.8H3.5zM16.5 4.5h-4.2c-1.3 0-2.3 1-2.3 2.3v9.2c0-1 .8-1.8 1.8-1.8h4.7z"/></svg>';
  const ICON_LIST = '<svg class="ctl-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5.5h9M7.5 10h9M7.5 14.5h9M3.5 5.5h1M3.5 10h1M3.5 14.5h1"/></svg>';
  const ICON_PLUS = '<svg class="ctl-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"/></svg>';

  // The Enlarge button on a picture: always shown on a picture you can write on (a tap there writes)
  // and in whiteboard mode; elsewhere a tap on the picture itself enlarges it, and the button shows on
  // hover or keyboard focus.
  function zoomButton(label) {
    const b = el('button', 'qcard-zoom');
    b.type = 'button';
    b.innerHTML = ICON_ZOOM;
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
  }

  /* ---------- Learn about ----------
     Every card links to the notes on its spec point (data/specnames-<subject>.json says where)
     and to the spec point's own list of questions, unless that list is the one on screen. */
  // A spec point's address: ?code= where that finds this very spec point, else its full key (?t=).
  let codeKey = new Map();
  function specHref(key) {
    const sub = subInfo(key);
    if (sub) return 'questions?s=' + subject + '&code=' + encodeURIComponent(sub.code);
    const code = pointInfo(key).code;
    return 'questions?s=' + subject + (codeKey.get(code) === key ? '&code=' + encodeURIComponent(code) : '&t=' + encodeURIComponent(key));
  }
  function learnRow(it) {
    if (!it.path) return null;
    const key = pathKey(it.path);
    const info = pointInfo(key);
    const code = rowCode(info.code);
    const here = !state.only && state.show !== 'due' && !state.q && (() => { const k = chosen(); return k.length === 1 && k[0] === key; })();
    if (!info.notes && here) return null;
    const row = el('div', 'qcard-learn');
    if (info.notes) {
      const a = el('a', 'qcard-learn-a qcard-learn-notes');
      a.href = info.notes.replace(/\.html(?=#|$)/, '');
      a.innerHTML = ICON_BOOK;
      const t = el('span', 'qcard-learn-t');
      if (LEAN) t.textContent = 'Notes';
      else {
        t.append('Learn about ', el('b', null, code), ': ');
        t.appendChild(el('span', 'qcard-learn-name', info.text));
      }
      a.appendChild(t);
      a.title = 'Notes on ' + code + ': ' + info.text;
      row.appendChild(a);
    }
    if (!here) {
      const n = nodes.get(key);
      const a = el('a', 'qcard-learn-a qcard-learn-list');
      a.href = specHref(key);
      a.dataset.spec = key;
      a.innerHTML = ICON_LIST;
      a.appendChild(el('span', 'qcard-learn-t', LEAN ? (n ? n.total.toLocaleString() + ' like this' : 'More like this') : 'All ' + code + ' questions' + (n ? ' (' + n.total.toLocaleString() + ')' : '')));
      a.title = 'All ' + code + ' questions' + (n ? ' (' + n.total.toLocaleString() + ')' : '') + ': ' + info.text;
      row.appendChild(a);
    }
    // Maths: the sub concepts the question is filed under, each a list of its own questions.
    const shown = !state.only && state.show !== 'due' && !state.q ? chosen() : [];
    if (splitPoints.has(key)) subKeys(it).forEach((k) => {
      const s = subInfo(k);
      if (s.letter === OTHER || (shown.length === 1 && shown[0] === k)) return;
      const n = nodes.get(k);
      const a = el('a', 'qcard-learn-a qcard-learn-list qcard-learn-sub');
      a.href = specHref(k);
      a.dataset.spec = k;
      a.innerHTML = ICON_LIST;
      a.appendChild(el('span', 'qcard-learn-t', s.text + (n ? ' (' + n.total.toLocaleString() + ')' : '')));
      a.title = 'All ' + code + ' questions on ' + s.text.charAt(0).toLowerCase() + s.text.slice(1);
      row.appendChild(a);
    });
    if (!row.firstChild) return null;
    return row;
  }

  /* ---------- Multiple choice ----------
     A one-mark question whose answer letter is known for sure gets four squares, A to D. A tap says
     in words whether it is right, and marks the question done. The letter comes from the start of
     the item's mark scheme summary ("D (displacement); ..."), only when its "how" says multiple
     choice and nothing says the key was missing; the AI questions have their own answer. */
  const MCQ_LEAD = /^\s*(?:(?:[Tt]he\s+)?(?:[Cc]orrect\s+)?[Aa]nswer(?:\s+is)?\s*:?\s*)?\(?([A-D])\)?(?=\s*[:;.,)–—]|\s+-\s|\s+\(|\s+is\b|\s*$)/;
  const MCQ_TWO = /^\s*(?:(?:[Tt]he\s+)?(?:[Cc]orrect\s+)?[Aa]nswer(?:\s+is)?\s*:?\s*)?\(?[A-D]\)?\s*(?:or|and|\/|,)\s*\(?[A-D]\b/;
  const MCQ_UNSURE = /not in (the )?input|no key|mark scheme (is )?missing|wording supports|letter (is )?unknown/i;
  function mcqAnswer(it) {
    if ('_mcq' in it) return it._mcq;
    let letter = null;
    if (it.marks === 1) {
      if (it.ai) {
        if (!it.pred && aiParts(it).options.length) letter = (/^\s*([A-D])\b/.exec(it.answer || '') || [])[1] || null;
      } else if (subject !== 'maths' && MCQ_HOW.test(it.how || '')) {
        const ms = it.ms || '';
        if (!MCQ_TWO.test(ms) && !MCQ_UNSURE.test(ms)) letter = (MCQ_LEAD.exec(ms) || [])[1] || null;
      }
    }
    it._mcq = letter;
    return letter;
  }
  const mcqPicked = new Map();   // this visit's answers: id -> letter
  function mcqBox(it, letter) {
    const box = el('div', 'qcard-mcq');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Your answer to ' + (it.name || it.id));
    box.appendChild(el('span', 'qcard-mcq-l', 'Your answer'));
    const row = el('div', 'qcard-mcq-opts');
    const picked = mcqPicked.get(it.id);
    // In a mock the answer is kept but not marked until Finish.
    const show = picked && (!mock || mockFinished);
    'ABCD'.split('').forEach((L) => {
      const b = el('button', 'qcard-mcq-opt', L);
      b.type = 'button';
      b.dataset.mcq = L;
      b.dataset.id = it.id;
      b.setAttribute('aria-pressed', String(picked === L));
      b.setAttribute('aria-label', 'Answer ' + L);
      if (show && L === letter) b.classList.add('is-right');
      else if (show && L === picked) b.classList.add('is-wrong');
      row.appendChild(b);
    });
    const say = el('p', 'qcard-mcq-say');
    if (show) {
      say.classList.add(picked === letter ? 'is-right' : 'is-wrong');
      say.textContent = picked === letter ? 'Correct: ' + letter : 'Not quite: the answer is ' + letter;
    } else if (picked) {
      say.textContent = 'Answer ' + picked + ' kept. You see if it is right when you finish.';
    }
    box.append(row, say);
    // A wrong answer says why that option is wrong, under the squares.
    if (show && picked !== letter) {
      const why = el('p', 'qcard-mcq-why');
      box.appendChild(why);
      const fill = (list) => {
        const one = list && list.length === 1 ? list[0] : (list || []).find((w) => !w.part);
        const r = one && one.answer === letter && one.why && one.why[picked];
        if (!r) { why.remove(); return; }
        why.append(el('strong', null, 'Why not ' + picked + ': '), r);
      };
      const now = wrongNow(it);
      if (now !== undefined) fill(now);
      else wrongLater(it).then(fill);
    }
    return box;
  }

  /* ---------- Why the other options are wrong ----------
     For every multiple-choice question, a reason for each wrong option, written for the site. An AI
     question carries its own (it.wrong); a past-paper question's are in data/mcq-why-<subject>.json,
     loaded when first needed. Each entry: {part: "(ii)" or "", answer: "B", why: {A: "...", ...}}. */
  let whyMap = null;
  let whyLoad = null;
  function loadWhy() {
    if (!whyLoad) {
      whyLoad = fetch('data/mcq-why-' + subject + '.json', { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : { items: {} }))
        .then((d) => { whyMap = (d && d.items) || {}; return whyMap; }, () => { whyMap = {}; return whyMap; });
    }
    return whyLoad;
  }
  // The item's entries now, or undefined while the past-paper file is still loading.
  function wrongNow(it) {
    if (it.ai) return it.wrong || null;
    return whyMap ? whyMap[it.id] || null : undefined;
  }
  function wrongLater(it) {
    return it.ai ? Promise.resolve(it.wrong || null) : loadWhy().then((m) => m[it.id] || null);
  }
  // The list of reasons, one block per multiple-choice question in the item.
  function wrongBlock(list) {
    const box = el('div', 'ms-others');
    list.forEach((w) => {
      const keys = Object.keys(w.why || {}).sort();
      if (!keys.length) return;
      box.appendChild(el('p', 'ms-others-h', 'Why the other options are wrong' + (w.part && list.length > 1 ? ' in ' + w.part : '')
        + (w.part && list.length === 1 ? ' (' + w.part + ')' : '')));
      const ul = el('ul');
      keys.forEach((L) => {
        const li = el('li');
        li.append(el('b', null, L), ' ' + w.why[L]);
        ul.appendChild(li);
      });
      box.appendChild(ul);
    });
    return box.firstChild ? box : null;
  }
  // The same reasons in a mark scheme PDF, under the mark scheme.
  function wrongPdf(page, list) {
    const h = { pt: 10, bold: true, after: 2 };
    const body = { pt: 9.5, after: 2 };
    list.forEach((w) => {
      const keys = Object.keys(w.why || {}).sort();
      if (!keys.length) return;
      const head = 'Why the other options are wrong' + (w.part && list.length > 1 ? ' in ' + w.part : '')
        + (w.part && list.length === 1 ? ' (' + w.part + ')' : '');
      const line = (L) => L + ': ' + w.why[L];
      page.space(6);
      page.need(page.measure(head, h) + page.measure(line(keys[0]), body));
      page.text(head, h);
      keys.forEach((L) => page.text(line(L), body));
    });
  }
  function answerMcq(id, L) {
    const it = byId.get(id);
    const letter = it && mcqAnswer(it);
    if (!letter) return;
    mcqPicked.set(id, L);
    if (mock) keepMockAnswer(id, L);
    const art = document.getElementById('q-' + id);
    if (mock && !mockFinished) {
      if (art) redraw(art, it);
      return;
    }
    if (mock) paintMockNote();
    const right = L === letter;
    if (!done.has(id)) toggle('done', id, true);
    else if (art) redraw(art, it);
    const k = pathKey(itemPath(it));
    const n = nodes.get(k);
    CTL.toast(right ? 'Correct' : 'Not quite', right ? 'Correct: ' + letter : 'The answer is ' + letter,
      right ? (n ? pointInfo(k).code + ': ' + n.done.toLocaleString() + ' of ' + n.total.toLocaleString() + ' done' : 'Marked done.')
        : 'Marked done. Open the mark scheme to see why.', right ? 'check' : 'info');
  }

  /* ---------- The answer space ----------
     Under a question, the ruled space from js/ink.js (IALQB_INK.pad). A picture that already has
     Pearson's answer lines gets a writing layer over the picture instead (IALQB_INK.paper(host, id),
     host being the picture's frame), and a "More room" button that adds the ruled space; the space
     shows at once if it already has writing on it. Without IALQB_INK.paper, every question has the
     ruled space as before. */
  const roomy = new Set();   // questions given more room on this visit
  const padFor = (it) => { const p = window.IALQB_INK.pad(it.id, it.marks, it.name || it.id); p.classList.add('qcard-pad'); return p; };
  function addInk(body, it) {
    const INK = window.IALQB_INK;
    if (!INK || !inkOn() || mcqAnswer(it)) return;
    const before = body.querySelector(':scope > .qcard-learn, :scope > .qcard-deps, :scope > .qcard-notes');
    const pic = body.querySelector(':scope > .qcard-pic');
    if (pic && paperIds.has(it.id) && typeof INK.paper === 'function') {
      let ok = true;
      try { pic.__paper = INK.paper(pic, it.id); } catch (e) { ok = false; }
      if (ok) {
        pic.classList.add('has-paper');
        if (roomy.has(it.id)) { body.insertBefore(padFor(it), before); return; }
        const b = el('button', 'ctl-btn qcard-room');
        b.type = 'button';
        b.dataset.room = it.id;
        b.innerHTML = ICON_PLUS;
        b.append('More room to write');
        b.title = 'Add a ruled space under the question';
        body.insertBefore(b, before);
        if (typeof INK.load === 'function') {
          try {
            Promise.resolve(INK.load(it.id)).then((v) => {
              if (v && ((v.s && v.s.length) || v.extra) && b.isConnected) { roomy.add(it.id); b.replaceWith(padFor(it)); }
            }, () => {});
          } catch (e) { /* no saved writing to look for */ }
        }
        return;
      }
    }
    body.insertBefore(padFor(it), before);
  }
  function removeInk(body) {
    body.querySelectorAll(':scope > .qcard-pad, :scope > .ink, :scope > .qcard-room').forEach((n) => n.remove());
    const pic = body.querySelector(':scope > .qcard-pic.has-paper');
    if (pic) {
      pic.classList.remove('has-paper');
      // The writing layer and its bar go (js/ink.js keeps what was written for next time).
      const h = pic.__paper;
      delete pic.__paper;
      if (h && typeof h.destroy === 'function') h.destroy();
      else Array.from(pic.children).forEach((c) => { if (!c.matches('img.qcard-img, .qcard-zoom')) c.remove(); });
    }
  }
  function moreRoom(id) {
    const it = byId.get(id);
    const b = document.querySelector('#q-' + CSS.escape(id) + ' [data-room]');
    if (!it || !b || !window.IALQB_INK) return;
    roomy.add(id);
    const pad = padFor(it);
    b.replaceWith(pad);
    pad.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  }

  // An AI question's text. A one-mark question ending "A: ...; B: ...; C: ...; D: ..." is split into
  // its stem and four options so the options can go on lines of their own.
  function aiParts(it) {
    const m = it.marks === 1 && /^(.*\S)\s+A[:.)]?\s+(.+?)[;,]?\s+B[:.)]?\s+(.+?)[;,]?\s+C[:.)]?\s+(.+?)[;,]?\s+D[:.)]?\s+(.+?)\.?$/.exec(it.question || '');
    return m ? { stem: m[1], options: [m[2], m[3], m[4], m[5]] } : { stem: it.question || '', options: [] };
  }

  /* ---------- Mark schemes ----------
     A past-paper question shows its real Pearson mark scheme: the rows for its part, cut out of the
     mark scheme PDF (data/ms-<subject>.json says where, img/ms/<subject>/<paper>-Q<n>.webp is the
     question's mark scheme as one tall picture). The AI practice questions, and past-paper questions
     whose mark scheme could not be found, show a mark scheme written for the site in the same table
     layout, marked as such. */
  const MS_COLS = {
    physics: ['Question number', 'Answer', null, 'Mark'],
    chemistry: ['Question number', 'Answer', 'Additional guidance', 'Mark'],
    biology: ['Question number', 'Answer', 'Additional guidance', 'Mark'],
    maths: ['Question', 'Scheme', null, 'Marks'],
    it: ['Question', 'Answer', null, 'Marks'],
    'it-edexcel': ['Question number', 'Answer', 'Additional guidance', 'Mark'],
    cs: ['Question', 'Answer', null, 'Marks']
  };
  let msIndex = {};   // item id -> [top, height, width, header top, header height, whole question, picture number]

  /* The extra bank: questions added since this site's own files came close to Cloudflare Pages' limit
     of 20,000 files. They are in a second Pages project, ialprep-bank, uploaded straight from a folder
     (tools/deploy-extra-bank.py), not from the repository. It is laid out like this site:
     data/<subject>.json (items in the same form), data/ms-<subject>.json and the pictures under
     img/. Its items join the bank's own (init), marked xb, with their pictures at its address; an
     item whose id the bank already has is left out. If it cannot be read, the bank shows its own
     questions only. On 127.0.0.1 / localhost, ?xbank=<address> reads another copy instead (a preview
     deployment, to look at questions before they go on the live one). */
  const EXTRA = (() => {
    let base = 'https://ialprep-bank.pages.dev/';
    const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    // A local preview (tools/serve.py) reads the extra bank's folder on this computer, at /_xbank/.
    if (local) base = location.origin + '/_xbank/';
    const m = local && /[?&]xbank=([^&#]+)/.exec(location.search);
    if (m) {
      try {
        const u = new URL(decodeURIComponent(m[1]));
        if (u.protocol === 'https:' || u.protocol === 'http:') base = u.origin + '/';
      } catch (err) { /* not an address: keep the live one */ }
    }
    return base;
  })();

  function msLabel(it) {
    if (it.ai) { const m = /-Q(\d+)([a-z]?)$/.exec(it.id); return m ? m[1] + (m[2] ? '(' + m[2] + ')' : '') : ''; }
    return it.q + (it.part ? '(' + it.part.split('+').join(')(') + ')' : '');
  }

  // A paper's mark scheme pictures are packed into a few files, <paper>-<k>.webp; msIndex says which
  // one (and where in it) an item's rows are.
  function msSheet(it) {
    const c = msIndex[it.id];
    return (it.xb ? EXTRA : '') + 'img/ms/' + subject + '/' + it.paper + (c && c[6] ? '-' + c[6] : '-Q' + it.q) + '.webp';
  }

  // What the mark scheme table says for a question the site wrote the mark scheme for.
  // lines: {t: text, b: bold, u: underlined heading, i: italic, m: "(1)" mark at the right}.
  function msModel(it) {
    const lines = [];
    const guide = [];
    if (it.ai) {
      const q = aiParts(it);
      const letter = q.options.length ? (/^\s*([A-D])\b/.exec(it.answer || '') || [])[1] : null;
      // A step that ends "(1)" already says its mark: move it to the mark side.
      const split = (str) => {
        const m = /\s*\((\d)\)\.?\s*$/.exec(str);
        return m ? { t: str.slice(0, m.index) + (/\.\s*$/.test(m[0]) ? '.' : ''), m: '(' + m[1] + ')' } : { t: str };
      };
      const steps = (it.steps || []).map(split);
      if (letter) {
        lines.push({ t: 'The only correct answer is ' + letter, b: true, m: '(1)' });
        steps.forEach((x) => lines.push({ t: x.t }));
        // Why each other option is wrong, one line each (also in the mark scheme PDF).
        const w = (it.wrong || []).find((x) => x.answer === letter && !x.part);
        const keys = w ? Object.keys(w.why || {}).sort() : [];
        if (keys.length) {
          lines.push({ t: 'Why the other options are wrong', u: true });
          keys.forEach((L) => lines.push({ t: L + ': ' + w.why[L] }));
        }
      } else if (it.scheme) {
        if (it.answer) lines.push({ t: it.answer, b: true });
        steps.forEach((x) => lines.push({ t: x.t, m: x.m || '(1)' }));
      } else if (subject === 'maths') {
        // Method and accuracy marks on the last lines of the working, as the Edexcel Maths schemes do.
        const first = Math.max(0, steps.length - (it.marks || 0));
        steps.forEach((x, k) => {
          let code = '';
          if (steps.length >= (it.marks || 0) && k >= first) code = it.marks === 1 ? 'B1' : (k === steps.length - 1 ? 'A1' : 'M1');
          lines.push({ t: x.t, m: code || x.m });
        });
      } else {
        if (it.answer) lines.push({ t: it.answer, b: true });
        if (steps.length) {
          lines.push({ t: 'Example of working', u: true });
          steps.forEach((x) => lines.push({ t: x.t, m: x.m }));
        }
      }
      (it.accept || []).forEach((a) => guide.push('Allow ' + a));
    } else {
      // One marking point to a line: cut at a semicolon or at the end of a sentence.
      String(it.ms || 'Not recorded.').replace(/([.!?])\s+(?=[A-Z(])/g, '$1\n').split(/\s*;\s+|\n/).filter(Boolean)
        .forEach((s) => lines.push({ t: s }));
    }
    return { label: msLabel(it), lines: lines, guide: guide, marks: it.marks };
  }

  function emulatedMs(it) {
    const cols = MS_COLS[subject];
    const model = msModel(it);
    const wrap = el('div', 'ms-emulated');
    const table = el('table', 'ms-table');
    const hr = el('tr');
    cols.forEach((c, k) => { if (c) hr.appendChild(el('th', ['ms-q', 'ms-a', 'ms-g', 'ms-mk'][k], c)); });
    table.appendChild(el('thead')).appendChild(hr);
    const tr = el('tr');
    tr.appendChild(el('td', 'ms-q', model.label));
    const ans = el('td', 'ms-a');
    model.lines.forEach((l) => {
      const row = el('div', 'ms-line' + (l.b ? ' is-bold' : '') + (l.u ? ' is-head' : ''));
      row.appendChild(el('span', 'ms-t', l.t));
      if (l.m) row.appendChild(el('span', 'ms-m', l.m));
      ans.appendChild(row);
    });
    // No "Additional guidance" column (Physics, Maths): the allowed alternatives go under the answer.
    if (!cols[2]) model.guide.forEach((g) => ans.appendChild(el('div', 'ms-line is-note', g)));
    tr.appendChild(ans);
    if (cols[2]) {
      const g = el('td', 'ms-g');
      model.guide.forEach((x) => g.appendChild(el('div', 'ms-line', x)));
      tr.appendChild(g);
    }
    tr.appendChild(el('td', 'ms-mk', String(model.marks != null ? model.marks : '')));
    table.appendChild(el('tbody')).appendChild(tr);
    wrap.appendChild(table);
    return wrap;
  }

  function markScheme(it) {
    const box = el('div', 'qcard-ms');
    const c = !it.ai && msIndex[it.id];
    const note = (text) => box.appendChild(el('p', 'ms-cap', text));
    const written = (why) => {
      box.textContent = '';
      box.appendChild(emulatedMs(it));
      note(why);
      addOthers(null);
    };
    // A predicted question: its mark scheme is a picture, cut from a sheet of them (it.msc: sheet, top,
    // height, width), with why the question was predicted under it.
    if (it.msc) {
      const fig = el('div', 'ms-real');
      const d = el('div', 'ms-crop');
      d.style.paddingBottom = (it.msc[2] / it.msc[3] * 100) + '%';
      const im = document.createElement('img');
      im.decoding = 'async';
      im.src = it.msc[0];
      im.alt = 'Mark scheme for ' + (it.name || it.id);
      im.style.top = (-it.msc[1] / it.msc[2] * 100) + '%';
      im.addEventListener('error', () => { fig.replaceWith(el('p', 'ms-cap', 'The mark scheme picture could not be loaded. Try reloading the page.')); }, { once: true });
      d.appendChild(im);
      fig.append(d, zoomButton('Enlarge the mark scheme'));
      box.appendChild(fig);
      note('Mark scheme written for IAL Prep in the ' + MS_LAYOUT + ' layout. It is not a ' + MS_OWNER + ' mark scheme.');
      // Reasons for the wrong options that the picture leaves out.
      const others = it.wrong && wrongBlock(it.wrong);
      if (others) box.appendChild(others);
      if (it.why) {
        const p = el('p', 'ms-why');
        p.appendChild(el('strong', null, 'Why it is predicted: '));
        p.appendChild(document.createTextNode(it.why));
        box.appendChild(p);
      }
      return box;
    }
    // A past-paper question's reasons for the wrong options go after its brief (or, with no Pearson
    // rows, after the written mark scheme), once data/mcq-why-<subject>.json is in.
    const addOthers = (before) => {
      if (it.ai) return;
      const put = (list) => {
        const b = list && wrongBlock(list);
        if (!b) return;
        if (before && before.parentNode === box) box.insertBefore(b, before);
        else box.insertBefore(b, box.querySelector(':scope > .ms-cap'));
      };
      const now = wrongNow(it);
      if (now !== undefined) put(now);
      else wrongLater(it).then(put);
    };
    if (!c) {
      written(it.ai
        ? 'Mark scheme written for IAL Prep in the ' + MS_LAYOUT + ' layout. It is not a ' + MS_OWNER + ' mark scheme.'
        : 'The ' + MS_OWNER + ' mark scheme for this paper could not be found, so this one was written for IAL Prep in the ' + MS_LAYOUT + ' layout from the question. It is not a ' + MS_OWNER + ' mark scheme.');
      return box;
    }
    const url = msSheet(it);
    const alt = 'Mark scheme for ' + (it.name || it.id) + ' from ' + paperLabel(it) + ', ' + partLabel(it);
    const slices = [];
    if (c[4]) slices.push([c[3], c[4]]);      // the "Question Number | Answer | Mark" header row
    slices.push([c[0], c[1]]);
    // The answer in a line or two, in the site's own words, over Pearson's rows (which can be small
    // beside the question).
    if (it.ms) {
      const p = el('p', 'ms-brief');
      p.appendChild(el('strong', null, 'In brief: '));
      p.appendChild(document.createTextNode(it.ms));
      box.appendChild(p);
    }
    const fig = el('div', 'ms-real');
    slices.forEach((s, k) => {
      const d = el('div', 'ms-crop');
      d.style.paddingBottom = (s[1] / c[2] * 100) + '%';
      const im = document.createElement('img');
      im.decoding = 'async';
      im.src = url;
      im.alt = k === slices.length - 1 ? alt : '';
      im.style.top = (-s[0] / s[1] * 100) + '%';
      if (k === slices.length - 1) {
        im.addEventListener('error', () => written('The ' + MS_OWNER + ' mark scheme picture could not be loaded, so this one was written for IAL Prep in the ' + MS_LAYOUT + ' layout from the question. It is not a ' + MS_OWNER + ' mark scheme.'), { once: true });
      }
      d.appendChild(im);
      fig.appendChild(d);
    });
    fig.appendChild(zoomButton('Enlarge the mark scheme'));
    box.appendChild(fig);
    addOthers(fig);
    note('' + MS_OWNER + ' mark scheme, ' + sessionLabel(it) + (c[5] && it.part ? ' (the whole question is shown)' : '') + '.' + (it.ms ? ' The summary over it is written for IAL Prep.' : ''));
    return box;
  }

  let current = [];
  let splitNow = false;   // whether a card can have its mark scheme beside it, for this drawing
  function render(reset) {
    if (reset) state.shown = mock ? 1e6 : PAGE;
    current = sorted(data.items.filter(matches));
    splitNow = canSplit();
    const list = $('#qlist');
    list.textContent = '';
    const frag = document.createDocumentFragment();
    let lastQ = null;
    current.slice(0, state.shown).forEach((it) => {
      // A mock's questions are numbered as in its paper, with the marks of the whole question.
      if (mock) {
        const n = mockOrder.get(it.id)[1];
        if (n !== lastQ) {
          lastQ = n;
          const marks = current.reduce((t, x) => t + (mockOrder.get(x.id)[1] === n ? (x.marks || 0) : 0), 0);
          const h = el('p', 'tb-mock-qh');
          h.append(el('b', null, 'Question ' + n), el('span', null, marks + (marks === 1 ? ' mark' : ' marks')));
          frag.appendChild(h);
        }
      }
      frag.appendChild(card(it));
    });
    list.appendChild(frag);
    updateCount();
    const more = $('#more');
    more.hidden = current.length <= state.shown;
    more.textContent = 'Show ' + Math.min(PAGE, current.length - state.shown) + ' more';
    const back = $('#back');
    back.hidden = !state.only && state.show !== 'due';
    back.textContent = state.only ? 'Back to the list' : 'Back to all questions';
    $('#empty').hidden = current.length > 0;
    $('#empty').textContent = state.show === 'due' ? 'Nothing is due for review today. Questions you mark Review later come back here.'
      : 'Nothing matches those filters. Clear the search, or set Show to All questions.';
    updateBar();
    drawPoint();
    updateReading();
    if (reset && !CTL.reduce.matches) { list.classList.remove('is-swap'); void list.offsetWidth; list.classList.add('is-swap'); }
  }

  function updateCount() {
    const n = current.length;
    const doneHere = current.reduce((t, it) => t + (done.has(it.id) ? 1 : 0), 0);
    const c = $('#count');
    c.textContent = '';
    const part = (strong, rest) => { const sp = el('span'); sp.append(el('b', null, strong), rest); c.appendChild(sp); };
    part(n.toLocaleString(), n === 1 ? ' question' : ' questions');
    if (n) part(doneHere.toLocaleString(), ' done');
    if (n > state.shown) c.appendChild(el('span', null, 'showing ' + state.shown.toLocaleString()));
    const box = $('#topic-pdfs');
    box.textContent = '';
    // One topic chosen, or a Unit that has only one topic (General skills, the practical units).
    const keys = mock || state.show === 'due' ? [] : chosen();
    let key = keys.length === 1 ? keys[0] : null;
    if (key && readyMade && !readyMade.topics[key]) {
      const inside = Object.keys(readyMade.topics).filter((k) => k.indexOf(key + ' > ') === 0);
      key = inside.length === 1 ? inside[0] : null;
    }
    let ready = readyMade && key && readyMade.topics[key];
    let scope = 'topic';
    // A whole Unit (with several topics) has its own PDF, with a divider between the topics.
    const unitKey = keys.length === 1 ? keys[0] : null;
    if (!ready && readyMade && readyMade.units && unitKey && readyMade.units[unitKey]) { ready = readyMade.units[unitKey]; scope = 'unit'; }
    // With the 6-markers filter on, the PDF of the chosen Unit's 6-markers instead; with no one
    // Unit chosen, a pointer to the list of them on the prebuilt papers page.
    let sixUnit = null;
    if (state.marks === '6' && readyMade && readyMade.six && !mock && state.show !== 'due') {
      const units = Array.from(new Set(keys.map((k) => k.split(' > ')[0])));
      sixUnit = units.length === 1 && readyMade.six[units[0]] ? units[0] : '';
      ready = sixUnit ? readyMade.six[sixUnit] : null;
      scope = 'six';
    }
    box.hidden = !ready && sixUnit !== '';
    if (sixUnit === '') {
      const text = el('p', 'tb-topic-pdfs-text');
      text.appendChild(el('strong', null, '6-marker papers: '));
      text.append('each Unit’s 6-mark question parts in one PDF, with its mark scheme. Pick a Unit, or ');
      const all = el('button', 'link-btn', 'see them all on the prebuilt papers page');
      all.type = 'button';
      all.addEventListener('click', () => setView('papers', 'push'));
      text.append(all, '.');
      box.appendChild(text);
    } else if (ready && scope === 'six') {
      const text = el('p', 'tb-topic-pdfs-text');
      text.appendChild(el('strong', null, '6-marker paper: ' + sixUnit));
      text.append(ready.n.toLocaleString() + ' six-mark question parts in one PDF, ready to open. ');
      const all = el('button', 'link-btn', 'See all 6-marker papers');
      all.type = 'button';
      all.addEventListener('click', () => setView('papers', 'push'));
      text.appendChild(all);
      box.append(text, pdfButtons(ready, 'worth 6 marks in ' + sixUnit));
    } else if (ready) {
      const name = nameOf(keys[0]);
      const text = el('p', 'tb-topic-pdfs-text');
      text.appendChild(el('strong', null, (scope === 'unit' ? 'Prebuilt paper for the whole unit: ' : 'Prebuilt topical paper: ') + topicName(name)));
      text.append(ready.n.toLocaleString() + ' questions in one PDF, ready to open. ');
      const all = el('button', 'link-btn', 'See all prebuilt topical papers');
      all.type = 'button';
      all.addEventListener('click', () => setView('papers', 'push'));
      text.appendChild(all);
      box.append(text, pdfButtons(ready, (scope === 'unit' ? 'in ' : 'on ') + name));
    }
    $('#topics-done').textContent = 'Show ' + (n === 1 ? 'the question' : 'the ' + n.toLocaleString() + ' questions');
  }

  // Ticks and lights the chosen rows (All topics when nothing is), and lights the Unit tab that
  // holds the choice. reveal also opens the Units and topics around them, for a choice reached from
  // the address, "Continue" or a prebuilt paper rather than from the tree.
  function showChoice(reveal) {
    const keys = chosen();
    const units = new Set(keys.map((k) => k.split(' > ')[0]));
    const want = !keys.length ? -1 : units.size === 1 ? treeData.findIndex((u) => units.has(u.name)) : gridUnit;
    if (want !== gridUnit) { gridUnit = want; paintUnitTabs(!reveal); }
    paintTicks();
    paintMenus();
    const on = new Set(keys.length ? keys : ['']);
    rowOf.forEach((row, k) => {
      row.classList.toggle('is-on', on.has(k));
      if (row.tagName === 'BUTTON') row.setAttribute('aria-pressed', String(on.has(k)));
    });
    if (reveal) {
      keys.forEach((k) => {
        const row = rowOf.get(k);
        for (let d = row && row.closest('details'); d; d = d.parentElement.closest('details')) setOpen(d, true);
      });
    }
    drawPoint();
  }

  /* ---------- The heading over the questions ----------
     What is chosen, in words: all topics, a Unit, a topic, one spec point (its code in the subject
     colour and its name, with a link to its notes) or several combined; then how many questions,
     marks and done, and a bar of the part done. A new heading types in. */
  let pointWas = '';
  function drawPoint() {
    if (!data) return;
    const code = $('#point-code');
    const text = $('#point-text');
    const facts = $('#point-facts');
    let c = '';
    let t = '';
    let notes = null;
    const keys = chosen();
    if (mock) {
      t = 'Mock paper ' + mock.id;
    } else if (state.only) {
      t = 'One question';
    } else if (state.show === 'due') {
      t = 'Due for review today';
    } else if (state.q) {
      t = 'Search results';
    } else if (!keys.length) {
      t = 'All topics';
    } else if (keys.length === 1) {
      const k = keys[0];
      const depth = k.split(' > ').length;
      if (depth === 1) { c = unitTab(k); t = unitTitle(k).replace(/^[^:]+:\s*/, ''); }
      else if (depth === 2) { const name = k.split(' > ')[1]; const m = /^Topic (\d+)\s+(.*)$/.exec(name); c = m ? 'Topic ' + m[1] : ''; t = m ? m[2] : name; }
      else if (depth === 4) { const s = subInfo(k); c = s.code; t = s.text; notes = pointInfo(s.point).notes; }
      else { const info = pointInfo(k); c = info.code; t = info.text; notes = info.notes; }
    } else {
      c = String(keys.length);
      const names = keys.map((k) => { const d = k.split(' > '); return d.length === 1 ? unitTab(k) : d.length === 2 ? topicName(d[1]) : d.length === 4 ? subInfo(k).text : pointInfo(k).code; });
      t = 'combined: ' + (names.length <= 5 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names.slice(0, 4).join(', ') + ' and ' + (names.length - 4) + ' more');
    }
    const sig = c + '|' + t;
    code.textContent = c;
    if (sig !== pointWas) { pointWas = sig; CTL.typeIn(text, t); }
    // The facts: of the questions in the list now (after the filters).
    const list = current || [];
    const doneHere = list.reduce((n, it) => n + (done.has(it.id) ? 1 : 0), 0);
    const marks = list.reduce((n, it) => n + (it.marks || 0), 0);
    facts.textContent = '';
    const bit = (strong, rest) => { const sp = el('span'); sp.append(el('b', null, strong), rest); facts.appendChild(sp); };
    if (mock) facts.appendChild(el('span', null, mock.unit));
    else if (state.show === 'due') facts.appendChild(el('span', null, 'Every unit'));
    else if (keys.length === 1 && keys[0].split(' > ').length === 3) facts.appendChild(el('span', null, topicName(keys[0].split(' > ')[1])));
    else if (keys.length === 1 && keys[0].split(' > ').length === 4) {
      // A sub concept: its spec point, which links to the whole spec point.
      const pk = subInfo(keys[0]).point;
      const pi = pointInfo(pk);
      const a = el('a', 'tb-point-up', pi.code + ' ' + pi.text);
      a.href = specHref(pk);
      a.dataset.spec = pk;
      facts.appendChild(a);
    }
    bit(list.length.toLocaleString(), list.length === 1 ? ' question' : ' questions');
    bit(marks.toLocaleString(), ' marks');
    bit(doneHere.toLocaleString(), ' of ' + list.length.toLocaleString() + ' done');
    // How many cards are drawn so far (Show more draws the next page); the count line under the
    // search that said so is now only read out to screen readers.
    if (list.length > state.shown) facts.appendChild(el('span', 'tb-point-showing', 'showing ' + state.shown.toLocaleString()));
    if (notes) {
      const a = el('a', null, 'Notes on ' + (keys.length === 1 && subInfo(keys[0]) ? pointInfo(subInfo(keys[0]).point).code : c));
      a.href = notes.replace(/\.html(?=#|$)/, '');
      facts.appendChild(a);
    }
    $('#point-meter').style.setProperty('--p', list.length ? (doneHere / list.length).toFixed(3) : 0);
  }

  const narrow = () => window.matchMedia('(max-width: 860px)').matches;

  // After the choice changes. from: the tree row whose name was clicked, 'tick' for a tick box,
  // 'unit' for a Unit tab. Ticking leaves the page where it is, since more may follow.
  function applyChoice(from) {
    state.only = null;
    $('#resume').hidden = true;   // a topic picked: the offer to go back is no longer needed
    showChoice(false);
    render(true);
    if (from && from.tagName) {
      // On a phone, or beside a mark scheme on a wide screen, the tree is in a sheet: put it away once
      // a spec point (or All topics) is picked. A Unit or topic opens there instead, so its spec
      // points can be picked.
      if (narrow() || $('#sidebar').classList.contains('is-open')) { if (from.tagName === 'BUTTON') { showSheet('sidebar', false); scrollToList(); } }
      else if ($('.tb-point').getBoundingClientRect().top < barHeight()) scrollToList();
    }
    syncUrl(true);
    remember();
  }
  function scrollToList() {
    const to = $('#topic-pdfs').hidden ? $('.tb-point') : $('#topic-pdfs');
    to.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }

  // On narrow screens the squares (#sidebar) and the filters (#filters) are sheets over the page.
  let sheetFrom = null;
  function showSheet(id, open) {
    const sheet = document.getElementById(id);
    if (!sheet) return;
    if (open) {
      ['sidebar', 'filters'].forEach((o) => { if (o !== id) document.getElementById(o).classList.remove('is-open'); });
      sheetFrom = document.activeElement;
    }
    sheet.classList.toggle('is-open', open);
    const any = !!document.querySelector('.tb-sheet.is-open');
    $('.tb-scrim').hidden = !any;
    document.documentElement.classList.toggle('tb-sheet-open', any);
    const sideOpen = String($('#sidebar').classList.contains('is-open'));
    const filtersOpen = String($('#filters').classList.contains('is-open'));
    $('#topics-toggle').setAttribute('aria-expanded', sideOpen);
    $('#side-tab').setAttribute('aria-expanded', sideOpen);
    $('#filters-toggle').setAttribute('aria-expanded', filtersOpen);
    $('#filters-tab').setAttribute('aria-expanded', filtersOpen);
    if (open) { const x = $('.tb-close', sheet); if (x) setTimeout(() => x.focus(), 60); }
    else if (!any && sheetFrom && sheetFrom.focus) { sheetFrom.focus({ preventScroll: true }); sheetFrom = null; }
  }
  function showTopics(open) { showSheet('sidebar', open); }

  // One question on its own, from a "Do these first" link.
  function showOnly(id) {
    if (!byId.has(id)) return;
    // In a mock the earlier part is in the same question: go to it there.
    if (mock) { if (mockSet.has(id)) jumpTo(id); return; }
    state.only = id;
    render(true);
    $('#qlist').scrollIntoView({ block: 'start' });
    syncUrl(true);
    remember(id);
  }

  /* ---------- Done, review later and select ----------
     The card is redrawn in place, keeping its notes open and the focus on the same button;
     a card that no longer fits the "Show" filter is taken out of the list. */
  // quiet: no notification (the caller gives its own).
  function toggle(act, id, quiet) {
    const it = byId.get(id);
    if (!it) return;
    const set = act === 'done' ? done : act === 'sel' ? selected : later;
    // A question due for review that is already done: Done means "reviewed it", so it stays done
    // and moves on in the review queue.
    const reviewing = act === 'done' && isDue(id);
    const on = reviewing || !set.has(id);
    const changed = on !== set.has(id);
    if (on) set.add(id); else set.delete(id);
    store.set(act === 'done' ? KEY_DONE : act === 'sel' ? KEY_SEL : KEY_LATER, [...set]);
    if (act === 'done' && changed) bumpProgress(it, on ? 1 : -1);
    let reviewWord = '';
    if (act === 'later') {
      if (on) review[id] = { due: inDays(REVIEW_DAYS[0]), step: 0 }; else delete review[id];
      saveReview();
    } else if (reviewing) {
      const step = (+review[id].step || 0) + 1;
      if (step >= REVIEW_DAYS.length) { delete review[id]; reviewWord = 'That was its last review.'; }
      else { review[id] = { due: inDays(REVIEW_DAYS[step]), step: step }; reviewWord = 'Next review in ' + REVIEW_DAYS[step] + ' days.'; }
      saveReview();
    }
    // The planner's log: a question done (or reviewed) counts for its spec point today.
    if (act === 'done' && (changed || reviewing)) {
      logActivity(it.topic, on ? 1 : -1);
      if (reviewing) logActivity('_r', 1);
    }
    if (act !== 'sel') { paintDue(); tell('ialqb:mark', { s: subject, id: id, act: act, on: on, code: it.topic }); }
    const art = document.getElementById('q-' + id);
    if (art) {
      if (!matches(it)) {
        const next = art.nextElementSibling || art.previousElementSibling;
        art.remove();
        updateReading();
        current = current.filter((x) => x.id !== id);
        $('#empty').hidden = current.length > 0;
        if (currentId === id) setCurrent(next && next.id ? next.id.slice(2) : null, false, true);
      } else {
        const fresh = redraw(art, it);
        if (act === 'done' && on && !calm()) fresh.classList.add('is-flash');
      }
    }
    updateCount();
    updateBar();
    drawPoint();
    remember(currentId || id);
    if (quiet) return;
    // A notification, as the game's item pickups: what was done, and how far the spec point has got.
    if (reviewing) {
      CTL.toast('Reviewed', it.name || it.id, reviewWord, 'check');
    } else if (on && act === 'done') {
      const k = pathKey(itemPath(it));
      const n = nodes.get(k);
      CTL.toast('Question done', it.name || it.id, n ? pointInfo(k).code + ': ' + n.done.toLocaleString() + ' of ' + n.total.toLocaleString() + ' done' : '', 'check');
    } else if (on && act === 'later') {
      CTL.toast('Review later', it.name || it.id, 'It comes back tomorrow under Due for review.', 'clock');
    }
  }

  function redraw(art, it) {
    const notesOpen = art.querySelector('.qcard-notes').open;
    const focused = art.contains(document.activeElement) ? document.activeElement : null;
    const fresh = card(it);
    const fn = fresh.querySelector('.qcard-notes');
    if (notesOpen && !fn.open) { fn.dataset.quiet = '1'; fn.open = true; }
    // Redrawn in place (marked done, say): it keeps its layout, without playing its opening again.
    if (art.classList.contains('is-split')) fresh.classList.add('is-split');
    if (notesOpen) fresh.classList.add('is-redrawn');
    art.replaceWith(fresh);
    if (focused) {
      const again = focused.dataset.act ? fresh.querySelector('[data-act="' + focused.dataset.act + '"]')
        : focused.dataset.mcq ? fresh.querySelector('[data-mcq="' + focused.dataset.mcq + '"]') : fresh;
      (again || fresh).focus({ preventScroll: true });
    }
    return fresh;
  }

  /* ---------- Keyboard shortcuts ----------
     J and K move an outline from question to question, and D, R, S and M act on the outlined
     one; / jumps to the search box and ? lists them all. Nothing happens while typing in a
     field or with Ctrl, Alt or Cmd held. Clicking or tabbing into a card outlines it too. */
  let currentId = null;
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const barHeight = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-nav-h')) || 0;

  // explicit: the reader did something to this question (a click or tap on it, J or K). Only that
  // closes a mark scheme open on another question; a question becoming current as the page scrolls
  // never does, so a mark scheme being read stays open and the page does not jump.
  function setCurrent(id, scroll, focus, explicit) {
    if (explicit && id && !focusMode && !mock) closeOthers(id);
    const old = currentId && document.getElementById('q-' + currentId);
    if (old) old.classList.remove('is-current');
    currentId = id;
    const art = id && document.getElementById('q-' + id);
    if (!art) return null;
    art.classList.add('is-current');
    if (scroll) art.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
    if (scroll || focus) art.focus({ preventScroll: true });
    followSheet();
    return art;
  }

  /* ---------- Formula sheet (js/formulae.js) ----------
     The sheet given in the exam, in a panel beside the questions: the Formula sheet button on the
     bottom bar, or L. It shows the unit of the question being worked on (its paper's unit, else the
     Unit it is filed under), else the Unit tab lit. */
  const unitKeyOf = (name) => { const m = /^Unit (\S+)/.exec(name || ''); return m ? m[1] : ''; };
  function followSheet() {
    if (!window.IALQB_FORMULA) return;
    const it = currentId && byId.get(currentId);
    const keys = [];
    if (it) {
      const info = unitInfo(it.unit);
      keys.push(subject === 'maths' ? info.label : (info.n >= 1 && info.n <= 6 ? String(info.n) : ''));
      keys.push(unitKeyOf(it.path && it.path[0]));
    }
    if (gridUnit >= 0 && treeData[gridUnit]) keys.push(unitKeyOf(treeData[gridUnit].name));
    window.IALQB_FORMULA.follow(keys);
  }
  function toggleSheet() {
    if (window.IALQB_FORMULA) window.IALQB_FORMULA.toggle();
  }
  // Docked or floating, for the mode the page is now in (js/formulae.js reads body.tb-focus).
  function sheetLayout() {
    if (window.IALQB_FORMULA && window.IALQB_FORMULA.layout) window.IALQB_FORMULA.layout();
  }
  function sheetChanged() {
    const filtersOpen = $('#filters').classList.contains('is-open');
    paintFsheet();
    if (filtersOpen && !document.body.classList.contains('tb-fsheet')) showSheet('filters', false);
    CTL.placeInk($('#units'), false);
    CTL.placeInk($('#views'), false);
  }

  /* ---------- Answer spaces on or off ----------
     The Answer spaces button on the download bar (or W), and the same switch in Settings
     ('ialqb_ink'). The spaces are added to or taken from the cards in place, so open mark schemes
     stay open and the question being worked on stays where it is on screen. */
  function paintInkBtn() {
    const on = inkOn();
    const b = $('#ink-btn');
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('.tb-ink-state').textContent = on ? 'On' : 'Off';
  }
  function applyInk() {
    const on = inkOn() && !!window.IALQB_INK;
    const anchor = (currentId && document.getElementById('q-' + currentId)) || firstOnScreen();
    const top = anchor ? anchor.getBoundingClientRect().top : null;
    const root = document.documentElement;
    root.style.overflowAnchor = 'none';
    document.querySelectorAll('#qlist .qcard').forEach((art) => {
      const body = art.querySelector('.qcard-body');
      if (!body) return;
      const has = !!body.querySelector(':scope > .qcard-pad, :scope > .ink, :scope > .qcard-room, :scope > .qcard-pic.has-paper');
      if (!on && has) removeInk(body);
      if (on && !has) {
        const it = byId.get(art.id.slice(2));
        if (it) addInk(body, it);
      }
    });
    if (anchor && top !== null) window.scrollBy(0, anchor.getBoundingClientRect().top - top);
    requestAnimationFrame(() => { root.style.overflowAnchor = ''; });
    paintInkBtn();
  }
  function setInk(on) {
    try { if (on) localStorage.removeItem('ialqb_ink'); else localStorage.setItem('ialqb_ink', '0'); } catch (e) { /* storage blocked */ }
    applyInk();
    CTL.toast(on ? 'Answer spaces on' : 'Answer spaces off', on ? 'A ruled space under each question' : 'Questions without the writing space',
      'Also in Settings. W switches them too.', 'check');
  }

  // Closes the mark schemes open on every question but this one, keeping this one where it is on screen.
  function closeOthers(id) {
    const keep = document.getElementById('q-' + id);
    const open = Array.from(document.querySelectorAll('#qlist .qcard-notes[open]')).filter((n) => !keep || !keep.contains(n));
    if (!open.length) return;
    const top = keep ? keep.getBoundingClientRect().top : null;
    const root = document.documentElement;
    root.style.overflowAnchor = 'none';
    open.forEach((n) => { n.open = false; n.closest('.qcard').classList.remove('is-split'); });
    updateReading();
    if (keep && top !== null) window.scrollBy(0, keep.getBoundingClientRect().top - top);
    requestAnimationFrame(() => { root.style.overflowAnchor = ''; });
  }

  /* ---------- Whiteboard mode (called focus mode in this file) ----------
     The Whiteboard mode button in the middle of the download bar (or F). The spec points and the
     filters slide off the screen, the heading and tabs go, and the questions take the whole width:
     each with its answer space (unless Answer spaces is off), and beside it (on a wide screen) its
     mark scheme behind a "Mark scheme hidden" cover until it is clicked (or M). Over it all lies the
     whiteboard (js/board.js): write, draw or highlight anywhere on the screen, with the tools on a bar
     at the foot. The arrows on the two edges, the button again, F or Escape bring the panels back
     and close the mark schemes; the writing stays with its questions for next time. */
  let focusMode = false;
  let focusT = 0;
  function setFocus(on) {
    if (on === focusMode || view !== 'questions') return;
    const body = document.body;
    const anchor = currentId || (firstOnScreen() ? firstOnScreen().id.slice(2) : null);
    clearTimeout(focusT);
    focusMode = on;
    const btn = $('#focus-btn');
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('.tb-focus-t').textContent = on ? 'Leave whiteboard mode' : 'Whiteboard mode';
    const board = window.IALQB_BOARD;
    // Lays the questions out again for the mode and puts the one being worked on back at the top.
    const relay = () => {
      document.querySelectorAll('#qlist .qcard-notes[open]').forEach((n) => { if (!on) n.open = false; });
      render(false);
      const art = anchor && document.getElementById('q-' + anchor);
      if (art) {
        holdAuto(900);
        art.scrollIntoView({ block: 'start' });
        setCurrent(anchor, false, false);
      }
    };
    if (on) {
      showSheet('sidebar', false);
      showSheet('filters', false);
      body.classList.add('tb-focus-out');            // the panels slide away first
      focusT = setTimeout(() => {
        body.classList.remove('tb-reading');
        paintFsheet();                                // that sheet was only for reading side by side
        body.classList.add('tb-focus');
        sheetLayout();                                // an open formula sheet floats over the page here
        relay();
        $('#focus-left').hidden = $('#focus-right').hidden = false;
        if (board) board.show(true);
      }, calm() ? 0 : 300);
    } else {
      if (board) board.show(false);
      $('#focus-left').hidden = $('#focus-right').hidden = true;
      body.classList.remove('tb-focus');             // back in the page, still off to the sides...
      sheetLayout();                                 // an open formula sheet docks again on a wide screen
      relay();
      requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove('tb-focus-out')));   // ...then in
    }
  }

  /* ---------- The mark scheme beside the question ----------
     On by default; Settings (settings.html) can turn it off, as 'ialqb_ms_side' = '0'. On a wide
     screen an open card puts its notes and mark scheme in a column beside the question, which stays
     in view while the question scrolls by. While any card is open like that the page reads wider:
     the filters move into their sheet (the Filters button). On narrower screens, or with the setting
     off, the mark scheme opens under the question, as before. */
  const KEY_MS_SIDE = 'ialqb_ms_side';
  // The answer space under each question: on unless Settings sets 'ialqb_ink' to '0'.
  const inkOn = () => { try { return localStorage.getItem('ialqb_ink') !== '0'; } catch (e) { return true; } };
  const sideBySide = () => { try { return localStorage.getItem(KEY_MS_SIDE) !== '0'; } catch (e) { return true; } };
  // Side by side only when the question keeps at least SPLIT_MIN pixels. The reading layout (the
  // page out to the window's edges, the spec points and filters in sheets at the sides: css
  // .tb-reading) is worked out from the window, so a 1280 laptop or an iPad keeps the mark scheme
  // under the question. The question has 1.25 parts of the card to the mark scheme's 1.
  const SPLIT_MIN = 680;
  // An iPad or iPhone. iPad Safari calls itself a Mac (its desktop mode) but has touch points.
  const appleTouch = /iP(ad|hone|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
  function canSplit() {
    const cw = document.documentElement.clientWidth;
    if (cw < 1100) return false;
    // Never on a touch-only screen (an iPad): Safari's page zoom can report an iPad as wide enough,
    // and there the mark scheme beside the question did not show at all (a student's iPad, 2026-11-17),
    // so tablets keep it under the question, which works everywhere.
    if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return false;
    // Nor on any iPad or iPhone, even one whose keyboard case has a trackpad (it then hovers with a
    // fine pointer). The column beside the question stays in view and scrolls by itself, and on an
    // iPad a finger scrolling down past the end of an open one threw the page to the very bottom
    // (a student's video, 2026-11-19).
    if (appleTouch) return false;
    // CRAZY mode (the old design) puts the mark scheme beside the question from 1100px, as the
    // old page did. The new look is unchanged.
    if (window.IALQB_OG === true) return true;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const page = cw - (focusMode ? 116 : coarse ? 104 : 88);   // the page's side padding in that mode
    return (page - 38 - 18) * 1.25 / 2.25 >= SPLIT_MIN;   // less the card's padding and the gap
  }

  function placeNotes(art) {
    const notes = art.querySelector('.qcard-notes');
    const split = focusMode ? canSplit() : !!(notes && notes.open && !notes.hidden && sideBySide() && canSplit());
    if (art.classList.contains('is-split') === split) return;
    // Keep the card where it is on screen while the page around it changes width.
    const top = art.isConnected ? art.getBoundingClientRect().top : null;
    const root = document.documentElement;
    root.style.overflowAnchor = 'none';
    art.classList.toggle('is-split', split);
    updateReading();
    if (top !== null) window.scrollBy(0, art.getBoundingClientRect().top - top);
    requestAnimationFrame(() => { root.style.overflowAnchor = ''; });
  }
  // Reading side by side: the page widens to the window's edges, and the spec points and the filters
  // slide out to tabs on the two edges (css .tb-reading), where a tap brings either back as a sheet.
  function updateReading() {
    const on = !focusMode && !!document.querySelector('#qlist .qcard.is-split');
    // The size a question has in the normal layout, read while that layout is still showing: the
    // reading layout keeps every question at it (css .tb-reading), so widening the page to the
    // window's edges does not blow the paper pictures up past their own size.
    if (!document.body.classList.contains('tb-reading')) {
      const card = document.querySelector('#qlist .qcard');
      const body = card && card.querySelector('.qcard-body');
      if (card && body && card.offsetWidth) {
        const list = $('#qlist');
        list.style.setProperty('--tb-cw', card.offsetWidth + 'px');
        list.style.setProperty('--tb-qw', body.clientWidth + 'px');
      }
    }
    if (document.body.classList.contains('tb-reading') === on) return;
    if (!on && !narrow() && $('#sidebar').classList.contains('is-open')) showSheet('sidebar', false);
    if (!on && !filtersSheet.matches && $('#filters').classList.contains('is-open')) showSheet('filters', false);
    document.body.classList.toggle('tb-reading', on);
    paintFsheet();
    CTL.placeInk($('#units'), false);
    CTL.placeInk($('#views'), false);
  }
  // A mark scheme opened beside a tall question sits in a column that stays in view as the question
  // scrolls, but only down to the end of the card: opened from the foot of the card, most of it was
  // above the screen and it looked as if nothing had opened. Scroll up just enough to show it whole.
  function revealNotes(art) {
    if (!art.classList.contains('is-split')) return;
    const n = art.querySelector('.qcard-notes');
    const want = barHeight() + 12;
    const gap = n.getBoundingClientRect().top - want;
    if (gap >= -1) return;
    holdAuto(900);
    window.scrollBy({ top: gap, behavior: calm() ? 'auto' : 'smooth' });
  }
  function placeAllNotes() {
    splitNow = canSplit();
    document.querySelectorAll('#qlist .qcard').forEach(placeNotes);
    updateReading();
  }


  // As the page scrolls, the question that takes up the most of the screen (between the bar at the
  // top and the download bar at the foot) becomes the current one, so D, R, S and M act on it. It is
  // left alone for a moment after the page scrolls itself (J and K, a jump to a question), so the
  // corner marks go straight to the question asked for.
  let autoHold = 0;
  let autoRaf = 0;
  function holdAuto(ms) { autoHold = performance.now() + ms; }
  function autoPick() {
    autoRaf = 0;
    if (view !== 'questions' || $('#app').hidden || performance.now() < autoHold) return;
    const top = barHeight();
    const dock = $('.tb-dl');
    const bottom = window.innerHeight - (dock ? dock.offsetHeight : 0);
    let best = null;
    let most = 0;
    for (const c of document.querySelectorAll('#qlist .qcard')) {
      const r = c.getBoundingClientRect();
      if (r.bottom <= top) continue;
      if (r.top >= bottom) break;
      const seen = Math.min(r.bottom, bottom) - Math.max(r.top, top);
      if (seen > most) { most = seen; best = c; }
    }
    if (!best || best.id.slice(2) === currentId) return;
    // A card that has the focus itself (from J or K) hands it on, so only one card shows the corner marks;
    // focus on a button inside a card stays where it is.
    const a = document.activeElement;
    setCurrent(best.id.slice(2), false, !!(a && a.classList && a.classList.contains('qcard')));
  }
  const queuePick = () => { if (!autoRaf) autoRaf = requestAnimationFrame(autoPick); };

  // The first question whose bottom edge is below the navigation bar.
  function firstOnScreen() {
    const top = barHeight() + 8;
    const cards = Array.from(document.querySelectorAll('#qlist .qcard'));
    return cards.find((c) => c.getBoundingClientRect().bottom > top) || cards[0] || null;
  }

  function step(dir) {
    const cards = Array.from(document.querySelectorAll('#qlist .qcard'));
    if (!cards.length) return;
    const i = cards.findIndex((c) => c.id === 'q-' + currentId);
    if (i < 0) {
      const first = firstOnScreen();
      if (first) { holdAuto(900); setCurrent(first.id.slice(2), true, true, true); remember(currentId); }
      return;
    }
    const j = i + dir;
    if (j < 0) return;
    if (j >= cards.length) {
      // Past the last card on the page: show the next batch and carry on into it.
      if (current.length > state.shown) { state.shown += PAGE; render(false); step(dir); }
      return;
    }
    holdAuto(900);
    setCurrent(cards[j].id.slice(2), true, true, true);
    remember(currentId);
  }

  function openKeys() {
    const d = $('#keys');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  }

  function onKey(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if ($('#keys').open || $('#zoom').open || $('#app').hidden || document.documentElement.classList.contains('site-nav-lock') || document.documentElement.classList.contains('tb-sheet-open')) return;
    if (e.key === 'Escape' && focusMode) { e.preventDefault(); setFocus(false); return; }
    const key = e.key.length === 1 ? e.key.toLowerCase() : '';
    if (!key || keysOff()) return;   // Settings can turn the single-key shortcuts off
    if (key === '?') { e.preventDefault(); openKeys(); return; }
    if (key === 'f') { e.preventDefault(); setFocus(!focusMode); return; }
    if (key === 'w') { e.preventDefault(); setInk(!inkOn()); return; }
    if (key === 'l') { e.preventDefault(); toggleSheet(); return; }
    if (key === 'q' || key === 'e') {
      e.preventDefault();
      const order = Object.keys(SUBJECTS);
      goSubject(order[(order.indexOf(subject) + (key === 'e' ? 1 : -1) + order.length) % order.length]);
      return;
    }
    // A mock has no Units to move between, and its mark schemes stay shut until Finish.
    if (mock && (key === '[' || key === ']' || key === '/' || (key === 'm' && !mockFinished))) return;
    if (key === '[' || key === ']') { e.preventDefault(); setGridUnit(gridUnit + (key === ']' ? 1 : -1), true); return; }
    if (key === '/') { e.preventDefault(); $('#f-search').focus(); return; }
    if (key === 'j' || key === 'k') { e.preventDefault(); step(key === 'j' ? 1 : -1); return; }
    if ('drsm'.indexOf(key) < 0) return;
    let art = currentId && document.getElementById('q-' + currentId);
    if (!art) {
      const first = firstOnScreen();
      if (!first) return;
      art = setCurrent(first.id.slice(2), false, true);
    }
    e.preventDefault();
    if (key === 'm') {
      const notes = art.querySelector('.qcard-notes');
      notes.open = !notes.open;
      return;
    }
    toggle(key === 'd' ? 'done' : key === 'r' ? 'later' : 'sel', currentId);
  }

  /* ---------- Where you left off ----------
     The topic in view and the question being worked on are saved as you go, for "Continue" in
     the navigation bar and on the landing page. The topics are also kept in the address (one ?t=
     each), so reloading or sharing the page keeps them, and Back goes to the previous choice. The navigation
     bar links to a Unit as ?unit=, the study reports to a spec point as ?code=, and "Continue"
     adds the question as ?at=. */
  let rememberTimer = 0;
  let rememberId = null;
  function rememberNow() {
    clearTimeout(rememberTimer);
    // The questions are not on screen (the papers), or are a mock or the review list: keep the place
    // saved before.
    if (!data || view === 'papers' || mock || state.show === 'due') return;
    const at = rememberId ? byId.get(rememberId) : null;
    const top = at || (firstOnScreen() ? byId.get(firstOnScreen().id.slice(2)) : null);
    // path: the one topic chosen, as before; paths: every row chosen, when there are several.
    const keys = chosen();
    // names: the rows' readable names, for Continue and the landing page (js/nav.js).
    const last = { kind: 'bank', s: subject, path: keys.length === 1 ? keys[0].split(' > ') : [], paths: keys, names: keys.map(nameOf), item: top ? top.id : null, name: top ? (top.name || top.id) : null, at: Date.now() };
    writeJson(KEY_LAST, last);
    writeJson(KEY_LAST_ANY, last);
    writeJson('ialqb_place_' + subject, last);   // the latest place in this subject, of any kind (js/nav.js)
  }
  function remember(id) {
    clearTimeout(rememberTimer);
    rememberId = id || null;
    rememberTimer = setTimeout(rememberNow, 300);
  }

  // Another subject's bank, at the place it was left (its topics and question), this one's place
  // saved first: Q and E, and the subject tabs.
  function subjectHref(s) {
    let href = 'questions?s=' + s;
    const last = readJson('ialqb_last_' + s);
    if (last && last.kind === 'bank') {
      const keys = last.paths && last.paths.length ? last.paths : (last.path && last.path.length ? [last.path.join(' > ')] : []);
      keys.forEach((k) => { href += '&t=' + encodeURIComponent(k); });
      if (last.item) href += '&at=' + encodeURIComponent(last.item);
    }
    return href;
  }
  function goSubject(s) {
    if (s === subject) return;
    if (!mock) { rememberId = currentId; rememberNow(); }
    location.href = subjectHref(s);
  }

  // keys: the tree rows chosen, one ?t= each.
  function readUrl() {
    const q = new URLSearchParams(location.search);
    const keys = q.getAll('t').filter((k) => k && leaves.has(k));
    const unit = q.get('unit');
    if (!keys.length && unit) {
      const re = new RegExp('^Unit ' + unit.replace(/\W/g, '') + '\\b');
      const hit = Array.from(nodes.keys()).find((k) => k && k.indexOf(' > ') < 0 && re.test(k));
      if (hit) keys.push(hit);
    }
    // A spec code (S25, C6.5, P1.2.3), as the study reports link to it: open its spec point.
    // A sub concept's code (P1.4.3b) opens that sub concept. Several (?code=S81&code=S86, the
    // planner's mixed practice) open them together.
    const codes = q.getAll('code').filter(Boolean);
    if (!keys.length && codes.length) {
      codes.forEach((code) => {
        // A sub concept not in the tree just now (its spec point is not split) opens its spec point.
        const base = subCodeKey.has(code) ? code : code.replace(/^(.*\d)[a-z]$/, '$1');
        const hit = data.items.find((it) => it.topic === base);
        const key = subCodeKey.has(code) ? subCodeKey.get(code) : hit ? pathKey(itemPath(hit)) : null;
        if (key && keys.indexOf(key) < 0) keys.push(key);
      });
    }
    const item = q.get('item');
    return { keys: keys, only: item && byId.has(item) ? item : null, at: q.get('at'), view: q.get('view') === 'papers' ? 'papers' : 'questions', due: q.get('due') === '1' };
  }

  /* The study planner's strip over the questions (js/plan.js) shows the progress of today's task
     on the spec points in view: it is told the spec codes chosen (up to 8; a whole Unit is none),
     whether Due for review is open, and whether a mock is being sat. */
  function announceView() {
    const specKeys = new Set(Array.from(state.sel).map((k) => k.split(' > ').slice(0, 3).join(' > ')));
    const codes = new Set();
    if (specKeys.size && specKeys.size <= 8) data.items.forEach((it) => { if (it.topic && specKeys.has(pathKey(itemPath(it)))) codes.add(it.topic); });
    const detail = { s: subject, codes: codes.size <= 8 ? Array.from(codes) : [], due: state.show === 'due', mock: !!mock };
    window.IALQB_BANKVIEW = detail;
    tell('ialqb:bankview', detail);
  }

  function syncUrl(push) {
    if (data) announceView();
    if (mock) return;   // a mock keeps its own address
    const u = new URL(location.href);
    u.searchParams.set('s', subject);
    u.searchParams.delete('unit');
    u.searchParams.delete('code');
    u.searchParams.delete('at');
    u.searchParams.delete('t');
    if (view === 'papers') u.searchParams.set('view', 'papers'); else u.searchParams.delete('view');
    if (state.show === 'due') u.searchParams.set('due', '1'); else u.searchParams.delete('due');
    // One sub concept has a short address of its own (?code=P1.4.3b); any other choice is its rows.
    const keys = chosen();
    const one = keys.length === 1 && subInfo(keys[0]);
    if (one && subCodeKey.get(one.code) === keys[0]) u.searchParams.set('code', one.code);
    else keys.forEach((k) => u.searchParams.append('t', k));
    if (state.only) u.searchParams.set('item', state.only); else u.searchParams.delete('item');
    if (push) u.hash = '';
    if (u.href === location.href) return;
    try { history[push ? 'pushState' : 'replaceState'](null, '', u.href); } catch (err) { /* address cannot change here */ }
  }

  // Shows a question that may be further down the list than the first page of cards. Pictures
  // above it can still be loading and push it down, so it is lined up again once they settle,
  // unless the reader has started scrolling by then.
  function jumpTo(id) {
    const i = current.findIndex((it) => it.id === id);
    if (i < 0) return false;
    if (i >= state.shown) { state.shown = Math.ceil((i + 1) / PAGE) * PAGE; render(false); }
    let moved = false;
    const stop = () => { moved = true; };
    ['wheel', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, stop, { once: true, passive: true }));
    const line = () => {
      const art = document.getElementById('q-' + id);
      if (!moved && art && Math.abs(art.getBoundingClientRect().top - barHeight()) > 40) art.scrollIntoView({ block: 'start' });
    };
    holdAuto(1800);
    setTimeout(() => { setCurrent(id, false, true); line(); }, 0);
    setTimeout(line, 500);
    setTimeout(line, 1400);
    return true;
  }

  function offerResume(saved) {
    if (!saved) return;
    const keys = (saved.paths || (saved.path && saved.path.length ? [pathKey(saved.path)] : [])).filter((k) => k && leaves.has(k));
    const item = saved.item && byId.has(saved.item) ? byId.get(saved.item) : null;
    if (!keys.length && !item) return;
    const where = keys.length ? chosenLabel(keys) : 'All topics';
    const said = $('#resume-text');
    said.textContent = '';
    said.append(el('span', 'tb-long', 'Pick up where you left off: '), el('b', null, where), item ? ', at “' + (item.name || item.id) + '”' : '');
    $('#resume').hidden = false;
    $('#resume-go').addEventListener('click', () => {
      $('#resume').hidden = true;
      setChoice(keys);
      state.only = null;
      showChoice(true);
      render(true);
      syncUrl(true);
      if (!item || !jumpTo(item.id)) $('#qlist').scrollIntoView({ block: 'start' });
    });
    $('#resume-x').addEventListener('click', () => { $('#resume').hidden = true; });
  }

  /* ---------- Enlarge ----------
     A question picture or a mark scheme, full screen on a white sheet in a dialog (#zoom): a close
     button at the top right, Escape or a tap outside the sheet closes it, and the focus goes back
     where it was. Fingers pinch to zoom as on any page; Ctrl and the wheel (a trackpad pinch sends
     that) zoom the sheet, keeping the point under the pointer in place. */
  let zoomFrom = null;
  let zoomZ = 1;
  function openZoomFor(host) {
    if (!host) return;
    const art = host.closest('.qcard');
    const it = art && byId.get(art.id.slice(2));
    const name = it ? (it.name || it.id) : '';
    const isPic = host.classList.contains('qcard-pic');
    const d = $('#zoom');
    const sheet = $('.tb-zoom-sheet', d);
    sheet.textContent = '';
    let copy;
    if (isPic) {
      const src = host.querySelector('img.qcard-img');
      if (!src) return;
      copy = new Image();
      copy.src = src.currentSrc || src.src;
      copy.alt = src.alt;
      copy.className = 'tb-zoom-img';
      sheet.appendChild(copy);
      if (it) addPhotos(sheet, copy, it.id);
    } else {
      copy = host.cloneNode(true);
      copy.querySelectorAll('.qcard-zoom').forEach((b) => b.remove());
      copy.className = 'tb-zoom-ms';
    }
    d.classList.toggle('is-ms', !isPic);
    if (!isPic) sheet.appendChild(copy);
    zoomZ = 1;
    sheet.style.setProperty('--z', '1');
    $('#zoom-title').textContent = (isPic ? '' : 'Mark scheme: ') + name;
    // Focus comes back here on closing: what had it, or (after a tap on the picture, which cannot
    // hold focus) the picture's Enlarge button.
    const had = document.activeElement;
    zoomFrom = had && had !== document.body && host.contains(had) ? had : host.querySelector('.qcard-zoom') || had;
    document.documentElement.classList.add('tb-zoom-open');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    const body = $('.tb-zoom-body', d);
    body.scrollTop = 0;
    body.scrollLeft = 0;
    $('.tb-zoom-x', d).focus({ preventScroll: true });
  }
  function zoomClosed() {
    document.documentElement.classList.remove('tb-zoom-open');
    $('.tb-zoom-sheet').textContent = '';
    if (zoomFrom && zoomFrom.isConnected && zoomFrom.focus) zoomFrom.focus({ preventScroll: true });
    zoomFrom = null;
  }
  function closeZoom() {
    const d = $('#zoom');
    if (!d.open) return;
    if (typeof d.close === 'function') d.close(); else { d.removeAttribute('open'); zoomClosed(); }
  }
  function bindZoom() {
    const d = $('#zoom');
    const body = $('.tb-zoom-body', d);
    const sheet = $('.tb-zoom-sheet', d);
    d.addEventListener('close', zoomClosed);
    $('.tb-zoom-x', d).addEventListener('click', closeZoom);
    // A tap outside the white sheet (on the dimmed page, or the space round the sheet) closes it.
    d.addEventListener('click', (e) => { if (e.target === d || e.target === body) closeZoom(); });
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && typeof d.showModal !== 'function') closeZoom(); });
    body.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = sheet.getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width;
      const fy = (e.clientY - r.top) / r.height;
      zoomZ = Math.min(4, Math.max(1, zoomZ * Math.exp(-e.deltaY * 0.0025)));
      sheet.style.setProperty('--z', zoomZ.toFixed(3));
      const r2 = sheet.getBoundingClientRect();
      body.scrollLeft += r2.left + fx * r2.width - e.clientX;
      body.scrollTop += r2.top + fy * r2.height - e.clientY;
    }, { passive: false });
  }

  /* ---------- A mock paper on screen ----------
     questions?s=<subject>&mock=<id> sits a mock made on the past papers page (js/mock.js keeps the
     list in localStorage 'ialqb_mocks_<subject>': { id, code, unit, marks, minutes, qs: question
     ids, src }). Its questions in order, numbered as in the mock, under a timer bar (start, pause,
     time left), with answer spaces as usual and the mark schemes shut away until Finish, when they all
     open. The timer, Finish and the multiple choice answers are kept in this browser
     ('ialqb_mocktime_<subject>'), so a reload carries on. */
  const KEY_MOCKTIME = 'ialqb_mocktime_' + subject;
  let mockTick = 0;
  let mockMissing = [];
  function setupMock() {
    const list = readJson('ialqb_mocks_' + subject);
    const m = Array.isArray(list) ? list.find((x) => x && String(x.id) === mockId) : null;
    if (!m || !Array.isArray(m.qs)) return false;
    mock = m;
    // A real paper's question is the parts filed as "<paper>-Q<n>-..."; an AI question is one item.
    // Every kind is used, whatever the bank's own settings leave out.
    const natural = (a, b) => a.id.localeCompare(b.id, undefined, { numeric: true });
    m.qs.forEach((qid, i) => {
      const q = String(qid);
      const got = data.items.filter((it) => it.id === q || it.id.indexOf(q + '-') === 0).sort(natural);
      if (!got.length) mockMissing.push(i + 1);
      got.forEach((it, k) => { mockSet.add(it.id); mockOrder.set(it.id, [i * 1000 + k, i + 1]); });
    });
    const t = mockTime();
    mockFinished = !!t.fin;
    Object.keys(t.mcq || {}).forEach((id) => mcqPicked.set(id, t.mcq[id]));
    document.body.classList.add('tb-mock');
    $('#mockbar').hidden = false;
    $('#mock-title').textContent = 'Mock ' + m.id;
    const words = (min) => { const h = Math.floor(min / 60); const r = min % 60; return (h ? h + (h === 1 ? ' hour' : ' hours') : '') + (h && r ? ' ' : '') + (r ? r + ' minutes' : ''); };
    const facts = $('#mock-facts');
    facts.textContent = '';
    [m.unit, (m.marks || 0) + ' marks', words(+m.minutes || 90)].forEach((x) => { if (x) facts.appendChild(el('span', null, x)); });
    $('#mock-leave').href = 'questions?s=' + subject;
    $('#mock-run').addEventListener('click', runMock);
    $('#mock-finish').addEventListener('click', finishMock);
    tickMock();
    return true;
  }
  function mockTime() {
    const all = readJson(KEY_MOCKTIME) || {};
    return all[mock.id] || { left: (+mock.minutes || 90) * 60, run: 0, fin: false, mcq: {} };
  }
  function saveMockTime(t) {
    const all = readJson(KEY_MOCKTIME) || {};
    all[mock.id] = t;
    writeJson(KEY_MOCKTIME, all);
  }
  const mockLeft = (t) => Math.max(0, t.left - (t.run ? (Date.now() - t.run) / 1000 : 0));
  const two = (n) => String(n).padStart(2, '0');
  const clockText = (sec) => { const s = Math.ceil(sec); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return (h ? h + ':' + two(m) : m) + ':' + two(s % 60); };
  function paintMock() {
    const t = mockTime();
    const total = (+mock.minutes || 90) * 60;
    let left = mockLeft(t);
    if (t.run && left <= 0) {
      t.left = 0;
      t.run = 0;
      saveMockTime(t);
      clearInterval(mockTick);
      left = 0;
      CTL.toast('Time is up', 'Mock ' + mock.id, 'Finish when you are ready to see the mark schemes.', 'clock');
    }
    $('#mock-left').textContent = clockText(left);
    $('#mock-state').textContent = t.fin ? 'left when you finished' : left <= 0 ? 'Time is up' : t.run ? 'left' : left < total ? 'left (paused)' : 'to go';
    $('#mockbar').classList.toggle('is-up', !t.fin && left <= 0);
    $('#mockbar').classList.toggle('is-running', !!t.run);
    $('#mock-meter').style.setProperty('--p', (1 - left / total).toFixed(4));
    const run = $('#mock-run');
    run.hidden = !!t.fin || left <= 0;
    run.textContent = t.run ? 'Pause' : left < total ? 'Carry on' : 'Start the timer';
    const fin = $('#mock-finish');
    fin.disabled = !!t.fin;
    if (t.fin) fin.textContent = 'Finished';
  }
  function tickMock() {
    clearInterval(mockTick);
    if (mockTime().run) mockTick = setInterval(paintMock, 1000);
    paintMock();
  }
  function runMock() {
    const t = mockTime();
    if (t.fin) return;
    if (t.run) { t.left = mockLeft(t); t.run = 0; } else if (t.left > 0) t.run = Date.now();
    saveMockTime(t);
    tickMock();
  }
  // Finish asks once more first (the button says what it does), since it opens every mark scheme.
  let finishArmed = 0;
  function finishMock() {
    if (mockFinished) return;
    const btn = $('#mock-finish');
    if (!finishArmed) {
      btn.textContent = 'Finish and show the mark schemes';
      btn.classList.add('ctl-btn-solid');
      finishArmed = setTimeout(() => { finishArmed = 0; btn.textContent = 'Finish'; btn.classList.remove('ctl-btn-solid'); }, 4000);
      return;
    }
    clearTimeout(finishArmed);
    finishArmed = 0;
    btn.classList.remove('ctl-btn-solid');
    const t = mockTime();
    if (t.run) { t.left = mockLeft(t); t.run = 0; }
    t.fin = true;
    saveMockTime(t);
    mockFinished = true;
    logActivity('_m', String(mock.code || ''));   // a planner's timed paper for this unit is done
    clearInterval(mockTick);
    render(false);
    paintMock();
    paintMockNote();
    CTL.toast('Mock finished', 'Mock ' + mock.id, 'Each mark scheme is open under its question.', 'check');
    $('#mockbar').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }
  // Keeps a multiple choice answer given in the mock, for after a reload.
  function keepMockAnswer(id, letter) {
    const t = mockTime();
    t.mcq = t.mcq || {};
    t.mcq[id] = letter;
    saveMockTime(t);
  }
  // Under the timer: what to do, then (after Finish) how the multiple choice went, and any question
  // no longer in the bank.
  function paintMockNote() {
    const bits = [];
    if (mockFinished) {
      const mc = current.filter((it) => mcqAnswer(it));
      const got = mc.filter((it) => mcqPicked.get(it.id) === mcqAnswer(it)).length;
      bits.push((mc.length ? 'Multiple choice: ' + got + ' of ' + mc.length + ' right. ' : '') + 'Mark the rest with the mark schemes, and tick Mark done as you go.');
    } else {
      bits.push('Sit it as in the exam: start the timer, write in the answer spaces, then Finish to see the mark schemes.');
    }
    if (mockMissing.length) {
      const n = mockMissing.length;
      bits.push((n === 1 ? 'Question ' + mockMissing[0] + ' of this mock is' : 'Questions ' + mockMissing.slice(0, -1).join(', ') + ' and ' + mockMissing[n - 1] + ' of this mock are') +
        ' no longer in the bank, so ' + (n === 1 ? 'it is' : 'they are') + ' left out here. The mock’s PDF on the past papers page still has ' + (n === 1 ? 'it' : 'them') + '.');
    }
    const p = $('#mock-note');
    p.textContent = bits.join(' ');
    p.hidden = false;
  }

  // A link to a spec point or sub concept (a card's "All S3 questions", the heading's spec point):
  // that row here, without loading the page again. true when it was one.
  function openSpecLink(e) {
    const sp = e.target.closest('[data-spec]');
    if (!sp || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !leaves.has(sp.dataset.spec)) return false;
    e.preventDefault();
    setView('questions', null);
    if (state.show === 'due') { state.show = ''; $('#f-show').value = ''; paintViews(true); }
    setChoice([sp.dataset.spec]);
    state.only = null;
    showChoice(true);
    render(true);
    syncUrl(true);
    remember();
    scrollToList();
    return true;
  }

  function bind() {
    $('#point-facts').addEventListener('click', openSpecLink);
    // A tick box adds its row to the choice or takes it out; a name chooses just that row (Ctrl or
    // Shift with it adds it or takes it out, like its tick box). A Unit or topic's name also opens
    // it, and a second click on it closes it again; its arrow only opens or closes it.
    $('#tree').addEventListener('change', (e) => {
      const box = e.target.closest('.tree-tick');
      if (!box) return;
      leaves.get(box.dataset.key).forEach((k) => { if (box.checked) state.sel.add(k); else state.sel.delete(k); });
      applyChoice('tick');
    });
    $('#tree').addEventListener('click', (e) => {
      if (e.target.closest('.tree-hit')) return;   // the tick box and its hit area
      const t = e.target.closest('[data-path]');
      if (!t) return;
      const k = t.dataset.path;
      const adding = k && (e.ctrlKey || e.metaKey || e.shiftKey);
      if (t.tagName === 'SUMMARY') {
        e.preventDefault();
        const det = t.parentElement;
        if (e.target.closest('.tree-chev')) { setOpen(det, !det.open); return; }
        const was = chosen();
        if (!adding && det.open && was.length === 1 && was[0] === k) { setOpen(det, false); return; }
        setOpen(det, true);
      }
      if (adding) {
        const l = leaves.get(k) || [];
        const all = l.every((x) => state.sel.has(x));
        l.forEach((x) => { if (all) state.sel.delete(x); else state.sel.add(x); });
        applyChoice('tick');
      } else {
        setChoice(k ? [k] : []);
        applyChoice(t);
      }
    });

    // Unit tabs: a tab chooses the whole Unit (All: every topic) and opens it in the tree.
    const units = $('#units');
    units.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) setGridUnit(+b.dataset.i, true); });
    units.addEventListener('scroll', paintTabFade, { passive: true });
    window.addEventListener('resize', paintTabFade, { passive: true });
    units.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
      const tabs = Array.from(units.querySelectorAll('.ctl-tab'));
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[j].focus();
      setGridUnit(+tabs[j].dataset.i, true);
    });

    $('#topics-done').addEventListener('click', () => {
      showTopics(false);
      scrollToList();
    });
    $('#f-search').addEventListener('input', (e) => { state.q = e.target.value.trim().toLowerCase(); state.only = null; render(true); });
    // Year: any number of years; "All years" clears them.
    $('#f-years').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (!b.dataset.y) state.years.clear();
      else if (state.years.has(b.dataset.y)) state.years.delete(b.dataset.y);
      else state.years.add(b.dataset.y);
      paintYears();
      render(true);
    });
    // Marks: one choice of five squares; the arrow keys move between them.
    const seg = $('#f-marks');
    const pickMarks = (b) => {
      seg.querySelectorAll('button').forEach((x) => { const on = x === b; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
      state.marks = b.dataset.v;
      render(true);
    };
    seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pickMarks(b); });
    seg.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const bs = Array.from(seg.querySelectorAll('button'));
      const j = (bs.indexOf(document.activeElement) + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length;
      bs[j].focus();
      pickMarks(bs[j]);
    });
    // ?marks=6 (from a link) opens the bank with only the 6-markers.
    const marksAt = seg.querySelector('[data-v="' + (params.get('marks') || '').replace(/[^0-9+-]/g, '') + '"]');
    if (marksAt && marksAt.dataset.v) {
      seg.querySelectorAll('button').forEach((x) => { const on = x === marksAt; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
      state.marks = marksAt.dataset.v;
    }
    // The filter under the pointer or in focus describes itself under the filters.
    const info = $('#info');
    const describe = (row) => {
      if (!row || !row.dataset.info || info.dataset.cur === row.dataset.info) return;
      document.querySelectorAll('.tb-row.is-hot').forEach((r) => r.classList.remove('is-hot'));
      row.classList.add('is-hot');
      info.dataset.cur = row.dataset.info;
      CTL.typeIn(info, row.dataset.info);
    };
    $('.tb-rows').addEventListener('mouseover', (e) => describe(e.target.closest('.tb-row')));
    $('.tb-rows').addEventListener('focusin', (e) => describe(e.target.closest('.tb-row')));
    $('.tb-rows').addEventListener('mouseleave', () => document.querySelectorAll('.tb-row.is-hot').forEach((r) => r.classList.remove('is-hot')));
    // The sheets: on narrow screens, and on wide ones while a mark scheme is beside its question
    // (the edge tabs open them then).
    $('#filters-toggle').addEventListener('click', () => showSheet('filters', !$('#filters').classList.contains('is-open')));
    $('#filters-tab').addEventListener('click', () => showSheet('filters', true));
    $('#side-tab').addEventListener('click', () => showSheet('sidebar', true));
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => showSheet(b.dataset.close, false)));
    $('.tb-scrim').addEventListener('click', () => { showSheet('sidebar', false); showSheet('filters', false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.querySelector('.tb-sheet.is-open')) { showSheet('sidebar', false); showSheet('filters', false); }
    });
    filtersSheet.addEventListener('change', (e) => {
      paintFsheet();
      if (!e.matches && !document.body.classList.contains('tb-reading')) showSheet('filters', false);
    });
    window.matchMedia('(max-width: 860px)').addEventListener('change', (e) => { if (!e.matches && !document.body.classList.contains('tb-reading')) showSheet('sidebar', false); });
    $('#f-unit').addEventListener('change', (e) => { state.unit = e.target.value; render(true); });
    $('#f-sort').addEventListener('change', (e) => { state.sort = e.target.value; render(true); });
    $('#f-show').addEventListener('change', (e) => setShow(e.target.value, true));
    // "Include AI practice questions", and once it is ticked, "Only AI practice questions".
    const syncSource = () => {
      const on = $('#f-ai').checked;
      if (!on) $('#f-ai-only').checked = false;
      $('#f-ai-only-wrap').hidden = !on;
      state.source = !on ? 'past' : $('#f-ai-only').checked ? 'ai' : '';
      try { localStorage.setItem(KEY_SOURCE, state.source); } catch (err) { /* storage blocked */ }
      buildTree();
      showChoice(false);
      render(true);
    };
    $('#f-ai').addEventListener('change', syncSource);
    $('#f-ai-only').addEventListener('change', syncSource);
    // "Leave out regional papers": the tree's counts and the list both drop the paper A questions.
    $('#f-noregional').addEventListener('change', (e) => {
      state.noRegional = e.target.checked;
      try { localStorage.setItem(KEY_REGIONAL, state.noRegional ? '1' : ''); } catch (err) { /* storage blocked */ }
      buildTree();
      showChoice(false);
      render(true);
    });
    $('#more').addEventListener('click', () => { state.shown += PAGE; render(false); });
    $('#back').addEventListener('click', () => {
      if (state.only) { state.only = null; render(true); syncUrl(true); } else setShow('', true);
    });
    $('#topics-toggle').addEventListener('click', () => showTopics(!$('#sidebar').classList.contains('is-open')));
    $('#qlist').addEventListener('click', (e) => {
      const g = e.target.closest('[data-goto]');
      if (g) { showOnly(g.dataset.goto); return; }
      // A tap or click on a question makes it the current one, and closes the mark scheme open on
      // any other.
      // A click on a mark scheme's own heading is left to its toggle, which opens it and only then
      // closes the other one, so the page does not change layout twice under the pointer.
      const art = e.target.closest('.qcard');
      if (art) setCurrent(art.id.slice(2), false, false, !e.target.closest('.qcard-notes > summary'));
      const am = e.target.closest('[data-aimark]');
      if (am) { openAiMark(am.dataset.aimark); return; }
      const a = e.target.closest('[data-act]');
      if (a) { toggle(a.dataset.act, a.dataset.id); return; }
      const o = e.target.closest('[data-mcq]');
      if (o) { answerMcq(o.dataset.id, o.dataset.mcq); return; }
      const r = e.target.closest('[data-room]');
      if (r) { moreRoom(r.dataset.room); return; }
      // "All S3 questions": that spec point here, without loading the page again.
      if (openSpecLink(e)) return;
      // Enlarge: the button on a picture, or (not in whiteboard mode, and not on a picture you can
      // write on) a tap on the picture or the mark scheme itself.
      const z = e.target.closest('.qcard-zoom');
      if (z) { openZoomFor(z.parentElement); return; }
      if (focusMode) return;
      const pic = e.target.closest('.qcard-pic');
      if (pic && !pic.classList.contains('has-paper') && e.target.closest('img.qcard-img')) { openZoomFor(pic); return; }
      const ms = e.target.closest('.ms-real');
      if (ms) openZoomFor(ms);
    });
    $('#qlist').addEventListener('focusin', (e) => {
      const art = e.target.closest('.qcard');
      if (art && art.id.slice(2) !== currentId) setCurrent(art.id.slice(2), false);
    });
    document.addEventListener('keydown', onKey);
    $('#keys-open').addEventListener('click', openKeys);
    $('#keys').addEventListener('click', (e) => {
      // Older browsers without <dialog>: the Close button just hides it.
      if (e.target.closest('button') && typeof $('#keys').showModal !== 'function') $('#keys').removeAttribute('open');
    });
    bindZoom();
    window.addEventListener('scroll', () => { remember(); queuePick(); }, { passive: true });
    // A new window width can allow side by side, or no longer allow it.
    let splitWas = canSplit();
    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      queuePick();
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        const now = canSplit();
        if (now !== splitWas) { splitWas = now; placeAllNotes(); }
      });
    }, { passive: true });
    // Settings changed here (settings.js tells this page) or in another tab.
    const onSetting = (key) => {
      if (key === 'ialqb_keys') paintKeys();
      if (key === KEY_MS_SIDE) placeAllNotes();
      if (key === 'ialqb_ink') applyInk();
      if (key === KEY_REVIEW) { review = readReview(); paintDue(); }
    };
    window.addEventListener('ialqb:settings', (e) => onSetting(e.detail && e.detail.key));
    window.addEventListener('storage', (e) => onSetting(e.key));
    window.addEventListener('popstate', () => {
      if (mock) return;
      const u = readUrl();
      setView(u.view, null);
      setChoice(u.keys);
      state.only = u.only;
      state.show = u.due ? 'due' : (state.show === 'due' ? '' : state.show);
      $('#f-show').value = state.show;
      showChoice(true);
      render(true);
      paintDue();
      paintViews(false);
    });
    // The tabs under the heading: practice questions, due for review, prebuilt topical papers.
    $('#view-q').addEventListener('click', () => {
      if (view !== 'questions') setView('questions', 'push');
      if (state.show === 'due') setShow('', true);
    });
    $('#view-due').addEventListener('click', () => {
      if (view !== 'questions') setView('questions', null);
      if (state.show !== 'due') setShow('due', true);
    });
    $('#view-p').addEventListener('click', () => { if (view !== 'papers') setView('papers', 'push'); });
    // The subject tabs (on tablets and phones) open each subject at the place it was left.
    $('#subjects').addEventListener('click', (e) => {
      const a = e.target.closest('a[data-s]');
      if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      goSubject(a.dataset.s);
    });
    $('#pb-find').addEventListener('input', pbFilter);
    $('#pb-fold').addEventListener('click', () => {
      pbOpen = !pbOpen;
      pbUnits.forEach((u) => { if (u.multi) u.box.open = pbOpen; });
      $('#pb-fold').textContent = pbOpen ? 'Collapse all' : 'Expand all';
    });
    $('#dl-all').addEventListener('click', (e) => {
      if (e.currentTarget.dataset.mode === 'none') {
        current.forEach((it) => selected.delete(it.id));
        saveSelection();
        return;
      }
      current.forEach((it) => selected.add(it.id));
      saveSelection();
      if (current.length > BIG_DOWNLOAD) {
        CTL.toast('Selected', current.length.toLocaleString() + ' questions',
          'A PDF of this many is large and slow to make.' + ($('#topic-pdfs').hidden ? '' : ' The topic’s prebuilt PDF opens at once.'), 'info');
      }
    });
    // The topic's prebuilt PDF, over the list.
    $('#dl-pdf').addEventListener('click', () => {
      const box = $('#topic-pdfs');
      box.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
      const first = box.querySelector('a');
      if (first) first.focus({ preventScroll: true });
    });
    $('#dl-clear').addEventListener('click', () => {
      selected.clear();
      saveSelection();
    });
    $('#focus-btn').addEventListener('click', () => setFocus(!focusMode));
    $('#ink-btn').addEventListener('click', () => setInk(!inkOn()));
    paintInkBtn();
    $('#fx-btn').addEventListener('click', toggleSheet);
    $('#focus-left').addEventListener('click', () => setFocus(false));
    $('#focus-right').addEventListener('click', () => setFocus(false));
    $('#dl-qp').addEventListener('click', (e) => download('qp', e.currentTarget));
    $('#dl-ms').addEventListener('click', (e) => download('ms', e.currentTarget));
    // The height of the download bar, so notifications on a phone sit above it (topicbank.css).
    const bar = $('.tb-dl');
    const lift = () => document.body.style.setProperty('--dl-h', bar.offsetHeight + 'px');
    if (window.ResizeObserver) new ResizeObserver(lift).observe(bar);
    lift();
  }

  /* ---------- Download the selected questions ----------
     "Download QP" makes a PDF of the selected questions' screenshots; "Download MS"
     makes a matching PDF of what the mark scheme rewards for each one, numbered the
     same way, with a link to the full Pearson mark scheme where the papers page has it.
     Each A4 page is drawn on a canvas and added to the PDF as a picture, so every
     symbol the browser can draw (λ, Ω, ⁻¹, →) comes out right, on iPhone too. */
  const JSPDF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  // Any number of questions can be downloaded. Big selections save each page a little more
  // compressed, so the PDF takes less memory while it is built (phones have the least).
  const BIG_DOWNLOAD = 150;
  // Page size in pixels at a resolution: 200 dpi for the PDFs made here, less for the ready-made
  // topic PDFs (smaller files). buildPdf sets it before each PDF; one PDF is made at a time.
  let DPI, MM, PAGE_W, PAGE_H, MARGIN, BOTTOM;
  function setDpi(dpi) {
    DPI = dpi;
    MM = DPI / 25.4;
    PAGE_W = Math.round(210 * MM);
    PAGE_H = Math.round(297 * MM);
    MARGIN = Math.round(14 * MM);
    BOTTOM = PAGE_H - Math.round(14 * MM);
  }
  setDpi(200);
  const PDF_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  let busy = false;

  // The selection changes the cards in place (their Select box and outline), so open mark schemes
  // and answer spaces stay as they are.
  function saveSelection() {
    store.set(KEY_SEL, [...selected]);
    if (state.show === 'sel') { render(false); return; }
    document.querySelectorAll('#qlist .qcard').forEach((art) => {
      const on = selected.has(art.id.slice(2));
      art.classList.toggle('is-selected', on);
      const b = art.querySelector('[data-act="sel"]');
      if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    });
    updateBar();
  }

  /* The bar along the foot: Select all, Answer spaces and Whiteboard mode, and once a question is
     selected the download row slides in beside them (how many, Clear, Download QP and MS). Select all
     takes every question in the list, however long (a big PDF is slow to make: it says so, and points
     to the topic's prebuilt PDF); once they all are, it takes them out again. */
  function updateBar() {
    const n = selected.size;
    const bar = $('.tb-dl');
    const row = $('#dl-sel');
    const was = !row.hidden;
    bar.classList.toggle('is-empty', !n);
    row.hidden = !n;
    if (n && !was && !calm()) { row.classList.remove('is-in'); void row.offsetWidth; row.classList.add('is-in'); }
    if (n !== +($('#dl-say').dataset.n || 0)) {
      $('#dl-say').dataset.n = n;
      $('#dl-say').textContent = n ? n + (n === 1 ? ' question selected for download' : ' questions selected for download') : '';
    }
    const dc = $('#dl-count');
    dc.textContent = '';
    if (n) dc.append(el('b', null, n.toLocaleString()), ' selected');
    const all = $('#dl-all');
    const k = current.length.toLocaleString();
    const every = current.length > 0 && current.every((it) => selected.has(it.id));
    all.dataset.mode = every ? 'none' : 'all';
    $('.tb-all-long', all).textContent = (every ? 'Unselect all ' : 'Select all ') + k;
    $('.tb-all-short', all).textContent = (every ? 'Unselect ' : 'All ') + k;
    all.title = every ? 'Take the questions in this list out of the selection' : 'Select every question in this list, to download them as a PDF';
    all.disabled = busy || !current.length;
    // A big selection from a topic that has a prebuilt PDF: that PDF is quicker.
    $('#dl-pdf').hidden = !(n > BIG_DOWNLOAD && !$('#topic-pdfs').hidden);
    $('#dl-clear').disabled = busy || !n;
    $('#dl-qp').disabled = $('#dl-ms').disabled = busy || !n;
  }

  function loadScript(src, ready) {
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => (ready() ? resolve() : reject(new Error('the PDF maker did not start')));
      s.onerror = () => reject(new Error('the PDF maker could not be downloaded; check the connection'));
      document.head.appendChild(s);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('missing image'));
      // A picture from the extra bank is on another address: asked for this way (the extra bank
      // allows it in its _headers), it can still be drawn into a PDF page and read back.
      if (/^https?:\/\//i.test(src) && src.indexOf(location.origin + '/') !== 0) im.crossOrigin = 'anonymous';
      im.src = src;
    });
  }

  // The rows of the real mark scheme that belong to an item, as one picture (a canvas that looks
  // like an image to the PDF maker): the header row, when it is not already on top, then the rows.
  const sheetCache = new Map();
  async function msPicture(it, c) {
    const url = msSheet(it);
    if (!sheetCache.has(url)) {
      sheetCache.set(url, loadImage(url));
      // Keep only the last few pictures: a whole Unit's PDF touches thousands of them, and each
      // decoded picture is several megabytes.
      while (sheetCache.size > 6) {
        const oldest = sheetCache.keys().next().value;
        const gone = sheetCache.get(oldest);
        sheetCache.delete(oldest);
        gone.then((im) => { im.src = ''; }).catch(() => {});
      }
    }
    const sheet = await sheetCache.get(url);
    const slices = c[4] ? [[c[3], c[4]], [c[0], c[1]]] : [[c[0], c[1]]];
    const cv = document.createElement('canvas');
    cv.width = c[2];
    cv.height = slices.reduce((t, s) => t + s[1], 0);
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    let yy = 0;
    slices.forEach((s) => { g.drawImage(sheet, 0, s[0], c[2], s[1], 0, yy, c[2], s[1]); yy += s[1]; });
    cv.naturalWidth = cv.width;
    cv.naturalHeight = cv.height;
    return cv;
  }

  /* ---------- Photographs in a question picture ----------
     A question picture is shown in the page's own colours: dark writing on the card in light mode,
     light writing on the card in dark mode (css/topicbank.css turns it over with a filter). A
     photograph turned over is a negative, so a copy of the picture, cut down to each photograph
     (photoBoxes), lies over it with no filter. The copy is the same file, so nothing more is
     downloaded; it has the picture's own class, so it is laid out exactly as the picture is, and
     it is placed from the foot of host, where the picture ends. */
  function addPhotos(host, im, id) {
    (photoBoxes[id] || []).forEach((b) => {
      const c = document.createElement('img');
      c.className = im.className + ' is-photo';
      c.alt = '';
      c.setAttribute('aria-hidden', 'true');
      c.decoding = 'async';
      // Loaded when the picture itself has loaded (it is lazy, and this copy sits at its foot until
      // then), from the browser's cache.
      const show = () => { c.src = im.currentSrc || im.src; };
      if (im.complete && im.naturalWidth) show();
      else im.addEventListener('load', show, { once: true });
      c.style.setProperty('--pl', b[0]);
      c.style.setProperty('--pt', b[1]);
      c.style.setProperty('--pr', Math.max(0, 1 - b[0] - b[2]).toFixed(4));
      c.style.setProperty('--pb', Math.max(0, 1 - b[1] - b[3]).toFixed(4));
      host.appendChild(c);
    });
  }

  /* ---------- Room to write in the questions PDF ----------
     Every question that needs a written answer gets dotted lines under it, by its marks; multiple
     choice gets none. A predicted question gets its lines after each part instead (it.L: [top,
     lines, left] in 760ths of its picture's width), as in the mock paper maker. */
  const MCQ_HOW = /MCQ|multiple.choice|options? [A-D]\b|select one|\bbox\b|which (of the following|one|statement|graph|row|diagram|pair|is|expression)/i;
  function writingLines(it) {
    const m = it.marks || 0;
    if (!m || it.pred) return 0;
    if (it.ai ? aiParts(it).options.length > 0 : m === 1 && MCQ_HOW.test(it.how || '')) return 0;
    // Computer Science and IT answers are often code, a table or a diagram: never fewer than four lines.
    if (subject === 'cs' || subject === 'it' || subject === 'it-edexcel') return Math.min(16, Math.max(4, 2 * m));
    return subject === 'maths' ? Math.min(18, Math.max(3, 3 * m)) : Math.min(14, Math.max(2, 2 * m));
  }
  // A dotted line from x0 to x1 at y; mm is pixels per millimetre where it is drawn.
  function dotted(g, x0, x1, y, mm) {
    g.save();
    g.strokeStyle = '#7d8590';
    g.lineWidth = Math.max(1, 0.25 * mm);
    g.setLineDash([0.45 * mm, 0.85 * mm]);
    g.beginPath();
    g.moveTo(x0, Math.round(y) + 0.5);
    g.lineTo(x1, Math.round(y) + 0.5);
    g.stroke();
    g.restore();
  }
  // A predicted question's picture with its answer lines put in after each part. The picture fills
  // the PDF's text width, 182 mm, so the lines are 8 mm apart there too.
  async function predPicture(it) {
    const im = await loadImage(it.img);
    if (!it.L || !it.L.length) return im;
    const w = im.naturalWidth;
    const k = w / 760;
    const mm = w / 182;
    const gap = 8 * mm;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = Math.round(im.naturalHeight + it.L.reduce((t, l) => t + l[1] * gap, 0));
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    let from = 0;
    let y = 0;
    const draw = (to) => { g.drawImage(im, 0, from, w, to - from, 0, y, w, to - from); y += to - from; from = to; };
    it.L.forEach((l) => {
      draw(Math.round(l[0] * k));
      for (let i = 1; i <= l[1]; i++) dotted(g, l[2] * k, 702 * k, y + i * gap - 1.5 * mm, mm);
      y += l[1] * gap;
    });
    draw(im.naturalHeight);
    cv.naturalWidth = cv.width;
    cv.naturalHeight = cv.height;
    return cv;
  }

  // A predicted question's mark scheme, cut from its sheet (it.msc: sheet, top, height, width).
  async function predMsPicture(it) {
    const c = it.msc;
    if (!sheetCache.has(c[0])) sheetCache.set(c[0], loadImage(c[0]));
    const sheet = await sheetCache.get(c[0]);
    const cv = document.createElement('canvas');
    cv.width = c[3];
    cv.height = c[2];
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(sheet, 0, c[1], c[3], c[2], 0, 0, c[3], c[2]);
    cv.naturalWidth = cv.width;
    cv.naturalHeight = cv.height;
    return cv;
  }

  // Where the full mark scheme for a paper can be downloaded (from the papers page's list).
  let paperIndex = null;
  function loadPaperIndex() {
    if (paperIndex) return Promise.resolve(paperIndex);
    return fetch('data/papers-' + subject + '.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((json) => {
        paperIndex = new Map();
        if (json) json.papers.forEach((p) => paperIndex.set(p.id, { tag: json.tag, base: json.base, paper: p }));
        return paperIndex;
      });
  }
  const RELEASES = 'https://ialprep.com/paper-pdf/';   // functions/paper-pdf (the PDFs are in Cloudflare R2)
  const PAPER_VIEW = 'https://ialprep.com/paper-pdf/';   // functions/paper-pdf: opens in the browser

  /* ---------- Keeping questions and mark schemes whole in the PDFs ----------
     A picture that fits on a page is never split: it moves to the next page with its heading, or,
     if it is only a little taller than the room on a fresh page, it is drawn up to SHRINK smaller,
     whole. Only one taller than a whole page goes over a page break, and only where nothing is cut
     (findBreak). The PDF had cut questions through graphs, tables and lines of text (2026-11-17). */
  const SHRINK = 0.8;
  const pixCache = new WeakMap();
  function pixelsOf(im) {
    let g = pixCache.get(im);
    if (g) return g;
    if (im instanceof HTMLCanvasElement) g = im.getContext('2d', { willReadFrequently: true });
    else {
      const cv = document.createElement('canvas');
      cv.width = im.naturalWidth;
      cv.height = im.naturalHeight;
      g = cv.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff';
      g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(im, 0, 0);
    }
    pixCache.set(im, g);
    return g;
  }
  /* The row of a picture (in its own pixels) to end a page at: at most `limit`, at least 20 mm below
     `from` and at most 150 mm above `limit`; 0 if there is none. The picture fills the 182 mm text width.
     A question (bare): the lowest band of white right across the picture that no line runs down
     through (that would be inside a table, a box or a graph) and that is not inside a figure (no
     writing at the left margin just above it nor just below it), taking a wide gap, the kind between
     two parts, over a narrow one between lines when there is one in the lower half of the room.
     A mark scheme: just under one of its table's rules, else in the white between two lines of its
     writing. */
  function findBreak(im, from, limit, bare) {
    const w = im.naturalWidth;
    const mm = w / 182;
    const lo = Math.max(Math.round(from + 20 * mm), Math.round(limit - 150 * mm));
    const hi = Math.min(Math.floor(limit), im.naturalHeight - 1);
    if (hi - lo < 4) return 0;
    const pad = Math.round(12 * mm);
    const y0 = Math.max(0, lo - pad);
    const y1 = Math.min(im.naturalHeight, hi + pad);
    const rows = y1 - y0;
    const data = pixelsOf(im).getImageData(0, y0, w, rows).data;
    const lm = Math.round(w * 0.16);
    const ink = new Uint32Array(rows);      // dark pixels in the row
    const left = new Uint32Array(rows);     // ...of them at the left margin
    const line = new Uint32Array(rows);     // pixels of a drawn line (grey or black)
    for (let r = 0; r < rows; r++) {
      let n = 0;
      let l = 0;
      let d = 0;
      for (let c = 0, i = r * w * 4; c < w; c++, i += 4) {
        const a = data[i], b = data[i + 1], e = data[i + 2];
        if (Math.min(a, b, e) < 160) { n++; if (c < lm) l++; }
        if (Math.max(a, b, e) < 205) d++;
      }
      ink[r] = n;
      left[r] = l;
      line[r] = d;
    }
    const at = (r) => r - y0;               // picture row -> row in the arrays
    if (!bare) {
      for (let r = hi; r >= lo; r--) {
        if (line[at(r)] < w * 0.8) continue;
        let s = r;                          // under the whole of a thick rule
        while (at(s + 1) < rows && line[at(s + 1)] >= w * 0.8) s++;
        if (s + 1 <= hi) return s + 1;
      }
      const clear = w * 0.015;              // column lines may run through
      for (let r = hi; r >= lo + 2; r--) {
        if (ink[at(r)] <= clear && ink[at(r - 1)] <= clear && ink[at(r - 2)] <= clear) return r - 1;
      }
      return 0;
    }
    const white = Math.max(2, Math.round(w * 0.002));
    const minBand = Math.max(5, Math.round(1.2 * mm));
    const wide = Math.round(3.5 * mm);
    const dark = (r, c) => { const i = (r * w + c) * 4; return Math.min(data[i], data[i + 1], data[i + 2]) < 160; };
    const crossed = (a, b) => {
      for (let c = 1; c < w - 1; c++) {
        let all = true;
        for (let r = a; r < b && all; r++) if (!dark(r, c) && !dark(r, c - 1) && !dark(r, c + 1)) all = false;
        if (all) return true;
      }
      return false;
    };
    // Writing at the left margin in the nearest few millimetres of ink above (dir -1) or below (1).
    const textBy = (r, dir) => {
      let k = r;
      while (k >= 0 && k < rows && ink[k] <= white) k += dir;
      if (k < 0 || k >= rows) return true;  // white as far as was read: not inside a figure
      for (let j = 0; j < Math.round(5 * mm) && k >= 0 && k < rows; j++, k += dir) if (left[k]) return true;
      return false;
    };
    let narrow = 0;
    let b = at(hi) + 1;
    while (b < rows && ink[b] <= white) b++;   // the lowest band may run on below the limit
    while (b > at(lo)) {
      // the white band [a, b)
      let a = b;
      while (a > 0 && ink[a - 1] <= white) a--;
      if (a === b) { b--; continue; }
      const cut = y0 + a + Math.min(Math.round(mm), (b - a) >> 1);
      if (b - a >= minBand && cut >= lo && cut <= hi && !crossed(a, b) && (textBy(a - 1, -1) || textBy(b, 1))) {
        if (b - a >= wide && (!narrow || cut >= lo + (hi - lo) / 2)) return cut;
        if (!narrow) narrow = cut;
      }
      b = a - 1;
    }
    return narrow;
  }
  // A question picture with every very tall white gap (the paper's blank "rough working" space: over
  // 40 mm, right across, with no box round it) cut down to 20 mm. Used only for a question that would
  // not fit on a page otherwise, so it can stay whole.
  function squeeze(im) {
    const w = im.naturalWidth;
    const h = im.naturalHeight;
    const mm = w / 182;
    const data = pixelsOf(im).getImageData(0, 0, w, h).data;
    const white = Math.max(2, Math.round(w * 0.002));
    const dark = (r, c) => { const i = (r * w + c) * 4; return Math.min(data[i], data[i + 1], data[i + 2]) < 160; };
    const blank = new Uint8Array(h);
    for (let r = 0; r < h; r++) {
      let n = 0;
      for (let i = r * w * 4, e = i + w * 4; i < e && n <= white; i += 4) if (Math.min(data[i], data[i + 1], data[i + 2]) < 160) n++;
      blank[r] = n <= white ? 1 : 0;
    }
    const boxed = (a, b) => {
      for (let c = 1; c < w - 1; c++) {
        let all = true;
        for (let r = a; r < b && all; r++) if (!dark(r, c) && !dark(r, c - 1) && !dark(r, c + 1)) all = false;
        if (all) return true;
      }
      return false;
    };
    const most = Math.round(40 * mm);
    const left = Math.round(20 * mm);
    const keep = [];
    let start = 0;
    for (let r = 0; r < h; ) {
      if (!blank[r]) { r++; continue; }
      let e = r;
      while (e < h && blank[e]) e++;
      if (e - r > most && !boxed(r, e)) {
        keep.push([start, r + (left >> 1)]);
        start = e - (left >> 1);
      }
      r = e;
    }
    if (!keep.length) return im;
    keep.push([start, h]);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = keep.reduce((t, s) => t + s[1] - s[0], 0);
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    let yy = 0;
    keep.forEach((s) => { g.drawImage(im, 0, s[0], w, s[1] - s[0], 0, yy, w, s[1] - s[0]); yy += s[1] - s[0]; });
    cv.naturalWidth = cv.width;
    cv.naturalHeight = cv.height;
    return cv;
  }
  // The first row at or below `from` with writing on it (at most 25 mm on), so a page that carries a
  // picture on does not open with the white of the gap it was broken in.
  function nextInk(im, from) {
    const w = im.naturalWidth;
    const n = Math.min(im.naturalHeight - from, Math.round(25 * w / 182));
    if (n <= 0) return from;
    const data = pixelsOf(im).getImageData(0, from, w, n).data;
    const white = Math.max(2, Math.round(w * 0.002));
    for (let r = 0; r < n; r++) {
      let k = 0;
      for (let i = r * w * 4; i < (r + 1) * w * 4; i += 4) if (Math.min(data[i], data[i + 1], data[i + 2]) < 160) k++;
      if (k > white) return from + Math.max(0, r - 2);
    }
    return from;
  }

  // Lays out one A4 page at a time on a canvas, then adds it to the PDF.
  function composer(doc, quality) {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    const W = PAGE_W - 2 * MARGIN;
    let y = MARGIN;
    let used = false;
    let pages = 0;
    let links = [];
    const px = (pt) => Math.round(pt * DPI / 72);
    const blank = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PAGE_W, PAGE_H); y = MARGIN; used = false; links = []; };
    const flush = () => {
      if (pages) doc.addPage();
      doc.addImage(canvas.toDataURL('image/jpeg', quality), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      links.forEach((l) => doc.link(l.x / MM, l.y / MM, l.w / MM, l.h / MM, { url: l.url }));
      pages++;
      blank();
    };
    const setFont = (o) => { ctx.font = (o.bold ? '700 ' : '400 ') + px(o.pt || 10) + 'px ' + PDF_FONT; };
    function wrap(str, o) {
      setFont(o);
      const max = (o.maxw || W) - (o.indent || 0);
      const out = [];
      String(str).split('\n').forEach((para) => {
        let line = '';
        para.split(/\s+/).filter(Boolean).forEach((word) => {
          const next = line ? line + ' ' + word : word;
          if (ctx.measureText(next).width <= max || !line) line = next;
          else { out.push(line); line = word; }
          // A single word wider than the page (a long file name) is cut where it fits.
          while (ctx.measureText(line).width > max && line.length > 1) {
            let cut = line.length - 1;
            while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > max) cut--;
            out.push(line.slice(0, cut));
            line = line.slice(cut);
          }
        });
        out.push(line);
      });
      return out;
    }
    const lineH = (o) => Math.round(px(o.pt || 10) * 1.4);
    blank();
    return {
      measure: (str, o) => wrap(str, o).length * lineH(o) + (o.after || 0),
      // Height of a picture drawn at the full page width.
      fit: (im) => Math.round(im.naturalHeight * W / im.naturalWidth),
      // Does a heading, the picture (up to SHRINK smaller) and tail fit on one page?
      fits(head, im, tail) { return head + Math.ceil(this.fit(im) * SHRINK) + (tail || 0) <= BOTTOM - MARGIN; },
      // The room to ask for (with need) before a heading of height head, a picture and tail (a line
      // under it): all of it when it fits on a page (the picture a little smaller if need be), so
      // they move to the next page together. A picture taller than a page starts here only if a
      // clean place to break it (findBreak) leaves a good part of it on this page.
      room(head, im, bare, tail) {
        tail = tail || 0;
        if (!im) return head + tail;
        const fresh = BOTTOM - MARGIN;
        const H = this.fit(im);
        if (head + H + tail <= fresh) return head + H + tail;
        if (this.fits(head, im, tail)) return head + Math.ceil(H * SHRINK) + tail;
        const space = BOTTOM - y - head;
        if (!used || space < fresh * 0.3) return fresh + 1;
        const k = W / im.naturalWidth;
        const cut = findBreak(im, 0, Math.floor(space / k), bare);
        return cut ? head + Math.ceil(cut * k) : fresh + 1;
      },
      // Start a new page unless h more pixels fit on this one.
      need(h) { if (used && y + h > BOTTOM) flush(); },
      text(str, o) {
        o = o || {};
        const lh = lineH(o);
        wrap(str, o).forEach((line) => {
          this.need(lh);
          setFont(o);
          ctx.fillStyle = o.color || '#1d2330';
          ctx.textBaseline = 'top';
          ctx.fillText(line, MARGIN + (o.indent || 0), y);
          if (o.url) {
            const w = ctx.measureText(line).width;
            ctx.fillRect(MARGIN + (o.indent || 0), y + px(o.pt || 10) + 2, w, 2);
            links.push({ x: MARGIN + (o.indent || 0), y: y, w: w, h: lh, url: o.url });
          }
          y += lh;
          used = true;
        });
        y += o.after || 0;
      },
      // Start the next thing on a fresh page (a new section of the PDF).
      breakPage() { if (used) flush(); },
      // A coloured band across the page with a title and, under it, a smaller line: the divider
      // between topics (level 1, dark) and between spec points (level 2, light).
      banner(level, title, sub) {
        const big = level === 1;
        const pt = big ? 15 : 12;
        const lh = lineH({ pt: pt });
        const lines = wrap(title, { pt: pt, bold: true, maxw: W - 2 * px(4) });
        const subLines = sub ? wrap(sub, { pt: 9.5, maxw: W - 2 * px(4) }) : [];
        const h = px(4) * 2 + lines.length * lh + subLines.length * lineH({ pt: 9.5 });
        this.need(h + px(30));
        // Black on white with a rule under it, as a section heading is on a paper: no colour bands.
        ctx.fillStyle = '#111';
        ctx.textBaseline = 'top';
        let yy = y + px(4);
        setFont({ pt: pt, bold: true });
        lines.forEach((ln) => { ctx.fillText(ln, MARGIN, yy); yy += lh; });
        setFont({ pt: 9.5 });
        ctx.fillStyle = '#5b6573';
        subLines.forEach((ln) => { ctx.fillText(ln, MARGIN, yy); yy += lineH({ pt: 9.5 }); });
        ctx.fillStyle = big ? '#111' : '#9aa3af';
        ctx.fillRect(MARGIN, y + h, W, big ? 3 : 2);
        y += h + px(10);
        used = true;
      },
      // The line above a question in the questions PDF, as on a paper: "Question 4" at the left and,
      // small and grey at the right, the paper it is from and its marks.
      qheadH: () => lineH({ pt: 11 }) + px(4),
      qhead(left, right) {
        ctx.textBaseline = 'top';
        setFont({ pt: 11, bold: true });
        ctx.fillStyle = '#111';
        ctx.fillText(left, MARGIN, y);
        const room = W - ctx.measureText(left).width - px(14);
        setFont({ pt: 8.5 });
        ctx.fillStyle = '#6b7280';
        let r = right;
        while (ctx.measureText(r).width > room && r.length > 8) r = r.slice(0, -2).trimEnd() + '…';
        ctx.fillText(r, MARGIN + W - ctx.measureText(r).width, y + px(2.4));
        y += this.qheadH();
        used = true;
      },
      // A mark scheme table written for the site: header row, then one row of cells (label, answer
      // lines with marks, guidance, mark). cols are the header names (a null one is left out).
      table(model, cols) {
        const pt = 9.5;
        const has = !!cols[2];
        const widths = has ? [0.14, 0.46, 0.30, 0.10] : [0.15, 0.75, 0, 0.10];
        const xs = [];
        let acc = MARGIN;
        widths.forEach((f) => { xs.push(acc); acc += Math.round(W * f); });
        const pad = px(3.5);
        const o = { pt: pt };
        const lh = lineH(o);
        // cell text, wrapped to its column
        const cell = (items, col, bold) => {
          const out = [];
          items.forEach((it) => {
            const mw = Math.round(W * widths[col]) - 2 * pad - (it.m ? px(8) : 0);
            wrap(it.t, { pt: pt, bold: it.b || bold, maxw: mw }).forEach((ln, k) => out.push({ t: ln, b: it.b || bold, u: it.u, i: it.i, m: k === 0 ? it.m : null }));
            out.push({ gap: true });
          });
          return out;
        };
        const answer = model.lines.map((l) => ({ t: l.t, b: l.b, u: l.u, m: l.m }));
        if (!has) model.guide.forEach((g) => answer.push({ t: g, i: true }));
        const colsText = [
          cell([{ t: model.label }], 0, true),
          cell(answer, 1, false),
          has ? cell(model.guide.map((g) => ({ t: g })), 2, false) : [],
          cell([{ t: String(model.marks != null ? model.marks : '') }], 3, true)
        ];
        const rows = Math.max.apply(null, colsText.map((c) => c.reduce((n, x) => n + (x.gap ? 0.45 : 1), 0)));
        const headH = lh + 2 * pad;
        const bodyH = Math.round(rows * lh) + 2 * pad;
        // The whole table on one page when it fits on one; a longer one goes on over the page
        // under its header again (it used to stop at the foot of the page, leaving rows out).
        this.need(Math.min(headH + bodyH, BOTTOM - MARGIN));
        const drawHead = () => {
          ctx.fillStyle = '#d9d9d9';
          ctx.fillRect(MARGIN, y, W, headH);
          ctx.strokeStyle = '#6b6b6b';
          ctx.lineWidth = 2;
          ctx.strokeRect(MARGIN, y, W, headH);
          ctx.fillStyle = '#000';
          ctx.textBaseline = 'top';
          setFont({ pt: pt });
          cols.forEach((c, k) => { if (c) ctx.fillText(c, xs[k] + pad, y + pad); });
          y += headH;
          used = true;
        };
        // The box round this page's rows, and the column lines down from the header.
        const closeBox = (from, to) => {
          ctx.strokeStyle = '#6b6b6b';
          ctx.lineWidth = 2;
          ctx.strokeRect(MARGIN, from, W, to - from);
          xs.forEach((x, k) => { if (k > 0 && widths[k]) { ctx.beginPath(); ctx.moveTo(x, from - headH); ctx.lineTo(x, to); ctx.stroke(); } });
        };
        drawHead();
        let top = y;
        let yy = top + pad;
        const maxLines = Math.max.apply(null, colsText.map((c) => c.length));
        for (let r = 0; r < maxLines; r++) {
          const gapRow = colsText.every((c) => !c[r] || c[r].gap);
          if (!gapRow && yy + lh > BOTTOM - pad) {
            closeBox(top, Math.min(yy + pad, BOTTOM));
            flush();
            drawHead();
            top = y;
            yy = top + pad;
          }
          colsText.forEach((c, k) => {
            const x = c[r];
            if (!x || x.gap) return;
            setFont({ pt: pt, bold: x.b });
            ctx.fillStyle = '#000';
            ctx.fillText(x.t, xs[k] + pad, yy);
            if (x.u) ctx.fillRect(xs[k] + pad, yy + px(pt) + 2, ctx.measureText(x.t).width, 2);
            if (x.m) { setFont({ pt: pt }); ctx.fillText(x.m, xs[k] + Math.round(W * widths[k]) - pad - ctx.measureText(x.m).width, yy); }
          });
          yy += gapRow ? Math.round(lh * 0.45) : lh;
        }
        const end = Math.min(yy + pad, BOTTOM);
        closeBox(top, end);
        y = end;
        used = true;
      },
      // A picture at the full page width, whole: here, or at the top of the next page, a little
      // smaller (down to SHRINK) if that keeps it on one page. Only one taller than a page goes on
      // over the page, broken where nothing is cut (findBreak), like a question running over in the
      // paper. tail: room kept under it for a line that belongs with it. A question's picture (bare)
      // has no border: it is only what was inside the paper's frame, so it reads as printed on this
      // page; a mark scheme's keeps a thin one, round each page's part.
      image(im, bare, tail) {
        tail = tail || 0;
        const nw = im.naturalWidth;
        const nh = im.naturalHeight;
        const k = W / nw;
        const H = nh * k;
        const fresh = BOTTOM - MARGIN;
        const draw = (sy, sh, s) => {
          ctx.drawImage(im, 0, sy, nw, sh, MARGIN, y, W * s, sh * k * s);
          if (!bare) {
            ctx.strokeStyle = '#c7d2e3';
            ctx.lineWidth = 2;
            ctx.strokeRect(MARGIN, y, W * s, sh * k * s);
          }
          y += sh * k * s;
          used = true;
        };
        if (H * SHRINK + tail <= fresh) {
          if (used && H * SHRINK + tail > BOTTOM - y) flush();
          draw(0, nh, Math.min(1, (BOTTOM - y - tail) / H));
          return;
        }
        let from = 0;
        while (from < nh - 0.5) {
          const room = Math.floor((BOTTOM - y) / k);
          if (nh - from <= room) { draw(from, nh - from, 1); break; }
          let cut = findBreak(im, from, from + room, bare);
          if (!cut && used) { flush(); continue; }   // try again on an empty page
          if (!cut) cut = from + room;               // nowhere clean on a whole page: its foot
          draw(from, cut - from, 1);
          flush();
          from = nextInk(im, cut);
        }
      },
      rule() {
        this.need(px(14));
        ctx.fillStyle = '#dfe5ee';
        ctx.fillRect(MARGIN, y + px(6), W, 2);
        y += px(14);
      },
      space(pt) { y += px(pt); },
      // n dotted lines to write an answer on, 8 mm apart, as many as fit under the question on its
      // page: they never start a page of their own, away from it (the question's picture has the
      // paper's own answer lines or space as well).
      linesH: (n) => n * Math.round(8 * MM),
      lines(n, blankSpace) {
        const gap = Math.round(8 * MM);
        for (let i = 0; i < n; i++) {
          if (y + gap > BOTTOM) break;
          y += gap;
          if (!blankSpace) dotted(ctx, MARGIN + W * 0.04, MARGIN + W * 0.96, y - Math.round(1.5 * MM), MM);
          used = true;
        }
      },
      finish() { if (used || !pages) flush(); return pages; }
    };
  }

  /* Builds the question (qp) or mark scheme (ms) PDF of these questions and returns the jsPDF
     document. opts.heading names the set (a topic, for the ready-made PDFs), opts.quality sets
     the JPEG quality of each page, and opts.progress(i, n) hears about each question. */
  async function buildPdf(kind, items, opts) {
    opts = opts || {};
    setDpi(opts.dpi || 200);
    await loadScript(JSPDF_URL, () => !!(window.jspdf && window.jspdf.jsPDF));
    if (kind === 'ms') await Promise.all([loadPaperIndex(), loadWhy()]);
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const page = composer(doc, opts.quality || (items.length > BIG_DOWNLOAD ? 0.7 : 0.82));
    const name = SUBJECTS[subject].label;
    const heading = (opts.heading ? name + ': ' + opts.heading : name) + (kind === 'qp' ? ' questions' : ' mark scheme');
    {
      const marks = items.reduce((t, it) => t + (it.marks || 0), 0);
      const today = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
      page.text(heading, { pt: 20, bold: true, color: '#111', after: 4 });
      page.text(items.length + (items.length === 1 ? ' question' : ' questions') + ' · ' + marks + ' marks · made on IAL Prep, ' + today, { pt: 10, color: '#5b6573', after: 6 });
      if (kind === 'qp') {
        page.text('Answer all the questions. Write in the spaces and on the lines provided. The marks for each part are shown in brackets beside it.', { pt: 9.5, color: '#33415c', after: 6 });
      }
      if (kind === 'ms') {
        page.text('For each question: the ' + MS_OWNER + ' mark scheme for its part, cut from the published mark scheme, and for a multiple-choice question why each other option is wrong. Where there is no ' + MS_OWNER + ' mark scheme (the AI practice questions, and papers whose mark scheme could not be found), the mark scheme is written for IAL Prep in the same layout and says so.', { pt: 9.5, color: '#5b6573', after: 6 });
      }
      page.rule();

      // Questions grouped into sections (opts.group: 'spec' = by spec point, for a topic;
      // 'topic' = by topic and then spec point, for a whole Unit; 'year' = by the year of the
      // paper, newest first, then the AI questions, for a topic; 'topic-year' = by topic and then
      // year, for a whole Unit). A contents list opens the PDF and each section starts on a new page
      // under a banner, so the parts are easy to tell apart.
      let sections = null;
      const byTopic = opts.group === 'topic' || opts.group === 'topic-year';
      const byYear = opts.group === 'year' || opts.group === 'topic-year';
      if (opts.group) {
        const natural = (x, y) => String(x).localeCompare(String(y), undefined, { numeric: true });
        const key = (it, k) => (it.path && it.path[k]) || 'Other';
        // The spec point's full wording, where the taxonomy has it (the path keeps only a short form).
        const tax = new Map();
        (data.taxonomy || []).forEach((e) => {
          tax.set(e.code, e);
          const n = /\.(\d+)$/.exec(e.code);        // Physics: spec point S25 is the entry U1.25
          if (n && !tax.has('S' + n[1])) tax.set('S' + n[1], e);
        });
        const trim = (t) => {
          // the specification text sometimes ends with its page footer: leave that off
          t = t.replace(/\s*(Specification Issue|Pearson Education Limited)[^]*$/i, '').trim();
          return t.length > 150 ? t.slice(0, 150).replace(/\s+\S*$/, '') + '…' : t;
        };
        const specName = (sp) => {
          const code = String(sp).split(' - ')[0];
          const e = tax.get(code);
          return e && e.text ? code + ' - ' + trim(e.text) : sp;
        };
        const by = new Map();
        items.forEach((it) => {
          const t = byTopic ? key(it, 1) : '';
          if (byYear) {
            // One section per year (the AI questions in one of their own, last).
            const title = it.ai ? 'AI practice questions' : String(it.year);
            const k = t + ' | ' + title;
            if (!by.has(k)) by.set(k, { topic: t, spec: title, order: it.ai ? -1 : +it.year, ai: !!it.ai, items: [] });
            by.get(k).items.push(it);
            return;
          }
          const sp = key(it, 2);
          const code = String(sp).split(' - ')[0];       // one section per spec point, however its name is spelt
          const k = t + ' | ' + code;
          if (!by.has(k)) by.set(k, { topic: t, spec: specName(sp), order: code, items: [] });
          by.get(k).items.push(it);
        });
        sections = [...by.values()].sort((a, b) => natural(a.topic, b.topic) || (byYear ? b.order - a.order : natural(a.order, b.order)));
        if (byYear) {
          // Within a year: the sessions in order (January, May/June, October), then the paper and
          // the question. The AI questions: those predicted for the next exams first, by spec point.
          const SESSION = { Jan: 1, Feb: 2, May: 6, Jun: 6, Oct: 10, Nov: 11 };
          const specOf = (it) => String(key(it, 2)).split(' - ')[0];
          sections.forEach((sec) => sec.items.sort((a, b) => (sec.ai
            ? (b.pred ? 1 : 0) - (a.pred ? 1 : 0) || natural(specOf(a), specOf(b)) || natural(a.id, b.id)
            : (SESSION[a.month] || 0) - (SESSION[b.month] || 0) || natural(a.paper, b.paper) || (+a.q || 0) - (+b.q || 0) || natural(a.part || '', b.part || ''))));
        }
        items = [].concat(...sections.map((sec) => sec.items));
        page.text('Contents', { pt: 12, bold: true, color: '#111', after: 4 });
        let lastTopic = null;
        sections.forEach((sec) => {
          if (byTopic && sec.topic !== lastTopic) {
            lastTopic = sec.topic;
            page.text(sec.topic, { pt: 10.5, bold: true, after: 1 });
          }
          page.text(sec.spec + ' (' + sec.items.length + (sec.items.length === 1 ? ' question' : ' questions') + ')', { pt: 9.5, indent: byTopic ? Math.round(10 * DPI / 72) : 0, color: '#33415c', after: 1 });
        });
        page.space(6);
        page.rule();
      }
      let sectionAt = new Map();
      if (sections) {
        let n = 0;
        let lastTopic = null;
        sections.forEach((sec) => { sectionAt.set(n, { sec: sec, newTopic: byTopic && sec.topic !== lastTopic }); lastTopic = sec.topic; n += sec.items.length; });
      }

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (opts.progress) opts.progress(i, items.length);
        if (sectionAt.has(i)) {
          const at = sectionAt.get(i);
          page.breakPage();
          if (at.newTopic) page.banner(1, at.sec.topic, null);
          const nq = at.sec.items.length + (at.sec.items.length === 1 ? ' question' : ' questions');
          page.banner(2, at.sec.spec, !byYear ? nq + ' in this part of the specification'
            : at.sec.ai ? nq + ' written by AI, those predicted for the next exams first'
              : nq + ' from ' + at.sec.spec + ' papers');
        }
        const title = { pt: 12, bold: true, color: '#111', after: 2 };
        const meta = { pt: 9, color: '#5b6573', after: 8 };
        // The questions PDF: one slim line above each question, then the question as printed, then
        // room to write. A picture that already has the paper's own answer lines gets no more; Maths
        // gets clear working space, the other subjects ruled lines.
        const qLeft = 'Question ' + (i + 1);
        const qRight = (it.ai ? 'AI practice question' : [paperLabel(it), partLabel(it)].filter(Boolean).join(' · ')) + (it.marks != null ? ' · ' + it.marks + (it.marks === 1 ? ' mark' : ' marks') : '');
        const roomLines = opts.lines && !(it.img && paperIds.has(it.id)) ? writingLines(it) : 0;
        const blankSpace = subject === 'maths';
        const head = (i + 1) + '. ' + (it.name || it.id);
        const sub = [paperLabel(it), partLabel(it)].filter(Boolean).join(' · ') + (it.marks != null ? ' · ' + it.marks + (it.marks === 1 ? ' mark' : ' marks') : '') + ' · ' + it.id;
        if (kind === 'qp' && it.ai && !it.img) {
          const q = aiParts(it);
          const text = q.stem + (q.options.length ? '\n' + q.options.map((o, k) => 'ABCD'[k] + '   ' + o).join('\n') : '');
          const body = { pt: 10.5, after: 4 };
          page.need(page.qheadH() + page.measure(text, body) + page.linesH(roomLines));
          page.qhead(qLeft, qRight);
          page.text(text, body);
          page.lines(roomLines, blankSpace);
        } else if (kind === 'qp') {
          let im = null;
          try { im = it.img ? await (opts.lines && it.pred ? predPicture(it) : loadImage(it.img)) : null; } catch (err) { im = null; }
          // Keep each heading on the same page as its question, and the question whole: one too tall
          // for a page loses some of its blank rough working space first.
          const headH = page.qheadH();
          if (im && !page.fits(headH, im)) im = squeeze(im);
          // A short question keeps a few of its lines with it, so they are not left behind on a page.
          page.need(page.room(headH, im, true, Math.min(roomLines, 3) * page.linesH(1)));
          page.qhead(qLeft, qRight);
          if (im) page.image(im, true);
          else page.text('The picture for this question could not be loaded.', { pt: 10, color: '#e03131' });
          page.lines(roomLines, blankSpace);
        } else {
          const body = { pt: 10.5, after: 4 };
          const real = !it.ai && msIndex[it.id];
          let pic = null;
          if (real) {
            try { pic = await msPicture(it, real); } catch (err) { pic = null; }
          } else if (it.msc) {
            try { pic = await predMsPicture(it); } catch (err) { pic = null; }
          }
          // The link to the whole Pearson mark scheme, under it. The bank calls the May/June session
          // "May", the papers list "Jun".
          const hit = paperIndex && (paperIndex.get(it.paper) || paperIndex.get(it.paper.replace(/_May(\d{4})$/, '_Jun$1')));
          const full = hit && hit.paper.ms
            ? { t: 'Full mark scheme: ' + paperLabel(it) + ' (' + it.unit + ')', o: { pt: 9.5, color: '#0044cc', url: (hit.paper.ms.base || hit.base) ? (hit.paper.ms.base || hit.base) + hit.paper.ms.file : driveHref(hit.tag + '/' + hit.paper.ms.file) || PAPER_VIEW + hit.tag + '/' + hit.paper.ms.file } }
            : it.msf ? { t: 'Full mark scheme: ' + it.msf.split('/').pop(), o: { pt: 9.5, color: '#5b6573' } } : null;
          if (pic) {
            // The heading, the mark scheme and the lines under it (whose it is, the link to the whole
            // one) stay together, with a little white between the picture's border and those lines.
            const cap = real ? '' + MS_OWNER + ' mark scheme, ' + sessionLabel(it) : 'Written for IAL Prep in the ' + MS_LAYOUT + ' layout. Not a ' + MS_OWNER + ' mark scheme.';
            const capO = { pt: 8.5, color: '#5b6573', after: 2 };
            const capH = Math.round(5 * DPI / 72) + page.measure(cap, capO) + (full ? page.measure(full.t, full.o) : 0);
            page.need(page.room(page.measure(head, title) + page.measure(sub, meta), pic, false, capH));
            page.text(head, title);
            page.text(sub, meta);
            page.image(pic, false, capH);
            page.space(5);
            page.text(cap, capO);
          } else if (it.msc) {
            page.need(page.measure(head, title) + page.measure(sub, meta) + Math.round(30 * DPI / 72));
            page.text(head, title);
            page.text(sub, meta);
            page.text('The mark scheme picture for this question could not be loaded.', { pt: 10, color: '#e03131' });
          } else {
            page.need(page.measure(head, title) + page.measure(sub, meta) + Math.round(60 * DPI / 72));
            page.text(head, title);
            page.text(sub, meta);
            page.table(msModel(it), MS_COLS[subject]);
            page.text(it.ai
              ? 'Written for IAL Prep in the ' + MS_LAYOUT + ' layout. Not a ' + MS_OWNER + ' mark scheme.'
              : 'The ' + MS_OWNER + ' mark scheme for this paper could not be found: this one was written for IAL Prep from the question, in the ' + MS_LAYOUT + ' layout. Not a ' + MS_OWNER + ' mark scheme.', { pt: 8.5, color: '#5b6573', after: 2 });
          }
          if (full) page.text(full.t, full.o);
          // Why each other option is wrong, as on the page. An AI question written out in a table
          // above already has them in its rows.
          const wl = !it.ai || it.msc ? wrongNow(it) : null;
          if (wl && wl.length) wrongPdf(page, wl);
        }
        page.space(10);
        page.rule();
        if (i % 4 === 3) await new Promise((r) => setTimeout(r));   // let the page repaint the progress
      }
      const total = page.finish();
      for (let p = 1; p <= total; p++) {
        doc.setPage(p);
        doc.setFontSize(8);
        doc.setTextColor(120);
        doc.text('IAL Prep · ' + heading, 14, 290);
        doc.text(p + ' of ' + total, 196, 290, { align: 'right' });
      }
    }
    return doc;
  }

  window.IALQB_BANK = {
    ids: () => data.items.map((it) => ({ id: it.id, path: itemPath(it), ai: !!it.ai, six: isSixer(it) })),
    // lines: give the questions PDF lines to write on, as "Download QP" does.
    // quality: the JPEG quality of each page (0.62 unless given; the builder lowers it for a PDF
    // that would be too big for where it is kept).
    pdf: async (kind, ids, heading, group, lines, quality) => {
      const items = sorted(ids.map((id) => byId.get(id)).filter(Boolean));
      const doc = await buildPdf(kind, items, { heading: heading, quality: quality || 0.62, dpi: 125, group: group || null, lines: kind === 'qp' && !!lines });
      return doc.output('datauristring');
    }
  };

  async function download(kind, btn) {
    if (busy) return;
    const items = sorted([...selected].map((id) => byId.get(id)).filter(Boolean));
    if (!items.length) return;
    const label = btn.textContent;
    busy = true;
    updateBar();
    try {
      btn.textContent = 'Getting ready…';
      // The questions PDF has lines to write on under each question that needs a written answer.
      const doc = await buildPdf(kind, items, { lines: kind === 'qp', progress: (i, n) => { btn.textContent = 'Building ' + (i + 1) + ' of ' + n + '…'; } });
      const file = SUBJECTS[subject].label + ' ' + (kind === 'qp' ? 'questions' : 'mark scheme') + ' (' + items.length + ').pdf';
      ready(kind, doc.output('blob'), file, items.length);
    } catch (err) {
      alert('The PDF could not be made: ' + err.message + '.');
    } finally {
      btn.textContent = label;
      busy = false;
      updateBar();
    }
  }

  /* A finished PDF: "Open" shows it in the browser's PDF viewer in a new tab, to read and then
     save from there (on an iPhone, Share > Save to Files); "Save" saves it straight away. These
     are links the reader taps, so they work on every browser, iPhones included. */
  const readyUrls = {};
  function ready(kind, blob, file, n) {
    if (readyUrls[kind]) URL.revokeObjectURL(readyUrls[kind]);
    const href = readyUrls[kind] = URL.createObjectURL(blob);
    const box = $('#dl-ready');
    box.hidden = false;
    let row = box.querySelector('[data-kind="' + kind + '"]');
    if (!row) {
      row = el('p', 'tb-dl-ready-row');
      row.dataset.kind = kind;
      box.appendChild(row);
    }
    row.textContent = '';
    row.appendChild(el('span', null, (kind === 'qp' ? 'Questions' : 'Mark scheme') + ' PDF ready (' + n + (n === 1 ? ' question' : ' questions') + '):'));
    const open = el('a', 'tb-dl-btn', 'Open');
    open.href = href;
    open.target = '_blank';
    open.rel = 'noopener';
    const keep = el('a', 'act', 'Save');
    keep.href = href;
    keep.download = file;
    row.append(open, keep);
  }

  function init(json, ai, ready, msi, names, lines, subs, extra, extraMs) {
    data = json;
    specNames = names || {};
    msIndex = msi || {};
    // The extra bank's questions (see EXTRA) join the bank's own, with their pictures and mark
    // scheme pictures at its address.
    const own = new Set(data.items.map((it) => it.id));
    (extra && Array.isArray(extra.items) ? extra.items : []).forEach((it) => {
      if (!it || typeof it.id !== 'string' || own.has(it.id)) return;
      own.add(it.id);
      it.xb = 1;
      if (it.img && !/^https?:\/\//i.test(it.img)) it.img = EXTRA + String(it.img).replace(/^\/+/, '');
      if (extraMs && Array.isArray(extraMs[it.id])) msIndex[it.id] = extraMs[it.id];
      data.items.push(it);
    });
    readyMade = ready && ready.topics ? ready : null;
    paperIds = new Set(Array.isArray(lines) ? lines : []);
    // Maths' sub concepts: { "P1.4.3": [[letter, name, "<id> <id> ..."], ...] }.
    subList = new Map();
    subOf = new Map();
    Object.keys(subs && typeof subs === 'object' ? subs : {}).forEach((code) => {
      if (!Array.isArray(subs[code])) return;
      subList.set(code, subs[code].map((r) => [r[0], r[1]]));
      subs[code].forEach((r) => String(r[2] || '').split(' ').filter(Boolean).forEach((id) => {
        if (!subOf.has(id)) subOf.set(id, []);
        subOf.get(id).push(r[0]);
      }));
    });
    // The AI practice questions: their mark-scheme text, for search and the MS download.
    // (A predicted question's mark scheme is a picture; its "ms" is already its text, for search.)
    (ai && ai.items || []).forEach((it) => {
      if (!it.pred) it.ms = 'Answer: ' + (it.answer || '') +
        (it.steps && it.steps.length ? '\n' + it.steps.map((x, k) => (k + 1) + '. ' + x).join('\n') : '') +
        (it.accept && it.accept.length ? '\nAlso creditworthy: ' + it.accept.join('; ') : '');
      data.items.push(it);
    });
    // Physics leaves out old-specification content that is no longer examined.
    if (subject === 'physics') {
      data.items = data.items.filter((it) => !it.path || it.path[0] !== 'Off current spec');
      data.count = data.items.length;
    }
    byId = new Map(data.items.map((i) => [i.id, i]));
    // The subject's formula sheet, if its exams give one (Biology's do not): the button shows then.
    if (window.IALQB_FORMULA) window.IALQB_FORMULA.setup(subject, { onChange: sheetChanged }).then(followSheet);
    // Which spec point ?code= opens (the first question with that code, as readUrl finds it).
    codeKey = new Map();
    data.items.forEach((it) => { if (it.topic && it.path && !codeKey.has(it.topic)) codeKey.set(it.topic, pathKey(it.path)); });
    // Questions marked Review later before the review queue existed join it, due now.
    let seeded = false;
    later.forEach((id) => { if (!review[id] && byId.has(id)) { review[id] = { due: today(), step: 0 }; seeded = true; } });
    if (seeded) saveReview();
    CTL.typeIn($('#subject-title'), SUBJECTS[subject].label + (mockId ? ' mock paper' : ' question bank'));
    const past = data.items.filter((it) => !it.ai);
    const nAi = data.items.length - past.length;
    const years = past.map((it) => +it.year);
    // One line: how many questions, from which papers (a link to the whole papers), sorted how.
    const blurb = $('#blurb-count');
    blurb.textContent = past.length.toLocaleString() + ' questions from ';
    const pl = el('a', null, 'past papers');
    pl.href = 'papers?s=' + subject;
    blurb.append(pl, ' (' + Math.min(...years) + ' to ' + Math.max(...years) + ')' +
      (nAi ? ' and ' + nAi.toLocaleString() + ' AI practice questions' : '') + ', sorted by spec point.');
    data.count = data.items.length;
    $('#f-ai').checked = state.source !== 'past';
    $('#f-ai-only').checked = state.source === 'ai';
    $('#f-ai-only-wrap').hidden = state.source === 'past';
    $('#source-field').hidden = !nAi;
    // Biology's regional papers repeated the main papers question for question, so the bank keeps
    // only the main papers' copies: the box is shown ticked, and cannot be changed, with why.
    const anyRegional = past.some(isRegional);
    $('#f-noregional').checked = anyRegional ? !!state.noRegional : true;
    $('#f-noregional').disabled = !anyRegional;
    if (!anyRegional) $('.tb-regional-note').textContent = SUBJECTS[subject].label + "'s regional papers repeat the main papers question for question, so the bank already has only the main papers' copies.";
    $('#regional-field').hidden = false;
    buildTree();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeCodes);
    buildFilters();
    bind();
    writeJson(KEY_TOTAL, data.count);
    saveProgress();
    // The subject tabs (tablets and phones) open each subject where it was left.
    document.querySelectorAll('#subjects [data-s]').forEach((a) => { if (a.dataset.s !== subject) a.href = subjectHref(a.dataset.s); });
    $('#pb-mock').href = 'papers?s=' + subject + '#mock';

    // A mock: its questions only, under the timer. One not saved in this browser says so.
    if (mockId) {
      if (!setupMock()) {
        $('#loading').hidden = true;
        const s = $('#soon');
        s.hidden = false;
        s.textContent = '';
        s.append('This mock is not saved in this browser. Mocks stay in the browser they were made in. ');
        const a = el('a', null, 'Make a mock paper');
        a.href = 'papers?s=' + subject + '#mock';
        s.append(a, ' on the past papers page, or ');
        const b = el('a', null, 'go to the question bank');
        b.href = 'questions?s=' + subject;
        s.append(b, '.');
        return;
      }
      render(true);
      paintMockNote();
      $('#loading').hidden = true;
      $('#app').hidden = false;
      $('#subject-blurb').textContent = mock.unit + '. Sit it here on screen, then mark it with the mark schemes.';
      requestAnimationFrame(() => CTL.placeInk($('#subjects'), false));
      return;
    }

    // Open the topic or question the address asks for; otherwise offer to go back to the last one.
    const saved = readJson(KEY_LAST);
    const u = readUrl();
    setChoice(u.keys);
    state.only = u.only;
    if (u.due) { state.show = 'due'; $('#f-show').value = 'due'; }
    showChoice(true);
    render(true);
    paintDue();
    $('#loading').hidden = true;
    buildPrebuilt();
    $('#views').hidden = !readyMade && $('#view-due').hidden;
    $('#view-p').hidden = !readyMade;
    setView(u.view, null);   // shows the questions (#app) or the prebuilt papers
    requestAnimationFrame(() => { CTL.placeInk($('#units'), false); CTL.placeInk($('#views'), false); CTL.placeInk($('#subjects'), false); paintTabFade(); });
    syncUrl(false);
    if (u.at) jumpTo(u.at);
    else if (!u.keys.length && !u.only && !u.due) offerResume(saved);
    // On a phone the intro fills the first screen; go straight to a topic's questions.
    if ((u.keys.length || u.due) && !u.at && narrow() && view === 'questions') scrollToList();
  }

  function soon() {
    CTL.typeIn($('#subject-title'), SUBJECTS[subject].label + ' question bank');
    $('#loading').hidden = true;
    if ($('#blurb-count')) $('#blurb-count').textContent = '';
    const s = $('#soon');
    s.hidden = false;
    // A subject with no questions yet (IT, until its papers are cut into questions): the whole
    // papers are on the past papers page meanwhile.
    s.textContent = SUBJECTS[subject].label + ' is not in the question bank yet: its past-paper questions are still being sorted by topic. ';
    const a = el('a', null, 'The ' + SUBJECTS[subject].label + ' past papers and mark schemes');
    a.href = 'papers?s=' + subject;
    s.append(a, ' are ready.');
  }

  if (SUBJECTS[subject].soon) { soon(); return; }
  const getJson = (file) => fetch(file, { cache: 'no-cache' })   // rebuilt now and then: always check for a newer copy
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  // A list from the extra bank (see EXTRA). It gets 8 seconds; with no answer, or a wrong one, the
  // bank opens without it.
  const getExtra = (file) => {
    const stop = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = stop ? setTimeout(() => stop.abort(), 8000) : 0;
    return fetch(EXTRA + file, { cache: 'no-cache', signal: stop ? stop.signal : undefined })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((v) => { clearTimeout(timer); return v; });
  };
  Promise.all([getJson('data/' + subject + '.json'), getJson('data/ai-' + subject + '.json').catch(() => null),
    getJson('data/bank-pdfs-' + subject + '.json').catch(() => null), getJson('data/ms-' + subject + '.json').catch(() => null),
    getJson('data/specnames-' + subject + '.json').catch(() => null), getJson('data/answerlines-' + subject + '.json').catch(() => null),
    subject === 'maths' ? getJson('data/subspec-maths.json').catch(() => null) : null,
    getJson('data/drive-pdfs.json').catch(() => null),
    getExtra('data/' + subject + '.json'), getExtra('data/ms-' + subject + '.json'),
    getJson('data/qphotos-' + subject + '.json').catch(() => null)])
    .then(([bank, ai, ready, msi, names, lines, subs, drive, extra, extraMs, photos]) => {
      driveIds = drive || {};
      photoBoxes = photos && typeof photos === 'object' ? photos : {};
      // No questions in the site's own list or in the extra bank: the subject is not in the bank yet.
      const any = (list) => !!(list && Array.isArray(list.items) && list.items.length);
      if (!any(bank) && !any(extra) && !any(ai)) { soon(); return; }
      init(bank, ai, ready, msi, names, lines, subs, extra, extraMs);
    })
    .catch((err) => {
      $('#loading').hidden = true;
      const s = $('#soon');
      s.hidden = false;
      s.textContent = 'The question data could not be loaded (' + err.message + '). Try reloading the page.';
    });
})();
