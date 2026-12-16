/* IAL Prep landing page: "Pick up where you left off", the questions due for review today and
   each subject's progress.
   Both come from this browser's storage, written by the question bank (js/topicbank.js):
   ialqb_last is the last topic and question used, ialqb_tb_done_<subject> the questions
   marked done and ialqb_tb_total_<subject> how many questions the subject has. */
(function () {
  'use strict';

  const LABELS = { physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology', maths: 'Maths', it: 'Cambridge IT', 'it-edexcel': 'Edexcel IT', cs: 'Computer Science' };
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function ago(time) {
    const mins = Math.round((Date.now() - time) / 60000);
    if (!(mins >= 0)) return '';
    const rtf = window.Intl && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }) : null;
    const say = (n, unit) => (rtf ? rtf.format(-n, unit) : n + ' ' + unit + (n === 1 ? '' : 's') + ' ago');
    if (mins < 1) return 'just now';
    if (mins < 60) return say(mins, 'minute');
    if (mins < 60 * 24) return say(Math.round(mins / 60), 'hour');
    return say(Math.round(mins / 1440), 'day');
  }

  // The last place studied: a question in the bank, a notes page section or the past papers.
  // js/nav.js (loaded first) knows how to describe and link each kind.
  function resume() {
    const last = read('ialqb_last');
    const place = window.IALQB_PLACE;
    if (!last || !LABELS[last.s] || !place) return;
    const words = place.describe(last);
    const where = document.getElementById('resume-where');
    if (place.parts && window.IALQB_OG !== true) {   // (CRAZY mode keeps the old one-line wording)
      // "Physics question bank · S25 Viscous drag and Stokes' law", then the question reached.
      const p = place.parts(last);
      where.textContent = p.what + (p.where ? ' · ' + p.where : '');
      if (p.at) where.appendChild(el('small', 'resume-at', 'At ' + p.at));
    } else {
      where.textContent = words[1];
    }
    if (last.at) {
      const when = document.getElementById('resume-when');
      when.textContent = 'Last there ' + ago(last.at) + '.';
      when.hidden = false;
    }
    document.getElementById('resume-go').href = place.href(last);
    const box = document.getElementById('resume');
    box.dataset.subject = last.s;    // the subject's accent (css/control.css)
    box.hidden = false;
    // The bar's own Continue button would go to the same place: it steps aside here (css/nav.css).
    // has-resume also shrinks the title to one line (css/bank.css), and the planner's panel joins
    // this card and "Due for review today" in one row under it (js/plan.js fills it in later).
    document.body.classList.add('has-resume');
    const plan = document.getElementById('plan-home');
    if (plan && window.IALQB_OG !== true) box.parentNode.appendChild(plan);
  }

  /* Due for review today: the question bank keeps each subject's review queue in
     ialqb_review_<subject> as {"<item id>": {"due": "YYYY-MM-DD", "step": 0..4}}; a question is due
     on or after its date. One line per subject with any due, to that subject's due questions. */
  function due() {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const list = document.getElementById('due-list');
    if (!list) return;
    let any = false;
    Object.keys(LABELS).forEach((s) => {
      const queue = read('ialqb_review_' + s);
      if (!queue || typeof queue !== 'object') return;
      const n = Object.keys(queue).filter((id) => queue[id] && typeof queue[id].due === 'string' && queue[id].due <= today).length;
      if (!n) return;
      any = true;
      const li = el('li');
      li.dataset.subject = s;    // the subject's accent
      const a = el('a', 'due-row');
      a.href = 'questions?s=' + s + '&due=1';
      a.append(el('span', 'due-s', LABELS[s]), el('span', 'due-n', n.toLocaleString() + (n === 1 ? ' question' : ' questions')));
      a.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11.5m0 0-5-5m5 5-5 5"/></svg>');
      li.appendChild(a);
      list.appendChild(li);
    });
    if (any) document.getElementById('due').hidden = false;
  }

  /* Each subject's card: one tile per Unit (a Paper for IT and Computer Science), filling as its
     questions are done, so the Units not started stand out (dashed). The question bank saves the
     done and total of each Unit as ialqb_tb_progress_<subject> = {units: {"1": [done, total]},
     all: [done, total]}; the Units themselves come from js/sitemap.js. Under the tiles: how many
     questions are done and how many Units are not started. */
  function progress() {
    const SITE = window.IALQB_SITE || {};
    document.querySelectorAll('[data-progress]').forEach((box) => {
      const s = box.dataset.progress;
      const site = SITE[s];
      if (!site || !site.bank) return;
      const units = [].concat(...site.bank.map((g) => g.units));
      const prog = read('ialqb_tb_progress_' + s) || {};
      const per = prog.units || {};
      const word = site.unitWord || 'Unit';
      const tiles = el('div', 'unit-tiles' + (units.length > 7 ? ' is-many' : ''));
      tiles.style.setProperty('--n', String(Math.min(units.length, 7)));
      const fills = [];
      let notStarted = 0;
      units.forEach(([key, name]) => {
        const [d, t] = per[key] || [0, 0];
        const share = t ? Math.max(0, Math.min(1, d / t)) : 0;
        if (!d) notStarted++;
        const a = el('a', 'unit-tile' + (d ? '' : ' is-new'));
        a.href = 'questions?s=' + s + '&unit=' + encodeURIComponent(key);
        const label = /^\d+$/.test(key) ? word.charAt(0) + key : key;   // U1, P1 (a Paper), FP1
        a.title = word + ' ' + key + ': ' + name;
        a.setAttribute('aria-label', a.title + (d ? ', ' + Math.round(100 * share) + '% done' : ', not started'));
        a.append(el('b', null, label), el('span', null, d ? Math.round(100 * share) + '%' : '–'));
        a.style.setProperty('--p', '0');
        fills.push([a, share]);
        tiles.appendChild(a);
      });
      const done = prog.all ? prog.all[0] : (read('ialqb_tb_done_' + s) || []).length;
      const total = prog.all ? prog.all[1] : read('ialqb_tb_total_' + s);
      const line = el('p', 'subject-progress-line');
      const plural = (n, w) => n.toLocaleString() + ' ' + w + (n === 1 ? '' : 's');
      if (done) {
        line.appendChild(el('span', null, total ? done.toLocaleString() + ' of ' + total.toLocaleString() + ' done' : plural(done, 'question') + ' done'));
        line.appendChild(el('span', null, notStarted ? plural(notStarted, word.toLowerCase()) + ' not started' : 'Every ' + word.toLowerCase() + ' started'));
      } else {
        line.append(el('span', null, 'Not started yet'), el('span', null, plural(units.length, word.toLowerCase())));
      }
      box.append(tiles, line);
      box.hidden = false;
      // Set after the first frame, so the tiles fill in as the page comes up.
      requestAnimationFrame(() => requestAnimationFrame(() => fills.forEach(([a, p]) => a.style.setProperty('--p', String(p)))));
    });
  }

  /* "Browse by unit": one subject at a time, under tabs. The page has every subject's list (for
     search engines, and for anyone without script); this only hides all but the chosen one. */
  function unitTabs() {
    const grid = document.querySelector('.lu-grid');
    if (!grid) return;
    const cols = [...grid.querySelectorAll(':scope > .lu-col')];
    if (cols.length < 2) return;
    const tabs = el('div', 'ctl-tabs lu-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Subject');
    const ink = el('span', 'ctl-ink');     // the filled block under the chosen tab (js/control.js)
    ink.setAttribute('aria-hidden', 'true');
    tabs.appendChild(ink);
    let first = 0;
    try { first = Math.max(0, cols.findIndex((c) => c.dataset.subject === localStorage.getItem('ialqb_lu_tab'))); } catch (e) { /* storage blocked */ }
    const last = read('ialqb_last');
    if (first === 0 && last && last.s) first = Math.max(0, cols.findIndex((c) => c.dataset.subject === last.s));
    const buttons = cols.map((col, i) => {
      const b = el('button', 'ctl-tab', col.querySelector('h3').textContent.trim());
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.id = 'lu-tab-' + i;
      col.id = col.id || 'lu-col-' + i;
      col.setAttribute('role', 'tabpanel');
      col.setAttribute('aria-labelledby', b.id);
      b.setAttribute('aria-controls', col.id);
      tabs.appendChild(b);
      return b;
    });
    const pick = (i, keep) => {
      buttons.forEach((b, j) => { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
      cols.forEach((c, j) => { c.classList.toggle('is-on', i === j); });
      if (window.CTL) requestAnimationFrame(() => window.CTL.placeInk(tabs, keep));
      if (keep) { try { localStorage.setItem('ialqb_lu_tab', cols[i].dataset.subject); } catch (e) { /* storage blocked */ } }
    };
    tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(buttons.indexOf(b), true); });
    tabs.addEventListener('keydown', (e) => {
      const i = buttons.indexOf(document.activeElement);
      if (i < 0 || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      const j = (i + (e.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length;
      pick(j, true);
      buttons[j].focus();
      e.preventDefault();
    });
    grid.before(tabs);
    grid.classList.add('is-tabbed');
    pick(first, false);
  }

  /* IT's card (index.html): IT is taught to two boards, kept as two subjects, Cambridge 9626 ('it')
     and Edexcel ('it-edexcel'). A switch beside its name picks the board the card shows: the board
     is set on <html> as data-it-board (css/bank.css shows that board's facts, progress and links)
     and kept in ialqb_board_it, which the menu's IT switch uses too (js/nav.js). */
  function boards() {
    document.querySelectorAll('.has-boards').forEach((card) => {
      const picks = [...card.querySelectorAll('[data-pick]')];
      const title = card.querySelector('[data-board-href]');
      const hrefs = title ? title.dataset.boardHref.split('|') : [];
      const root = document.documentElement;
      const show = (k, keep) => {
        picks.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pick === k)));
        if (k === picks[0].dataset.pick) delete root.dataset.itBoard; else root.dataset.itBoard = k;
        const i = picks.findIndex((b) => b.dataset.pick === k);
        if (title && hrefs[i]) title.setAttribute('href', hrefs[i]);
        if (keep) {
          try { localStorage.setItem('ialqb_board_it', k); } catch (e) { /* storage blocked */ }
          window.dispatchEvent(new CustomEvent('ialqb-board', { detail: { family: 'it', board: k } }));   // the menu's switch follows
        }
      };
      window.addEventListener('ialqb-board', (e) => {
        if (e.detail && e.detail.family === 'it' && picks.some((b) => b.dataset.pick === e.detail.board)) show(e.detail.board, false);
      });
      card.querySelector('.sc-boards').addEventListener('click', (e) => {
        const b = e.target.closest('[data-pick]');
        if (b) show(b.dataset.pick, true);
      });
      let saved = null;
      try { saved = localStorage.getItem('ialqb_board_it'); } catch (e) { /* storage blocked */ }
      show(picks.some((b) => b.dataset.pick === saved) ? saved : picks[0].dataset.pick, false);
    });
  }

  boards();
  resume();
  due();
  progress();
  unitTabs();
})();
