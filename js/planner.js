/* IAL Prep — the planner page (planner.html). The working out is in js/plan.js (IALQB_PLAN); this
   draws it. Four views under tabs, each with its own address so a link can open it:
     #today          today's list, the exams counting down and the weeks studied
     #week           the next seven days as planned now, and the run up to each exam
     #topics-<code>  a unit's spec points: done, how often examined, and Shaky / OK / Solid
     #setup          the exams, the days and times, the calendar file, how the plan is worked out
   With no plan yet only the set up shows. ?add=WPH14 opens the set up with that unit ticked (the
   unit pages link here). Looks: css/planner.css on css/control.css. */
(function () {
  'use strict';

  const P = window.IALQB_PLAN;
  if (!P) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const el = P.el;
  const D = P.date;
  const W = P.words;
  const SUBJECTS = P.SUBJECTS;
  const ORDER = ['physics', 'chemistry', 'biology', 'maths', 'it', 'it-edexcel', 'cs'];
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const SCHOOL = [[0, 'None'], [30, '30 min'], [45, '45 min'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours'], [180, '3 hours']];
  const WKEND = [[0, 'None'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours'], [180, '3 hours'], [240, '4 hours'], [300, '5 hours']];
  const WEEKEND = [4, 5];   // Friday and Saturday (Monday is 0): the weekend picked to start with
  const PER_DAY = [0, 15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240];
  const MATHS = { P1: 'WMA11', P2: 'WMA12', P3: 'WMA13', P4: 'WMA14', FP1: 'WFM01', FP2: 'WFM02', FP3: 'WFM03', M1: 'WME01', M2: 'WME02', M3: 'WME03', S1: 'WST01', S2: 'WST02', S3: 'WST03', D1: 'WDM11' };
  const PREFIX = { physics: 'WPH1', chemistry: 'WCH1', biology: 'WBI1', it: '9626/', 'it-edexcel': 'WIT1', cs: '9618/' };   // as tools/build-plan-data.py
  const CTL = P.ui;   // js/control.js (in CRAZY mode its notes are the old design's)
  const ARROW = P.ARROW;

  let ctx = null;          // IALQB_PLAN.load()
  let ex = null;           // data/exams.json
  let view = 'today';
  let topicUnit = null;
  let topicSort = 'spec';
  let addPending = new URLSearchParams(location.search).get('add');   // ?add=WPH14 from a unit page
  // The set up being edited: the exams, the student's own tests, the weekend, the time on school
  // and weekend days, any day set apart from those (over: { day: minutes }), and the step up.
  const setup = { exams: new Map(), tests: [], weekend: new Set(WEEKEND), school: 60, wkend: 120, over: {}, ramp: true, at: '', subject: 'physics' };
  const minsOf = (i) => (setup.over[i] != null ? setup.over[i] : setup.weekend.has(i) ? setup.wkend : setup.school);
  const allMins = () => DAYS.map((d, i) => minsOf(i));

  /* ---------- The units a student can pick, from the site map ---------- */
  function unitsOf(s) {
    const site = window.IALQB_SITE && window.IALQB_SITE[s];
    if (!site) return [];
    const out = [];
    site.bank.forEach((g) => g.units.forEach((u) => {
      const code = s === 'maths' ? MATHS[u[0]] : PREFIX[s] + u[0];
      if (code) out.push({ s: s, key: u[0], code: code, name: u[1], label: (s === 'maths' ? u[0] : (site.unitWord || 'Unit') + ' ' + u[0]) + ': ' + u[1] });
    }));
    return out;
  }
  const unitByCode = (code) => ORDER.map(unitsOf).flat().find((u) => u.code === code);
  // The series still to come for a unit, soonest first: [[series, [date, session, minutes]], ...].
  function seriesOf(code) {
    const t = (ex && ex.units && ex.units[code]) || {};
    const today = D.today();
    return Object.keys(t).filter((k) => t[k][0] >= today).map((k) => [k, t[k]]).sort((a, b) => a[1][0].localeCompare(b[1][0]));
  }
  const seriesLabel = (k) => (ex && ex.series && ex.series[k] ? ex.series[k].label : k);

  /* A redraw replaces the controls; the one that had the focus gets it back (by its id or its
     data-k), so a keyboard user stays where they were. */
  function keepFocus(fn) {
    const a = document.activeElement;
    const key = a && (a.id ? '#' + CSS.escape(a.id) : a.dataset && a.dataset.k ? '[data-k="' + CSS.escape(a.dataset.k) + '"]' : null);
    fn();
    if (!key) return;
    const n = document.querySelector(key);
    if (n && n !== document.activeElement) n.focus({ preventScroll: true });
  }

  /* ---------- Tabs and the address ---------- */
  function setView(v, push) {
    if (!ctx || !ctx.plan) v = 'setup';
    view = v;
    document.querySelectorAll('#pl-tabs .ctl-tab').forEach((b) => {
      const on = b.dataset.view === v;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('.pl-view').forEach((s) => { s.hidden = s.id !== 'v-' + v; });
    CTL().placeInk($('#pl-tabs'), true);
    const hash = '#' + (v === 'topics' && topicUnit ? 'topics-' + topicUnit : v);
    if (push && location.hash !== hash) { try { history.replaceState(null, '', hash); } catch (e) { location.hash = hash; } }
    if (v === 'topics') { CTL().placeInk($('#topic-units'), false); }
    if (v === 'setup') { CTL().placeInk($('#setup-subjects'), false); }
  }
  function readHash() {
    const h = location.hash.replace(/^#/, '');
    const m = /^topics-(.+)$/.exec(h);
    if (m) { try { topicUnit = decodeURIComponent(m[1]); } catch (e) { topicUnit = null; } return 'topics'; }
    return ['today', 'week', 'topics', 'setup'].indexOf(h) >= 0 ? h : 'today';
  }
  function wireTabs() {
    const tabs = Array.from(document.querySelectorAll('#pl-tabs .ctl-tab'));
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => setView(b.dataset.view, true));
      b.addEventListener('keydown', (e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = tabs[(i + step + tabs.length) % tabs.length];
        next.focus();
        setView(next.dataset.view, true);
      });
    });
    window.addEventListener('hashchange', () => { const v = readHash(); if (v === 'topics') renderTopics(); setView(v, false); });
  }

  /* ---------- The line under the title ---------- */
  function renderLede() {
    const lede = $('#pl-lede');
    if (!ctx || !ctx.plan) {
      lede.textContent = 'Pick your exams and how much time you have. Each day you get a short list of what to practise, worked out from what you have done in the question bank.';
      return;
    }
    const next = ctx.exams.find((e) => e.date >= ctx.today);
    const day = P.today(ctx);
    const left = day.tasks.filter((t) => t.type !== 'exam' && !P.progress(t, day, ctx.act).done);
    const bits = [];
    if (next) {
      const n = D.diff(ctx.today, next.date);
      const what = next.kind === 'test' ? next.u + ' ' + (next.name || 'test').toLowerCase() : next.u + ' exam';
      bits.push(n <= 0 ? 'Your ' + what + ' is today.' : 'Your next ' + (next.kind === 'test' ? 'test' : 'exam') + ', ' + what.replace(/ exam$/, '') + ', is ' + W.until(n) + '.');
    } else bits.push('Every exam in this plan is behind you. Add your next ones under Set up.');
    if (!day.cap) bits.push('Today is a rest day.');
    else if (left.length) bits.push(left.length + (left.length === 1 ? ' task' : ' tasks') + ' left today, about ' + W.mins(left.reduce((t, x) => t + x.mins, 0)) + '.');
    else if (day.tasks.length) bits.push("That's today done.");
    lede.textContent = bits.join(' ');
  }

  /* ---------- Today ---------- */
  // The step up in words: "Early weeks: 40 min of your usual 1 hour, in 20-minute blocks ...".
  function stepWords(day) {
    if (!ctx.plan || ctx.plan.ramp === false || !day.cap || day.near == null) return '';
    const share = day.base ? Math.round(100 * day.cap / day.base) : 100;
    const usual = W.mins(day.base);
    const blocks = day.len + '-minute blocks';
    const focus = day.focus ? (day.focusKind === 'test' ? 'your ' + day.focus + ' test' : day.focus) : '';
    if (day.phase === 'early') return 'Early weeks: ' + W.mins(day.cap) + ' of your usual ' + usual + ' (' + share + '%), in ' + blocks + ' spread over your units. It steps up as your exams get closer.';
    if (day.phase === 'steady') return 'Building up: ' + W.mins(day.cap) + ' of your usual ' + usual + ' (' + share + '%), in ' + blocks + '.';
    if (day.phase === 'run-in') {
      const n = day.focusIn != null ? day.focusIn : day.near;
      return day.near <= 14
        ? 'Exam run-in: ' + focus + ' in ' + n + ' days, so ' + W.mins(day.cap) + ' today' + (share > 100 ? ' (a little over your usual ' + usual + ')' : '') + ', in ' + blocks + ', mostly ' + focus + '.'
        : 'Three weeks out: ' + (share >= 100 ? 'all of your usual ' + usual : W.mins(day.cap) + ' of your usual ' + usual) + ', in ' + blocks + '.';
    }
    return '';
  }
  function renderToday() {
    const day = P.today(ctx);
    $('#day-h').textContent = D.dayLong(ctx.today);
    const work = day.tasks.filter((t) => t.type !== 'exam');
    const planned = work.reduce((t, x) => t + (x.mins || 0), 0);
    let doneMins = 0;
    work.forEach((t) => { const pr = P.progress(t, day, ctx.act); doneMins += pr.done ? t.mins : t.mins * (pr.got / pr.need || 0); });
    const time = $('#day-time');
    time.textContent = '';
    if (day.cap) {
      time.append(el('b', null, W.mins(planned)), ' planned of ' + W.mins(day.cap));
      if (day.spare) time.append(el('span', 'pl-spare', W.mins(day.spare) + ' spare'));
    } else time.textContent = 'Rest day';
    // How far the plan has stepped up: the share of the usual time it uses, the block length and
    // which exam takes most of the day.
    const step = $('#day-step');
    const say = stepWords(day);
    step.hidden = !say;
    step.textContent = say;
    const meter = $('#day-time-meter');
    meter.style.setProperty('--p', String(planned ? Math.min(1, doneMins / planned) : 0));
    meter.hidden = !planned;

    const back = $('#day-back');
    const gap = day.prev ? D.diff(day.prev, ctx.today) : 0;
    back.hidden = !(gap > 1);
    if (gap > 1) back.textContent = 'Welcome back. Today is worked out from where you are now, so nothing from the last ' + (gap - 1) + (gap === 2 ? ' day' : ' days') + ' has piled up.';

    const list = $('#day-tasks');
    list.textContent = '';
    day.tasks.forEach((t) => list.appendChild(P.taskRow(t, ctx, day, { onTick: refreshSoft })));

    const foot = $('#day-foot');
    foot.textContent = '';
    const left = work.filter((t) => !P.progress(t, day, ctx.act).done);
    const p = el('p', 'pl-day-say');
    if (!work.length) {
      p.textContent = day.cap ? 'Nothing is planned today: every unit is waiting on its spacing gap or its exam is over. Add a task if you want one.'
        : 'A rest day in your plan. Rest is part of revising. Add a task if you want one anyway.';
    } else if (!left.length) {
      p.textContent = "That's today done. Stop here, or add one more task.";
    } else {
      p.textContent = 'Tasks tick themselves as you mark questions done in the question bank. Tick one by hand if you did it elsewhere.';
    }
    foot.appendChild(p);
    const acts = el('div', 'pl-day-acts');
    if (!left.length || !work.length) {
      const more = el('button', 'ctl-btn', 'Add one more task');
      more.type = 'button';
      more.addEventListener('click', () => {
        const t = P.addOne(ctx);
        if (!t) { CTL().toast('Nothing to add', 'No task fits now', 'Every spec point is waiting on its gap. Try again tomorrow.', 'info'); return; }
        refreshSoft();
        CTL().toast('Task added', P.title(t, ctx), 'about ' + W.mins(t.mins), 'check');
      });
      acts.appendChild(more);
    }
    const again = el('button', 'ctl-btn pl-quiet', 'Work out today again');
    again.type = 'button';
    again.title = 'Makes today\'s list again from where you are now';
    again.addEventListener('click', () => {
      P.rebuild(ctx);
      refreshSoft();
      CTL().toast('Today worked out again', D.dayLong(ctx.today), 'From where you are now.', 'check');
    });
    acts.appendChild(again);
    foot.appendChild(acts);
  }

  function renderExams() {
    const list = $('#exam-list');
    list.textContent = '';
    const all = ctx.exams.slice();
    if (!all.length) { list.appendChild(el('li', 'pl-empty', 'No exams yet: add them under Set up.')); return; }
    all.forEach((e) => {
      const n = D.diff(ctx.today, e.date);
      const li = el('li', 'pl-exam' + (n < 0 ? ' is-past' : ''));
      li.dataset.subject = e.s;
      li.appendChild(P.countdown(e, ctx));
      const body = el('div', 'pl-exam-body');
      const head = el('p', 'pl-exam-t');
      const a = el('a', null, e.u);
      a.href = P.rel(e.unit.page || 'questions.html?s=' + e.s + '&unit=' + encodeURIComponent(e.unit.key));
      if (e.kind === 'test') head.append(a, ' ', el('span', 'pl-exam-test', e.name || 'School test'));
      else head.append(a, ' ' + P.unitName(e.unit));
      body.appendChild(head);
      const when = el('p', 'pl-exam-when');
      when.textContent = (n < 0 ? 'Taken ' : '') + D.dayShort(e.date) + (e.sess ? ', ' + W.session(e.sess) : '') + (e.custom ? (e.kind === 'test' ? ', your own test' : '') : ', ' + W.durShort(e.mins));
      body.appendChild(when);
      const pts = e.unit.pts.filter((p) => p.q);
      const got = pts.filter((p) => p.done || p.days).length;
      const bar = el('div', 'ctl-meter');
      bar.setAttribute('aria-hidden', 'true');
      bar.appendChild(el('span'));
      bar.style.setProperty('--p', String(pts.length ? got / pts.length : 0));
      body.appendChild(bar);
      const cov = el('p', 'pl-exam-cov');
      const link = el('a', null, got + ' of ' + pts.length + ' spec points practised');
      link.href = '#topics-' + encodeURIComponent(e.u);
      link.addEventListener('click', (ev) => { ev.preventDefault(); topicUnit = e.u; renderTopics(); setView('topics', true); });
      cov.appendChild(link);
      body.appendChild(cov);
      li.appendChild(body);
      list.appendChild(li);
    });
  }

  // Twelve weeks of squares, one a day, darker for more questions done: no streak to break.
  function renderActivity() {
    const act = ctx.act || {};
    const count = (d) => {
      const day = act[d] || {};
      let n = 0;
      Object.keys(day).forEach((s) => Object.keys(day[s] || {}).forEach((k) => {
        const v = day[s][k];
        if (typeof v === 'number' && v > 0 && k.charAt(0) !== '_') n += v;   // a review also counts for its spec point
      }));
      return n;
    };
    const grid = $('#act-grid');
    grid.textContent = '';
    const monday = D.add(ctx.today, -D.weekday(ctx.today));
    const start = D.add(monday, -7 * 11);
    let total = 0;
    let days = 0;
    for (let w = 0; w < 12; w++) {
      const col = el('div', 'pl-act-w');
      for (let i = 0; i < 7; i++) {
        const d = D.add(start, w * 7 + i);
        const n = d > ctx.today ? -1 : count(d);
        const sq = el('i');
        sq.dataset.l = n < 0 ? 'x' : n === 0 ? '0' : n < 5 ? '1' : n < 10 ? '2' : n < 20 ? '3' : '4';
        if (n >= 0) sq.title = D.dayShort(d) + ': ' + n + (n === 1 ? ' question' : ' questions');
        if (d === ctx.today) sq.classList.add('is-today');
        col.appendChild(sq);
        if (n > 0) { total += n; days += 1; }
      }
      grid.appendChild(col);
    }
    const sum = (from) => { let q = 0; let dd = 0; for (let i = 0; i < 7; i++) { const n = count(D.add(from, i)); if (n > 0) { q += n; dd += 1; } } return [dd, q]; };
    const now = sum(monday);
    const prev = sum(D.add(monday, -7));
    const line = $('#act-line');
    line.textContent = '';
    line.append(el('b', null, 'This week'), ' ' + now[0] + (now[0] === 1 ? ' day' : ' days') + ', ' + now[1] + (now[1] === 1 ? ' question' : ' questions'));
    line.appendChild(el('span', 'pl-act-prev', 'Last week ' + prev[0] + (prev[0] === 1 ? ' day' : ' days') + ', ' + prev[1]));
    grid.setAttribute('aria-label', 'The last 12 weeks: questions marked done on ' + days + ' days, ' + total + ' in all.');
  }

  /* ---------- Week ---------- */
  function renderWeek() {
    const days = P.week(ctx, 7);
    const list = $('#week-days');
    list.textContent = '';
    days.forEach((day) => {
      const li = el('li', 'pl-wday' + (day.cap ? '' : ' is-rest'));
      const head = el('p', 'pl-wday-h');
      head.append(el('b', null, DAYS[D.weekday(day.date)]), ' ' + D.fmt(day.date, { day: 'numeric', month: 'short' }));
      head.appendChild(el('span', 'pl-wday-m', day.cap ? W.mins(day.cap) : 'Rest'));
      li.appendChild(head);
      const ul = el('ul', 'pl-wtasks');
      day.tasks.forEach((t) => {
        const it = el('li', 'pl-wtask' + (t.type === 'exam' ? ' is-exam' : ''));
        it.dataset.subject = t.s;
        it.dataset.type = t.type;
        const a = el('a');
        a.href = P.href(t);
        a.appendChild(el('span', 'pl-tag', t.u || SUBJECTS[t.s]));
        a.appendChild(el('span', 'pl-wtask-t', t.type === 'exam' ? 'Exam' + (t.sess ? ', ' + W.session(t.sess) : '') : P.title(t, ctx).replace(/^(Due for review|Mixed practice|Timed paper|Final look before)(:)?/, (m, a1) => ({ 'Due for review': 'Review', 'Mixed practice': 'Mixed', 'Timed paper': 'Timed paper', 'Final look before': 'Final look' })[a1] + (m.endsWith(':') ? ':' : ''))));
        if (t.mins) a.appendChild(el('span', 'pl-wtask-m', W.mins(t.mins)));
        it.appendChild(a);
        ul.appendChild(it);
      });
      if (!day.tasks.length) ul.appendChild(el('li', 'pl-wnone', day.cap ? 'Free' : ''));
      li.appendChild(ul);
      list.appendChild(li);
    });
  }

  // A bar for each exam from today to the last exam: practice, then papers, then the exam.
  function renderRun() {
    const host = $('#run');
    host.textContent = '';
    const ahead = ctx.exams.filter((e) => e.date >= ctx.today);
    const fl = $('#run-forecast');
    fl.textContent = '';
    if (!ahead.length) { host.appendChild(el('p', 'pl-empty', 'No exams ahead in this plan.')); $('#ramp').hidden = true; return; }
    renderRamp(ahead);
    const end = D.add(ahead[ahead.length - 1].date, 3);
    const span = Math.max(1, D.diff(ctx.today, end));
    const at = (d) => (100 * clamp01(D.diff(ctx.today, d) / span)).toFixed(2) + '%';
    const scale = el('div', 'pl-run-scale');
    scale.setAttribute('aria-hidden', 'true');
    for (let d = D.add(ctx.today, 1); d <= end; d = D.add(d, 1)) {
      if (D.parse(d).getDate() !== 1) continue;
      const tick = el('span', 'pl-run-tick', D.fmt(d, { month: 'short' }));
      tick.style.left = at(d);
      scale.appendChild(tick);
    }
    const now = el('span', 'pl-run-tick is-now', 'Today');
    now.style.left = '0%';
    scale.appendChild(now);
    host.appendChild(scale);
    ahead.forEach((e) => {
      const row = el('div', 'pl-run-row');
      row.dataset.subject = e.s;
      const label = el('p', 'pl-run-l');
      label.append(el('b', null, e.u), el('span', null, (e.kind === 'test' ? (e.name || 'Test') + ', ' : '') + D.dayShort(e.date)));
      row.appendChild(label);
      const track = el('div', 'pl-run-track');
      const win = P.paperWindow(e, ctx);
      const papersFrom = D.add(e.date, -win) > ctx.today ? D.add(e.date, -win) : ctx.today;
      const learn = el('span', 'pl-run-learn');
      learn.style.left = '0%';
      learn.style.width = at(papersFrom);
      const papers = el('span', 'pl-run-papers');
      papers.style.left = at(papersFrom);
      papers.style.width = 'calc(' + at(e.date) + ' - ' + at(papersFrom) + ')';
      const mark = el('span', 'pl-run-exam');
      mark.style.left = at(e.date);
      track.append(learn, papers, mark);
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', e.u + ': practice until ' + D.dayShort(papersFrom) + ', then timed papers and weak spots until the exam on ' + D.dayShort(e.date) + '.');
      row.appendChild(track);
      host.appendChild(row);
    });
    const key = el('p', 'pl-run-key');
    key.setAttribute('aria-hidden', 'true');
    key.append(el('i', 'is-learn'), 'Practice', el('i', 'is-papers'), 'Papers and weak spots', el('i', 'is-exam'), 'Exam');
    host.appendChild(key);

    const f = P.forecast(ctx);
    ahead.forEach((e) => {
      const x = f.get(e.key);
      if (!x) return;
      const word = e.kind === 'test' ? 'the ' + (e.name || 'test').toLowerCase() : 'the exam';
      const li = el('li');
      li.dataset.subject = e.s;
      li.appendChild(el('b', null, e.u + (e.kind === 'test' ? ' test' : '')));
      let say;
      if (x.now >= x.total) say = 'Every spec point practised at least once. The plan now keeps them fresh and goes after weak spots.';
      else if (x.allOn) {
        const before = D.diff(x.allOn, e.date);
        say = 'At this pace every spec point is practised by ' + D.dayShort(x.allOn) + (before > 1 ? ', ' + before + ' days before ' + word + '.' : ', just before ' + word + '.');
      } else {
        say = 'At this pace about ' + x.by + ' of ' + x.total + ' spec points get practised before ' + word + '. More time each week would reach the rest; until then the plan puts the most examined first.';
      }
      li.appendChild(el('span', null, say));
      fl.appendChild(li);
    });
  }
  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  /* The study time planned each week from this one to the last exam, as columns: one series, so
     no legend; the first, the largest and the last are labelled, every column has its value on
     hover and in its accessible name, and an exam's week has a red mark under it. */
  function renderRamp(ahead) {
    const fig = $('#ramp');
    const host = $('#ramp-bars');
    host.textContent = '';
    const last = ahead[ahead.length - 1].date;
    const monday = D.add(ctx.today, -D.weekday(ctx.today));
    const weeks = [];
    for (let w = monday; w <= last && weeks.length < 60; w = D.add(w, 7)) {
      let mins = 0;
      for (let i = 0; i < 7; i++) {
        const d = D.add(w, i);
        if (d < ctx.today || d > last) continue;
        mins += Math.round(P.capacity(d, ctx).cap * P.SLACK);
      }
      const exams = ahead.filter((e) => e.date >= w && e.date <= D.add(w, 6));
      weeks.push({ w: w, mins: mins, exams: exams });
    }
    if (weeks.length < 2) { fig.hidden = true; return; }
    const max = Math.max.apply(null, weeks.map((x) => x.mins)) || 1;
    const top = weeks.reduce((b, x, i) => (x.mins > weeks[b].mins ? i : b), 0);
    const showLabel = (i) => i === 0 || i === top || i === weeks.length - 1;
    const every = weeks.length > 16 ? 4 : weeks.length > 8 ? 2 : 1;
    weeks.forEach((x, i) => {
      const col = el('div', 'pl-rb' + (i === 0 ? ' is-now' : ''));
      col.setAttribute('role', 'listitem');
      const what = (i === 0 ? 'This week' : 'Week of ' + D.fmt(x.w, { day: 'numeric', month: 'short' })) + ': about ' + W.mins(x.mins) +
        (x.exams.length ? ', ' + x.exams.map((e) => e.u + (e.kind === 'test' ? ' test' : ' exam')).join(' and ') : '');
      col.setAttribute('aria-label', what);
      col.title = what;
      const v = el('span', 'pl-rb-v', showLabel(i) ? W.mins(x.mins) : '');
      const bar = el('span', 'pl-rb-bar');
      bar.style.height = Math.max(2, Math.round(100 * x.mins / max)) + '%';
      const stage = el('span', 'pl-rb-stage');
      stage.appendChild(bar);
      col.append(v, stage);
      const mark = el('span', 'pl-rb-exam');
      mark.hidden = !x.exams.length;
      col.appendChild(mark);
      col.appendChild(el('span', 'pl-rb-w', i % every === 0 ? D.fmt(x.w, { day: 'numeric', month: 'short' }) : ''));
      host.appendChild(col);
    });
    const first = weeks[0];
    const peak = weeks[top];
    const peakExam = peak.exams[0] || ahead.find((e) => e.date >= peak.w);
    $('#ramp-say').textContent = ctx.plan.ramp === false
      ? 'The same each week: stepping up is turned off under Set up.'
      : 'About ' + W.mins(first.mins) + ' this week, building to ' + W.mins(peak.mins) + ' in the week of ' + D.fmt(peak.w, { day: 'numeric', month: 'short' }) +
        (peakExam ? ', ' + (peakExam.date <= D.add(peak.w, 6) ? 'with ' : 'just before ') + (peakExam.kind === 'test' ? 'your ' + peakExam.u + ' ' + (peakExam.name || 'test').toLowerCase() : peakExam.u) + '.' : '.');
    fig.hidden = false;
  }

  /* ---------- Topics ---------- */
  function renderTopics() {
    if (!ctx || !ctx.plan) return;
    const units = ctx.exams.map((e) => e.unit).filter((u, i, a) => a.indexOf(u) === i);
    if (!units.length) return;
    if (!topicUnit || !units.find((u) => u.code === topicUnit)) topicUnit = units[0].code;
    const tabs = $('#topic-units');
    tabs.querySelectorAll('.ctl-tab').forEach((b) => b.remove());
    units.forEach((u) => {
      const b = el('button', 'ctl-tab', u.code);
      b.type = 'button';
      b.dataset.subject = u.s;
      b.setAttribute('aria-pressed', String(u.code === topicUnit));
      b.addEventListener('click', () => { topicUnit = u.code; renderTopics(); setView('topics', true); });
      tabs.appendChild(b);
    });
    CTL().placeInk(tabs, false);
    const u = ctx.units.get(topicUnit);
    const e = ctx.exams.find((x) => x.u === topicUnit);
    const panel = $('#v-topics .pl-panel');
    panel.dataset.subject = u.s;
    $('#topics-h').textContent = u.code + ' ' + P.unitName(u);
    const pts = u.pts.filter((p) => p.q);
    const sum = $('#topics-sum');
    sum.textContent = '';
    const shaky = pts.filter((p) => p.conf === 1).length;
    const qDone = pts.reduce((t, p) => t + p.done, 0);
    const qAll = pts.reduce((t, p) => t + p.q, 0);
    [[pts.filter((p) => p.done || p.days).length + ' of ' + pts.length, ' spec points practised'], [qDone + ' of ' + qAll, ' questions done'],
      [String(shaky), shaky === 1 ? ' rated shaky' : ' rated shaky']].forEach((x) => { const s = el('span'); s.append(el('b', null, x[0]), x[1]); sum.appendChild(s); });
    if (e) { const n = D.diff(ctx.today, e.date); const s = el('span'); s.append(el('b', null, n < 0 ? 'Exam taken' : n === 0 ? 'Exam today' : n + ' days'), n > 0 ? ' to the exam' : ''); sum.appendChild(s); }

    document.querySelectorAll('#topic-sort button').forEach((b) => {
      const on = b.dataset.v === topicSort;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });

    const list = $('#topic-list');
    list.textContent = '';
    const needScore = (p) => (p.conf === 1 ? 3 : p.conf === 2 ? 1 : p.conf === 3 ? 0.3 : 1.5) * (1.2 - p.done / p.q) * (0.3 + (u.papers ? p.y / u.papers : 0)) + 0.3 * p.later;
    if (topicSort === 'spec') {
      u.topics.forEach((name, ti) => {
        const mine = pts.filter((p) => p.ti === ti);
        if (!mine.length) return;
        const box = el('section', 'pl-topic');
        const h = el('h3', 'pl-topic-h', name);
        const got = mine.filter((p) => p.done || p.days).length;
        h.appendChild(el('span', 'pl-topic-n', got + ' of ' + mine.length));
        box.appendChild(h);
        const ul = el('ul', 'pl-pts');
        mine.forEach((p) => ul.appendChild(pointRow(u, p)));
        box.appendChild(ul);
        list.appendChild(box);
      });
    } else {
      const sorted = pts.slice().sort(topicSort === 'exam' ? (a, b) => b.y - a.y || b.q - a.q || a.order - b.order : (a, b) => needScore(b) - needScore(a) || a.order - b.order);
      const ul = el('ul', 'pl-pts is-flat');
      sorted.forEach((p) => ul.appendChild(pointRow(u, p)));
      list.appendChild(ul);
    }
  }
  function pointRow(u, p) {
    const li = el('li', 'pl-pt' + (p.done || p.days ? ' is-started' : '') + (p.done >= p.q ? ' is-full' : ''));
    const a = el('a', 'pl-pt-name');
    a.href = P.rel('questions.html?s=' + u.s + '&code=' + encodeURIComponent(p.c));
    a.append(el('span', 'pl-pt-code', p.c), el('span', 'pl-pt-text', p.n));
    li.appendChild(a);
    const done = el('div', 'pl-pt-done');
    const bar = el('div', 'ctl-meter');
    bar.setAttribute('aria-hidden', 'true');
    bar.appendChild(el('span'));
    bar.style.setProperty('--p', String(p.q ? p.done / p.q : 0));
    done.append(el('span', 'pl-pt-dn', p.done + ' / ' + p.q), bar);
    li.appendChild(done);
    const exam = el('span', 'pl-pt-exam', u.papers ? p.y + ' / ' + u.papers + ' papers' : '');
    exam.title = 'Examined in ' + p.y + ' of the ' + u.papers + ' ' + u.code + ' papers in the bank';
    li.appendChild(exam);
    const seg = el('div', 'ctl-seg pl-conf');
    seg.setAttribute('role', 'radiogroup');
    seg.setAttribute('aria-label', 'How sure you feel about ' + p.c);
    [1, 2, 3].forEach((v) => {
      const b = el('button', null, P.CONF[v]);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.v = String(v);
      b.dataset.k = 'conf:' + p.c + ':' + v;
      b.setAttribute('aria-checked', String(p.conf === v));
      b.tabIndex = p.conf === v || (!p.conf && v === 1) ? 0 : -1;
      b.addEventListener('click', () => {
        const next = p.conf === v ? 0 : v;
        p.conf = next;
        P.setConf(u.s, p.c, next);
        seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(Number(x.dataset.v) === next)));
        if (topicSort === 'need') keepFocus(renderTopics);
        else {
          const shaky = u.pts.filter((x) => x.q && x.conf === 1).length;
          const span = $('#topics-sum span:nth-child(3) b');
          if (span) span.textContent = String(shaky);
        }
      });
      b.addEventListener('keydown', (ev) => {
        const step = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        ev.preventDefault();
        const all = Array.from(seg.querySelectorAll('button'));
        const n = all[(all.indexOf(b) + step + all.length) % all.length];
        n.focus();
        n.click();
      });
      seg.appendChild(b);
    });
    li.appendChild(seg);
    return li;
  }

  /* ---------- Set up ---------- */
  function renderSetup() {
    const tabs = $('#setup-subjects');
    if (!tabs.querySelector('.ctl-tab')) {
      ORDER.forEach((s) => {
        const b = el('button', 'ctl-tab', SUBJECTS[s]);
        b.type = 'button';
        b.dataset.s = s;
        b.dataset.subject = s;
        b.addEventListener('click', () => { setup.subject = s; renderSetupUnits(); });
        tabs.appendChild(b);
      });
    }
    renderSetupUnits();
    renderWeekSetup();
    renderTests();
    const at = $('#setup-at');
    if (!at.options.length) {
      at.appendChild(new Option('No set time', ''));
      for (let h = 5; h <= 22; h++) ['00', '30'].forEach((m) => { const v = String(h).padStart(2, '0') + ':' + m; at.appendChild(new Option(v, v)); });
    }
    at.value = setup.at;
    const has = ctx && ctx.plan;
    $('#setup-save').textContent = has ? 'Save the plan' : 'Make my plan';
    $('#cal').hidden = !has;
    $('#drop').hidden = !has;
  }
  function renderSetupUnits() {
    document.querySelectorAll('#setup-subjects .ctl-tab').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === setup.subject)));
    CTL().placeInk($('#setup-subjects'), false);
    const list = $('#setup-units');
    list.textContent = '';
    list.dataset.subject = setup.subject;
    const note = $('#setup-note');
    if (note) {
      note.textContent = setup.subject === 'cs' || setup.subject === 'it'
        ? 'Tick each paper you are sitting and give its date. Cambridge sets its dates by region, so take them from your own exam timetable.'
        : setup.subject === 'it-edexcel'
        ? 'Tick each unit you are sitting and give its date, from your own exam timetable.'
        : 'Tick each unit you are sitting and pick its exam series. The dates are from Pearson\'s final timetables.';
    }
    unitsOf(setup.subject).forEach((u) => {
      const li = el('li', 'pl-unit');
      const chosen = setup.exams.get(u.code);
      li.classList.toggle('is-on', !!chosen);
      const id = 'su-' + u.code;
      const lab = el('label', 'pl-unit-l');
      lab.htmlFor = id;
      const box = el('input', 'ctl-check');
      box.type = 'checkbox';
      box.id = id;
      box.checked = !!chosen;
      const text = el('span', 'pl-unit-t');
      text.append(el('b', null, u.code), el('span', null, u.label));
      lab.append(box, text);
      li.appendChild(lab);
      const options = seriesOf(u.code);
      const seg = el('div', 'ctl-seg pl-series');
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', 'Exam series for ' + u.code);
      const pick = (series, date) => {
        setup.exams.set(u.code, { s: u.s, u: u.code, series: series || undefined, date: date || undefined });
        keepFocus(() => { renderSetupUnits(); paintChosen(); });
      };
      options.forEach(([k, t]) => {
        const b = el('button');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(!!chosen && chosen.series === k));
        b.dataset.k = 'ser:' + u.code + ':' + k;
        b.append(el('span', 'pl-series-t', seriesLabel(k)), el('span', 'pl-series-d', D.dayShort(t[0]) + ', ' + W.session(t[1])));
        b.addEventListener('click', () => pick(k));
        seg.appendChild(b);
      });
      const other = el('button');
      other.type = 'button';
      other.setAttribute('role', 'radio');
      other.setAttribute('aria-checked', String(!!chosen && !!chosen.date));
      other.dataset.k = 'ser:' + u.code + ':other';
      // A unit with no dates in data/exams.json (Computer Science, Cambridge's): the student's own date.
      other.append(el('span', 'pl-series-t', options.length ? 'Another date' : 'Your exam date'), el('span', 'pl-series-d', chosen && chosen.date ? D.dayShort(chosen.date) : options.length ? 'a resit or later series' : 'from your timetable'));
      other.addEventListener('click', () => pick(null, (chosen && chosen.date) || D.add(D.today(), 60)));
      seg.appendChild(other);
      box.addEventListener('change', () => {
        if (box.checked) pick(options.length ? options[0][0] : null, options.length ? null : D.add(D.today(), 60));
        else {
          setup.exams.delete(u.code);
          setup.tests = setup.tests.filter((x) => x.u !== u.code);
          keepFocus(() => { renderSetupUnits(); paintChosen(); });
        }
      });
      if (chosen) {
        li.appendChild(seg);
        if (chosen.date) {
          const dl = el('label', 'pl-date');
          dl.appendChild(el('span', null, 'Exam date'));
          const inp = el('input', 'ctl-field');
          inp.type = 'date';
          inp.min = D.today();
          inp.value = chosen.date;
          inp.addEventListener('change', () => { if (inp.value) { chosen.date = inp.value; paintChosen(); seg.querySelector('[aria-checked="true"] .pl-series-d').textContent = D.dayShort(inp.value); } });
          dl.appendChild(inp);
          li.appendChild(dl);
        }
      }
      list.appendChild(li);
    });
    paintChosen();
    renderTests();
  }
  function paintChosen() {
    const box = $('#setup-chosen');
    box.textContent = '';
    const all = Array.from(setup.exams.values()).map((x) => {
      const t = P.examDate(x, ex);
      return { x: x, date: t ? t[0] : x.date };
    }).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    if (!all.length) { box.textContent = 'No exams picked yet.'; return; }
    box.appendChild(el('span', 'pl-chosen-k', all.length + (all.length === 1 ? ' exam' : ' exams') + ':'));
    all.forEach((y) => {
      const b = el('button', 'pl-chosen-x');
      b.type = 'button';
      b.dataset.subject = y.x.s;
      b.title = 'Show ' + SUBJECTS[y.x.s];
      b.append(el('b', null, y.x.u), ' ' + (y.date ? D.dayShort(y.date) : ''));
      b.addEventListener('click', () => { setup.subject = y.x.s; renderSetupUnits(); });
      box.appendChild(b);
    });
  }
  // A row of choice squares (one at a time), drawn again on each change.
  function radios(host, options, value, onPick) {
    host.textContent = '';
    options.forEach(([m, label]) => {
      const b = el('button', null, label);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.k = host.id + ':' + m;
      b.setAttribute('aria-checked', String(value === m));
      b.tabIndex = value === m || (!options.some((o) => o[0] === value) && m === options[1][0]) ? 0 : -1;
      b.addEventListener('click', () => onPick(m));
      b.addEventListener('keydown', (e) => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const i = options.findIndex((o) => o[0] === m);
        const next = options[(i + step + options.length) % options.length][0];
        onPick(next);
        const nb = Array.from(host.children).find((x) => x.getAttribute('aria-checked') === 'true');
        if (nb) nb.focus();
      });
      host.appendChild(b);
    });
  }
  // The weekend (asked first, Friday and Saturday to start with), the time on school days and on
  // weekend days, the step up, and any day set apart.
  function renderWeekSetup() {
    const wk = $('#setup-weekend');
    wk.textContent = '';
    DAYS.forEach((d, i) => {
      const b = el('button', null, d);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(setup.weekend.has(i)));
      b.setAttribute('aria-label', DAYS_LONG[i] + (setup.weekend.has(i) ? ', weekend' : ''));
      b.addEventListener('click', () => {
        if (setup.weekend.has(i)) setup.weekend.delete(i); else setup.weekend.add(i);
        delete setup.over[i];
        renderWeekSetup();
        wk.children[i].focus();
      });
      wk.appendChild(b);
    });
    radios($('#setup-school'), SCHOOL, setup.school, (m) => { setup.school = m; keepFocus(renderWeekSetup); });
    radios($('#setup-wkend'), WKEND, setup.wkend, (m) => { setup.wkend = m; keepFocus(renderWeekSetup); });
    $('#setup-ramp').checked = setup.ramp;
    const per = $('#setup-perday');
    per.textContent = '';
    DAYS_LONG.forEach((d, i) => {
      const row = el('label', 'pl-perday-row');
      row.appendChild(el('span', null, d + (setup.weekend.has(i) ? ' (weekend)' : '')));
      const sel = el('select', 'ctl-select');
      sel.id = 'pd-' + i;
      const now = minsOf(i);
      const opts = PER_DAY.indexOf(now) < 0 ? PER_DAY.concat([now]).sort((a, b) => a - b) : PER_DAY;
      opts.forEach((m) => sel.appendChild(new Option(m ? W.mins(m) : 'No study', String(m))));
      sel.value = String(now);
      sel.addEventListener('change', () => {
        const v = Number(sel.value);
        const usual = setup.weekend.has(i) ? setup.wkend : setup.school;
        if (v === usual) delete setup.over[i]; else setup.over[i] = v;
        keepFocus(renderWeekSetup);
        $('#setup-each').open = true;
      });
      row.appendChild(sel);
      per.appendChild(row);
    });
    if (Object.keys(setup.over).length) $('#setup-each').open = true;
  }

  // The student's own tests: a unit already ticked, a date, a name.
  function renderTests() {
    const units = Array.from(setup.exams.values());
    const sel = $('#test-u');
    const was = sel.value;
    sel.textContent = '';
    units.forEach((x) => sel.appendChild(new Option(x.u + ' ' + (unitByCode(x.u) || {}).label, x.u)));
    if (was && units.some((x) => x.u === was)) sel.value = was;
    const none = !units.length;
    sel.disabled = none;
    $('#test-date').disabled = none;
    $('#test-name').disabled = none;
    $('#test-add').disabled = none;
    if (none) sel.appendChild(new Option('Tick a unit first', ''));
    $('#test-date').min = D.today();
    const list = $('#setup-tests');
    list.textContent = '';
    setup.tests.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => {
      const li = el('li', 'pl-test');
      li.dataset.subject = t.s;
      const what = el('p', 'pl-test-t');
      what.append(el('b', null, t.u), ' ' + t.name, el('span', null, D.dayShort(t.date)));
      li.appendChild(what);
      const x = el('button', 'ctl-btn pl-test-x', 'Remove');
      x.type = 'button';
      x.setAttribute('aria-label', 'Remove ' + t.name + ' on ' + D.dayShort(t.date));
      x.addEventListener('click', () => { setup.tests = setup.tests.filter((y) => y !== t); renderTests(); $('#test-u').focus(); });
      li.appendChild(x);
      list.appendChild(li);
    });
  }
  function addTest() {
    const msg = $('#setup-msg');
    msg.textContent = '';
    const u = $('#test-u').value;
    const date = $('#test-date').value;
    const name = ($('#test-name').value || '').trim() || 'School mock';
    const x = setup.exams.get(u);
    if (!x) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < D.today()) { msg.textContent = 'Pick the test\'s date (today or later).'; $('#test-date').focus(); return; }
    if (setup.tests.length >= 12) { msg.textContent = 'Twelve tests is the most a plan holds.'; return; }
    setup.tests.push({ s: x.s, u: u, date: date, name: name.slice(0, 40) });
    $('#test-date').value = '';
    $('#test-name').value = '';
    renderTests();
  }

  function saveSetup(e) {
    e.preventDefault();
    const msg = $('#setup-msg');
    msg.textContent = '';
    setup.at = $('#setup-at').value;
    setup.ramp = $('#setup-ramp').checked;
    const mins = allMins();
    if (!setup.exams.size) { msg.textContent = 'Tick at least one exam first.'; return; }
    if (!mins.some((m) => m > 0)) { msg.textContent = 'Give at least one day some study time.'; return; }
    const old = P.get();
    const over = {};
    Object.keys(setup.over).forEach((k) => { over[k] = setup.over[k]; });
    const plan = {
      exams: Array.from(setup.exams.values()).map((x) => (x.date ? { s: x.s, u: x.u, date: x.date } : { s: x.s, u: x.u, series: x.series })),
      tests: setup.tests.filter((t) => setup.exams.has(t.u)).map((t) => ({ s: t.s, u: t.u, date: t.date, name: t.name })),
      weekend: Array.from(setup.weekend).sort(),
      school: setup.school,
      wkend: setup.wkend,
      over: over,
      mins: mins,
      ramp: setup.ramp,
      at: setup.at,
      made: old && old.made ? old.made : D.today()
    };
    P.save(plan);
    const n = plan.exams.length + plan.tests.length;
    CTL().toast(old ? 'Plan saved' : 'Plan made', plan.exams.length + (plan.exams.length === 1 ? ' exam' : ' exams') + (plan.tests.length ? ' and ' + plan.tests.length + (plan.tests.length === 1 ? ' test' : ' tests') : ''), n ? 'Today\'s list is ready.' : '', 'check');
    refresh().then(() => { setView('today', true); window.scrollTo({ top: 0 }); });
  }
  function fillSetupFromPlan() {
    const plan = P.get();
    setup.exams = new Map();
    setup.tests = [];
    if (plan) {
      // A unit that no longer exists (IT was Edexcel's WIT units before it became Cambridge 9626) is
      // left out, so an old plan does not show a unit with no name.
      const known = (u) => !ctx || !ctx.units || ctx.units.has(u);
      plan.exams.forEach((x) => { if (known(x.u)) setup.exams.set(x.u, Object.assign({}, x)); });
      setup.tests = (Array.isArray(plan.tests) ? plan.tests : []).filter((t) => known(t.u)).map((t) => Object.assign({}, t));
      const mins = plan.mins.slice(0, 7);
      setup.weekend = new Set(Array.isArray(plan.weekend) ? plan.weekend : WEEKEND);
      // A plan saved before the weekend question: its usual times from its days.
      const usual = (days) => { const c = {}; days.forEach((i) => { c[mins[i]] = (c[mins[i]] || 0) + 1; }); return Number(Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 0); };
      setup.school = plan.school != null ? plan.school : usual([0, 1, 2, 3, 4, 5, 6].filter((i) => !setup.weekend.has(i)));
      setup.wkend = plan.wkend != null ? plan.wkend : usual(Array.from(setup.weekend));
      setup.over = {};
      mins.forEach((m, i) => { if (m !== (setup.weekend.has(i) ? setup.wkend : setup.school)) setup.over[i] = m; });
      setup.ramp = plan.ramp !== false;
      setup.at = plan.at || '';
      if (plan.exams[0]) setup.subject = plan.exams[0].s;
    }
    const add = addPending;
    const u = add && unitByCode(add);
    if (u) {
      setup.subject = u.s;
      if (!setup.exams.has(u.code)) {
        const o = seriesOf(u.code);
        setup.exams.set(u.code, o.length ? { s: u.s, u: u.code, series: o[0][0] } : { s: u.s, u: u.code, date: D.add(D.today(), 60) });
      }
    }
  }

  /* ---------- The calendar file (.ics) ----------
     Each exam as an all-day event (start times differ by country), and the study times as one
     weekly event per study day from its next date until the last exam. */
  function calendar() {
    const plan = ctx.plan;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const day = (s) => s.replace(/-/g, '');
    const esc = (t) => String(t).replace(/[\\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IAL Prep//Study planner//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:IAL exams and revision'];
    const ahead = ctx.exams.filter((e) => e.date >= ctx.today);
    ahead.forEach((e) => {
      const test = e.kind === 'test';
      lines.push('BEGIN:VEVENT', 'UID:' + (test ? 'test-' : 'exam-') + e.u + '-' + day(e.date) + '@ialprep.com', 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + day(e.date), 'DTEND;VALUE=DATE:' + day(D.add(e.date, 1)),
        'SUMMARY:' + esc(test ? e.u + ' ' + (e.name || 'school test') : e.u + ' exam' + (e.sess ? ' (' + W.session(e.sess) + ', ' + W.durShort(e.mins) + ')' : '')),
        'DESCRIPTION:' + esc(SUBJECTS[e.s] + ' ' + P.unitLabel(ctx, e.u) + (test ? '. Your own test, added in the IAL Prep planner.' : '. Check the start time with your exam centre.')),
        'END:VEVENT');
    });
    if (plan.at && ahead.length) {
      const until = day(ahead[ahead.length - 1].date) + 'T235959';
      const BY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
      plan.mins.forEach((m, i) => {
        if (!(m > 0)) return;
        let first = ctx.today;
        while (D.weekday(first) !== i) first = D.add(first, 1);
        if (first > ahead[ahead.length - 1].date) return;   // no such day before the last exam
        lines.push('BEGIN:VEVENT', 'UID:study-' + BY[i] + '-' + day(plan.made || ctx.today) + '@ialprep.com', 'DTSTAMP:' + stamp,
          'DTSTART:' + day(first) + 'T' + plan.at.replace(':', '') + '00', 'DURATION:PT' + m + 'M',
          'RRULE:FREQ=WEEKLY;BYDAY=' + BY[i] + ';UNTIL=' + until,
          'SUMMARY:Revision (IAL Prep planner)', 'DESCRIPTION:' + esc("Today's list: https://ialprep.com/planner"),
          'END:VEVENT');
      });
    }
    lines.push('END:VCALENDAR');
    // Lines over 75 octets are folded, as the format asks.
    const text = lines.map((l) => { let out = ''; while (l.length > 74) { out += l.slice(0, 74) + '\r\n '; l = l.slice(74); } return out + l; }).join('\r\n') + '\r\n';
    const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ial-exams-and-revision.ics';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    CTL().toast('Calendar file saved', 'ial-exams-and-revision.ics', 'Open it to add the events to your calendar.', 'down');
  }

  let dropArmed = 0;
  function drop() {
    const b = $('#drop-go');
    if (!dropArmed) {
      b.textContent = 'Remove it: your ticks stay';
      b.classList.add('ctl-btn-solid');
      dropArmed = setTimeout(() => { dropArmed = 0; b.textContent = 'Remove this plan'; b.classList.remove('ctl-btn-solid'); }, 4000);
      return;
    }
    clearTimeout(dropArmed);
    dropArmed = 0;
    P.clear();
    CTL().toast('Plan removed', 'Start again whenever you like', '', 'check');
    b.textContent = 'Remove this plan';
    b.classList.remove('ctl-btn-solid');
    refresh();
  }

  /* ---------- Drawing it all ---------- */
  function renderAll() {
    renderLede();
    const has = ctx && ctx.plan;
    $('#pl-tabs-row').hidden = !has;
    $('#pl-status').hidden = true;
    if (has) {
      renderToday();
      renderExams();
      renderActivity();
      renderWeek();
      renderRun();
      renderTopics();
    }
    renderSetup();
  }
  // After a tick or an added task: today and the line under the title.
  function refreshSoft() {
    ctx.act = P.activity();
    keepFocus(() => { renderLede(); renderToday(); renderActivity(); });
  }
  function refresh() {
    return Promise.all([P.exams(), P.load()]).then((res) => {
      ex = res[0];
      ctx = res[1];
      fillSetupFromPlan();
      renderAll();
      setView(ctx.plan ? (addPending ? 'setup' : readHash()) : 'setup', false);
      // ?add= ticks its unit once; then it leaves the address, so a later redraw does not do it again.
      if (addPending) {
        addPending = null;
        try { const u = new URL(location.href); u.searchParams.delete('add'); history.replaceState(null, '', u.href); } catch (e) { /* address stays */ }
      }
    }).catch(() => {
      const st = $('#pl-status');
      st.hidden = false;
      st.textContent = 'The planner could not load its data. Check your connection and reload the page.';
    });
  }

  function start() {
    wireTabs();
    $('#setup').addEventListener('submit', saveSetup);
    $('#setup-at').addEventListener('change', (e) => { setup.at = e.target.value; });
    $('#setup-ramp').addEventListener('change', (e) => { setup.ramp = e.target.checked; });
    $('#test-add').addEventListener('click', addTest);
    $('#test-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addTest(); } });
    $('#cal-get').addEventListener('click', calendar);
    $('#drop-go').addEventListener('click', drop);
    const sorts = Array.from(document.querySelectorAll('#topic-sort button'));
    sorts.forEach((b, i) => {
      b.addEventListener('click', () => { topicSort = b.dataset.v; renderTopics(); });
      b.addEventListener('keydown', (e) => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const n = sorts[(i + step + sorts.length) % sorts.length];
        topicSort = n.dataset.v;
        renderTopics();
        n.focus();
      });
    });
    // Back on the page on another day (a tab left open overnight): work it out again.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.plan && ctx.today !== D.today()) refresh(); });
    // Marks made in another tab (the question bank) tick tasks here.
    window.addEventListener('storage', (e) => {
      if (!ctx || !ctx.plan || !e.key) return;
      if (e.key === 'ialqb_activity' || e.key === 'ialqb_plan_day') refreshSoft();
      else if (/^ialqb_(tb_done_|review_|plan$)/.test(e.key)) refresh();
    });
    // Coming back to the page from the browser's history: work it out again.
    window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
