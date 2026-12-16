/* IAL Prep — the study planner's engine, window.IALQB_PLAN. Used by the planner page (planner.html,
   js/planner.js), the home page's "Today's plan" panel, the question bank's plan strip and the unit
   pages. Load with defer, after js/control.js.

   What it does. A student says which exams they are sitting and how long they can study on each
   day of the week. Each day the planner works out a short list from where they are now (no fixed
   timetable that goes stale after one missed day): questions due for review, new spec points in
   specification order, mixed practice of points met before once enough days have passed since
   (the gap grows with the time left to the exam), timed papers in the last weeks, a final look the
   day before. Weak spots (rated Shaky, marked Review later, little done) and the points examined
   most often come first as the exam nears. The day is planned to 85% of the time given, so a
   little is always spare. Questions marked done in the question bank tick a task off by
   themselves; anything else can be ticked by hand.

   Storage (localStorage, so "Save a copy" in Settings keeps it):
     ialqb_plan       { v: 1, exams: [{ s, u: 'WPH14', series: 'Jan2027' } or { s, u, date }],
                        tests: [{ s, u, date, name }]  the student's own tests (a school mock),
                        weekend: [4, 5] (Monday is 0; Friday and Saturday to start with),
                        school, wkend: usual minutes on a school day and a weekend day,
                        over: { day: minutes } for days set apart, mins: [Mon..Sun minutes] (the
                        result), ramp: false to keep the time the same every week,
                        at: 'HH:MM' or '', made: 'YYYY-MM-DD' }
     ialqb_plan_conf  { 'physics|S25': 1 | 2 | 3 }  how sure the student feels: Shaky, OK, Solid
     ialqb_plan_day   { date, sig, tasks: [...], ticked: [task ids], prev: date of the day before }
                      today's list, worked out once a day (or when the plan changes) and kept, so it
                      does not shuffle while the student works through it
     ialqb_activity   { 'YYYY-MM-DD': { physics: { S25: 3, _r: 2, _m: ['WPH14'], _p: ['WPH14_Jan2024'] } } }
                      questions marked done per spec point (_r reviews), mocks finished (_m) and past
                      papers ticked (_p) each day; written by js/topicbank.js and js/papers.js
   Data: data/exams.json (tools/build-exams.py, Pearson's timetables) and data/plan-<subject>.json
   (tools/build-plan-data.py, every unit's spec points, question ids and how often each is examined).

   IT and Computer Science are planned the same way with three differences, all from their data: a
   unit has no page of its own (page: null), so its links go to the notes and the question bank; it
   says how long its paper is (dur), because both are Cambridge's and have no dates in
   data/exams.json, so the student gives each paper's date; and their units are Papers 1 to 4
   (word: 'Paper', codes 9618/1 to 9618/4 and 9626/1 to 9626/4). Neither has a mock paper maker, so a
   timed paper is one of the past papers. */
(function () {
  'use strict';

  const src = document.currentScript && document.currentScript.src;
  const ROOT = src ? new URL('../', src) : new URL('./', location.href);
  // IT has two boards, kept as two subjects: Cambridge 9626 ('it') and Edexcel ('it-edexcel').
  const SUBJECTS = { physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology', maths: 'Maths', it: 'Cambridge IT', 'it-edexcel': 'Edexcel IT', cs: 'Computer Science' };
  const NO_MOCK = { it: true, 'it-edexcel': true, cs: true };   // no mock paper maker: a timed paper is a past paper
  const K = { plan: 'ialqb_plan', conf: 'ialqb_plan_conf', day: 'ialqb_plan_day', act: 'ialqb_activity' };
  const SLACK = 0.85;       // share of the day's time that gets planned
  const BLOCK = 25;         // minutes in a practice block
  const REVIEW_MIN = 3;     // minutes per question due for review
  const CONF = ['', 'Shaky', 'OK', 'Solid'];

  /* ---------- Storage and dates ---------- */
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const pad = (n) => String(n).padStart(2, '0');
  const ds = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  // Noon, so a change of clocks never moves a date.
  const parse = (s) => { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ds(d); };
  const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);   // days from a to b
  const todayStr = () => ds(new Date());
  const weekday = (s) => (parse(s).getDay() + 6) % 7;                // 0 = Monday
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const enc = encodeURIComponent;

  const fmt = (s, o) => parse(s).toLocaleDateString('en-GB', o);
  const dayLong = (s) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long' });
  const dayShort = (s) => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
  const dateFull = (s) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const sessionWord = (x) => (x === 'AM' ? 'morning' : x === 'PM' ? 'afternoon' : '');
  const durWords = (m) => { const h = Math.floor(m / 60); const r = m % 60; return (h ? h + (h === 1 ? ' hour' : ' hours') : '') + (h && r ? ' ' : '') + (r ? r + ' minutes' : ''); };
  const durShort = (m) => { const h = Math.floor(m / 60); const r = m % 60; return (h ? h + 'h' : '') + (h && r ? ' ' : '') + (r ? r + 'm' : ''); };
  const minsWords = (m) => (m >= 60 ? durShort(m) : m + ' min');
  // "in 62 days", "tomorrow", "today"
  const untilWords = (n) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days');

  /* ---------- Data ---------- */
  const cache = {};
  function getJson(path) {
    if (!cache[path]) {
      cache[path] = fetch(new URL(path, ROOT).href, { cache: 'no-cache' }).then((r) => {
        if (!r.ok) throw new Error(path + ' ' + r.status);
        return r.json();
      });
      cache[path].catch(() => { delete cache[path]; });
    }
    return cache[path];
  }
  const exams = () => getJson('data/exams.json');
  const subjectData = (s) => getJson('data/plan-' + s + '.json');

  const getPlan = () => {
    const p = read(K.plan, null);
    return p && Array.isArray(p.exams) && Array.isArray(p.mins) ? p : null;
  };
  function savePlan(p) {
    p.v = 1;
    if (!p.made) p.made = todayStr();
    write(K.plan, p);
    try { window.dispatchEvent(new CustomEvent('ialqb:plan')); } catch (e) { /* old browser */ }
  }
  function clearPlan() { write(K.plan, null); write(K.day, null); changed(); }
  const getConf = () => read(K.conf, {});
  function setConf(s, c, v) {
    const all = getConf();
    if (v) all[s + '|' + c] = v; else delete all[s + '|' + c];
    write(K.conf, all);
  }
  const activity = () => read(K.act, {});

  // The date of one exam: the timetable's for its series, or the student's own date.
  function examDate(x, ex) {
    if (x.date) return [x.date, '', 0];
    const t = ex && ex.units && ex.units[x.u] && ex.units[x.u][x.series];
    return t || null;
  }

  /* Everything a day's plan is worked out from: the plan, its exams with their dates, each unit's
     spec points with how much is done, and the review queues. Resolves with { plan: null } when
     there is no plan yet. */
  function load() {
    const plan = getPlan();
    if (!plan) return Promise.resolve({ plan: null });
    const subjects = Array.from(new Set(plan.exams.map((x) => x.s).filter((s) => SUBJECTS[s])));
    return Promise.all([exams()].concat(subjects.map(subjectData))).then((res) => {
      const ex = res[0];
      const units = new Map();
      const today = todayStr();
      const conf = getConf();
      const act = activity();
      // When each spec point was last practised, and on how many days.
      const last = {};
      const days = {};
      Object.keys(act).sort().forEach((d) => {
        const day = act[d] || {};
        Object.keys(day).forEach((s) => {
          const per = day[s] || {};
          Object.keys(per).forEach((c) => {
            if (c.charAt(0) === '_' || !(per[c] > 0)) return;
            last[s + '|' + c] = d;
            days[s + '|' + c] = (days[s + '|' + c] || 0) + 1;
          });
        });
      });
      const due = {};
      subjects.forEach((s, i) => {
        const data = res[i + 1];
        const done = new Set(read('ialqb_tb_done_' + s, []));
        const later = new Set(read('ialqb_tb_later_' + s, []));
        const queue = read('ialqb_review_' + s, {});
        const dueIds = new Set(Object.keys(queue).filter((id) => queue[id] && String(queue[id].due) <= today));
        due[s] = {
          today: dueIds.size,
          dates: Object.keys(queue).map((id) => queue[id] && String(queue[id].due)).filter(Boolean)
        };
        (data.units || []).forEach((u) => {
          let order = 0;
          const pts = [];
          u.topics.forEach((t, ti) => t.pts.forEach((p) => {
            const ids = String(p.ids || '').split(' ').filter(Boolean).map((id) => (/^(?:W|CS9)/.test(id) ? id : u.code + '_' + id));
            const aiIds = String(p.ai || '').split(' ').filter(Boolean);
            const key = s + '|' + p.c;
            pts.push({
              c: p.c, n: p.n, notes: p.notes, q: p.q, mk: p.mk, y: p.y, a: p.a, topic: t.n, ti: ti, order: order++, ids: ids,
              done: ids.filter((id) => done.has(id)).length,
              left: ids.filter((id) => !done.has(id)).length + aiIds.filter((id) => !done.has(id)).length,
              later: ids.filter((id) => later.has(id)).length,
              due: ids.filter((id) => dueIds.has(id)).length,
              conf: conf[key] || 0,
              last: last[key] || null,
              days: days[key] || 0
            });
          }));
          units.set(u.code, { s: s, code: u.code, key: u.key, name: u.name, page: u.page, word: u.word || 'Unit', dur: u.dur || 0, papers: u.papers, topics: u.topics.map((t) => t.n), pts: pts });
        });
      });
      const list = plan.exams.map((x) => {
        const unit = units.get(x.u);
        const t = examDate(x, ex);
        if (!unit || !t || !/^\d{4}-\d{2}-\d{2}$/.test(String(t[0]))) return null;
        return { kind: 'exam', key: x.u + ':' + t[0], s: x.s, u: x.u, series: x.series || '', custom: !!x.date, date: t[0], sess: t[1], mins: t[2] || unit.dur || 90, unit: unit };
      }).filter(Boolean);
      // The student's own tests (a school mock, a class test): worked towards like an exam, on a
      // smaller scale, as long as the unit is in the plan.
      (Array.isArray(plan.tests) ? plan.tests : []).forEach((x) => {
        const unit = units.get(x.u);
        if (!unit || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.date))) return;
        const real = list.find((e) => e.u === x.u);
        list.push({ kind: 'test', key: x.u + ':' + x.date + ':test', name: String(x.name || 'School test').slice(0, 40), s: x.s, u: x.u, series: '', custom: true, date: x.date, sess: '', mins: real ? real.mins : 60, unit: unit });
      });
      list.sort((a, b) => a.date.localeCompare(b.date) || a.u.localeCompare(b.u));
      return { plan: plan, ex: ex, units: units, exams: list, due: due, act: act, today: today, pd: new Map() };
    });
  }

  /* ---------- Working out a day ----------
     sim is the state the day is planned from: the real one for today, a projected one for the days
     after (as if each day's plan were done). */
  function makeSim(ctx) {
    const pt = new Map();
    // A point counts as practised once any of its questions is done, even before the planner's
    // log began (the same rule as the exam list and the unit pages).
    ctx.units.forEach((u) => u.pts.forEach((p) => pt.set(u.s + '|' + p.c, { done: p.done, last: p.last, days: p.days || (p.done > 0 ? 1 : 0), left: p.left })));
    return {
      pt: (s, c) => pt.get(s + '|' + c) || { done: 0, last: null, days: 0, left: 0 },
      // Questions due for review on a day: today's real count, then those whose day it is.
      due(s, date) {
        const d = ctx.due[s];
        if (!d) return 0;
        if (date <= ctx.today) return d.today;
        return d.dates.filter((x) => x === date).length;
      }
    };
  }

  // Minutes a question on this spec point takes to do and mark: its marks at a little over exam pace.
  const perQ = (p) => clamp((p.q ? p.mk / p.q : 3) * 1.4, 1.5, 12);
  const shareOf = (p, st) => (p.q ? st.done / p.q : 1);
  const examinedShare = (p, u) => (u.papers ? p.y / u.papers : 0);

  // How much a spec point needs practice now: examined often, rated Shaky, marked Review later,
  // little done; less if practised in the last day or two.
  function need(p, u, st, date) {
    const conf = p.conf === 1 ? 2 : p.conf === 2 ? 1 : p.conf === 3 ? 0.35 : 1.2;
    let practice = st.days === 0 ? 1.6 : (1 - shareOf(p, st)) * 0.8 + 0.4 + Math.min(0.9, 0.3 * p.later) + (p.due ? 0.5 : 0);
    if (st.last && diff(st.last, date) <= 1) practice *= 0.3;
    return (0.25 + examinedShare(p, u)) * conf * practice;
  }

  // The last weeks before an exam are for timed papers and weak spots: about a third of the time
  // from making the plan to the exam, from 5 to 21 days (3 to 7 before a school test).
  function paperWindow(e, ctx) {
    const start = ctx.plan.made && ctx.plan.made < e.date ? ctx.plan.made : ctx.today;
    const span = Math.round(diff(start, e.date) * 0.3);
    return e.kind === 'test' ? clamp(span, 3, 7) : clamp(span, 5, 21);
  }

  /* ---------- Stepping up as the exams come closer ----------
     The time given each day is what the student can usually do. Months out the plan uses part of
     it (60% ten weeks or more before the next exam or test), all of it three weeks out, and up to
     a fifth more in the last fortnight. Blocks grow from 20 minutes to 45, and the nearest exam
     takes more of each day. The step up can be turned off (plan.ramp === false). */
  function nextAhead(ctx, date, kind) {
    return ctx.exams.find((e) => e.date >= date && (!kind || e.kind === kind)) || null;
  }
  function stepFor(d) {
    if (d == null) return 0.6;
    if (d >= 70) return 0.6;
    if (d > 21) return 0.6 + 0.4 * (70 - d) / 49;
    return Math.min(1.2, 1 + 0.2 * (21 - d) / 7);
  }
  // A school test lifts the time on a smaller scale: only in its last three weeks, and never past
  // the student's usual time.
  function stepForTest(d) {
    if (d == null || d >= 21) return 0;
    return Math.min(1, 0.6 + 0.4 * (21 - d) / 14);
  }
  function capacity(date, ctx) {
    const base = ctx.plan.mins[weekday(date)] || 0;
    if (!base || ctx.plan.ramp === false) return { base: base, cap: base, step: 1 };
    const exam = nextAhead(ctx, date, 'exam');
    const test = nextAhead(ctx, date, 'test');
    if (!exam && !test) return { base: base, cap: base, step: 1 };
    const step = Math.max(exam ? stepFor(diff(date, exam.date)) : 0.6, test ? stepForTest(diff(date, test.date)) : 0);
    return { base: base, cap: Math.max(15, Math.round(base * step / 5) * 5), step: step };
  }
  // How near the next exam is for the length of blocks and the stage of the plan; a test counts
  // as two weeks further off than it is.
  function nearness(open, date) {
    let d = null;
    open.forEach((e) => {
      const x = diff(date, e.date) + (e.kind === 'test' ? 14 : 0);
      if (d == null || x < d) d = x;
    });
    return d;
  }
  // Minutes in a practice block, and how many units a day shares out, by the days to the nearest
  // exam still being practised for.
  const blockLen = (d) => (d > 56 ? 20 : d > 28 ? 25 : d > 14 ? 30 : d > 7 ? 40 : 45);
  const phaseOf = (d) => (d == null ? '' : d <= 21 ? 'run-in' : d <= 56 ? 'steady' : 'early');
  // The days a timed paper goes on, worked out for every exam at once: the nearest exam picks
  // first and the others keep off its days, so two units in one series do not fight over the
  // same long day.
  function paperDates(e, ctx) {
    if (!ctx.pd.size) {
      const taken = new Set();
      ctx.exams.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((x) => {
        const set = pickPaperDates(x, ctx, taken);
        set.forEach((d) => taken.add(d));
        ctx.pd.set(x.key, set);
      });
    }
    return ctx.pd.get(e.key) || new Set();
  }
  // One exam's: its window split into equal stretches, one paper in each, on the stretch's longest
  // free study day (at least 40 minutes; nearer the middle when days tie), never the day next to
  // another of its papers.
  function pickPaperDates(e, ctx, taken) {
    const win = paperWindow(e, ctx);
    const n = clamp(Math.round(win / 4), 1, 5);
    const span = win - 1;
    const chosen = [];
    for (let i = 0; i < n; i++) {
      const lo = 2 + Math.floor(i * span / n);
      const hi = 2 + Math.floor((i + 1) * span / n) - 1;
      const mid = (lo + hi) / 2;
      const days = [];
      for (let d = lo; d <= hi; d++) {
        const date = addDays(e.date, -d);
        const c = capacity(date, ctx).cap;
        if (c >= 40 && !taken.has(date)) days.push({ d: d, c: c });
      }
      days.sort((a, b) => b.c - a.c || Math.abs(a.d - mid) - Math.abs(b.d - mid) || a.d - b.d);
      const pick = days.find((x) => chosen.every((y) => Math.abs(y - x.d) > 1));
      if (pick) chosen.push(pick.d);
    }
    return new Set(chosen.map((d) => addDays(e.date, -d)));
  }

  function lastInUnit(u, sim) {
    let last = null;
    u.pts.forEach((p) => { const l = sim.pt(u.s, p.c).last; if (l && (!last || l > last)) last = l; });
    return last;
  }

  // Which units get today's practice: the work left over the days left, so a near exam comes
  // first, raised a little for each day a unit has not been touched, so every unit comes round.
  function weight(e, date, sim) {
    const u = e.unit;
    let fresh = 0;
    let weak = 0;
    u.pts.forEach((p) => {
      const st = sim.pt(u.s, p.c);
      if (!st.days) fresh += 1;
      else if (p.conf === 1 || p.later || shareOf(p, st) < 0.25) weak += 1;
    });
    const left = diff(date, e.date);
    const last = lastInUnit(u, sim);
    const idle = last ? clamp(diff(last, date), 0, 7) : 7;
    return (fresh + 0.5 * weak + 1) / Math.max(1, left - 1) * (1 + 0.15 * idle);
  }

  const point = (u, c) => u.pts.find((p) => p.c === c);

  function practiceTasks(e, blocks, mins, date, sim, used, ctx) {
    const u = e.unit;
    const out = [];
    const left = diff(date, e.date);
    const phase = left <= paperWindow(e, ctx) ? 'papers' : 'learn';
    // A point practised before comes back after a gap that grows with the time left (Cepeda et al.
    // 2008: the best gap is a share of the time until the test).
    const gap = clamp(Math.round(left * 0.15), 2, 10);
    const st = (p) => sim.pt(u.s, p.c);
    // Questions on a point not yet marked done, past papers and AI practice together, as the
    // question bank shows them. A point with none left is not given out (marking an already done
    // question again would undo it), so every task can tick itself.
    const undone = (p) => Math.max(0, st(p).left);
    const byNeed = (list) => list.slice().sort((a, b) => need(b, u, st(b), date) - need(a, u, st(a), date) || a.order - b.order);
    // Most days a unit has one block. Every third day (counted from the plan's start, so a day's
    // list is the same however often it is worked out) that block mixes earlier points instead.
    const dayN = Math.max(0, diff(ctx.plan.made || ctx.today, date));
    const mixDay = (dayN + u.code.charCodeAt(u.code.length - 1)) % 3 === 2;
    for (let i = 0; i < blocks; i++) {
      const fresh = u.pts.filter((p) => !st(p).days && !used.has(u.s + '|' + p.c) && undone(p) > 0);
      const revisit = u.pts.filter((p) => st(p).days && !used.has(u.s + '|' + p.c) && undone(p) > 0 && (!st(p).last || diff(st(p).last, date) >= gap));
      let task = null;
      if (phase === 'learn') {
        // New points in specification order (any rated Solid last), with a mixed block of earlier
        // points every second block once there are some to mix.
        fresh.sort((a, b) => (a.conf === 3) - (b.conf === 3) || a.order - b.order);
        if (((i + (mixDay ? 1 : 0)) % 2 === 1 || !fresh.length) && revisit.length >= 2) task = mixTask(e, byNeed(revisit).slice(0, 3), mins, undone);
        else if (fresh.length) task = learnTask(e, fresh, mins, undone);
        else if (revisit.length) task = weakTask(e, byNeed(revisit)[0], mins, st, undone);
      } else {
        // Close to the exam: the points that need it most, examined often first. One never
        // practised is done on its own; the others alone or mixed.
        const all = byNeed(fresh.concat(revisit));
        const top = all[0];
        if (top && !st(top).days) task = learnTask(e, [top], mins, undone, true);
        else if (top && (i + (mixDay ? 1 : 0)) % 2 === 1 && all.length >= 3) task = mixTask(e, all.slice(0, 3), mins, undone);
        else if (top) task = weakTask(e, top, mins, st, undone);
      }
      if (!task) break;
      task.pts.forEach((c) => used.add(u.s + '|' + c));
      out.push(task);
    }
    return out;
  }

  function learnTask(e, fresh, mins, undone, urgent) {
    const u = e.unit;
    const first = fresh[0];
    let n = clamp(Math.round(mins / perQ(first)), 2, 10);
    // Fill the block from the next points in order when one has only a few questions.
    const pts = [first];
    let room = undone(first);
    for (let i = 1; i < fresh.length && room < n && pts.length < 3; i++) {
      if (fresh[i].topic !== first.topic) break;
      pts.push(fresh[i]);
      room += undone(fresh[i]);
    }
    n = Math.max(1, Math.min(n, room));
    return {
      type: 'learn', s: e.s, u: e.u, pts: pts.map((p) => p.c), n: n, mins: mins,
      kind: urgent ? 'Not practised yet' : pts.length > 1 ? 'New spec points' : 'New spec point'
    };
  }
  function mixTask(e, pts, mins, undone) {
    const avg = pts.reduce((t, p) => t + perQ(p), 0) / pts.length;
    const room = pts.reduce((t, p) => t + undone(p), 0);
    return { type: 'mix', s: e.s, u: e.u, pts: pts.map((p) => p.c), n: Math.max(1, Math.min(clamp(Math.round(mins / avg), 3, 12), room)), mins: mins, kind: 'Mixed practice' };
  }
  function weakTask(e, p, mins, st, undone) {
    const why = p.conf === 1 ? 'Rated shaky' : p.later ? p.later + ' marked review later' : st(p).done < p.q ? 'Back to it' : 'Keep it fresh';
    return { type: 'weak', s: e.s, u: e.u, pts: [p.c], n: Math.max(1, Math.min(clamp(Math.round(mins / perQ(p)), 2, 10), undone(p))), mins: mins, kind: why };
  }

  // One day's list. date: 'YYYY-MM-DD'; sim: the state to plan from.
  function buildDay(date, ctx, sim, extra) {
    const tasks = [];
    const room = capacity(date, ctx);
    const cap = room.cap;
    const ramp = ctx.plan.ramp !== false;
    const ahead = ctx.exams.filter((e) => e.date >= date);
    // What is still being practised for: one entry per unit, its nearest exam or test.
    const open = [];
    ahead.forEach((e) => { if (diff(date, e.date) >= 2 && !open.some((x) => x.u === e.u)) open.push(e); });
    const near = nearness(open, date);
    const focusIn = open[0] ? diff(date, open[0].date) : null;
    const len = ramp ? blockLen(near == null ? 99 : near) : BLOCK;
    if (extra) {
      // One more block, for a student who has finished the day (or wants one on a rest day): the
      // unit that needs it most, nothing already on today's list.
      const best = open.map((x) => ({ e: x, w: weight(x, date, sim) })).sort((a, b) => b.w - a.w)[0];
      const usedNow = new Set();
      extra.forEach((t) => (t.pts || []).forEach((c) => usedNow.add(t.s + '|' + c)));
      const got = best ? practiceTasks(best.e, 1, len, date, sim, usedNow, ctx) : [];
      return got[0] || null;
    }
    ahead.filter((e) => e.date === date).forEach((e) => tasks.push({ type: 'exam', s: e.s, u: e.u, mins: 0, n: 0, pts: [], sess: e.sess, dur: e.mins, test: e.kind === 'test', name: e.name || '' }));
    const meta = { date: date, base: room.base, step: room.step, phase: ramp ? phaseOf(near) : '', focus: open[0] ? open[0].u : '', focusKind: open[0] ? open[0].kind : '', focusIn: focusIn, near: near, len: len };
    if (!cap) {
      tasks.forEach((t) => { t.id = [t.type, t.s, t.u, ''].join(':'); });
      return Object.assign(meta, { cap: 0, tasks: tasks, spare: 0 });
    }
    // An exam day has a lighter list for the other units.
    let left = Math.round(cap * SLACK * (tasks.length ? 0.5 : 1));
    const used = new Set();
    // The day before an exam or test: a last look at it, nothing new.
    ahead.filter((e) => diff(date, e.date) === 1).forEach((e) => {
      if (left < 15 || tasks.some((t) => t.type === 'final' && t.u === e.u)) return;
      const m = Math.min(left, e.kind === 'test' ? 30 : 40);
      const u = e.unit;
      const st = (p) => sim.pt(u.s, p.c);
      const open2 = u.pts.filter((p) => st(p).left > 0);
      const pts = open2.filter((p) => st(p).days).sort((a, b) => need(b, u, st(b), date) - need(a, u, st(a), date)).slice(0, 3);
      const pick = pts.length ? pts : (open2.length ? open2 : u.pts).slice().sort((a, b) => b.y - a.y).slice(0, 3);
      pick.forEach((p) => used.add(u.s + '|' + p.c));
      const room = pick.reduce((t, p) => t + Math.max(0, st(p).left), 0);
      tasks.push({ type: 'final', s: e.s, u: e.u, pts: pick.map((p) => p.c), n: Math.max(1, Math.min(6, clamp(Math.round(m / 4), 3, 8), room || 1)), mins: m, test: e.kind === 'test', kind: e.kind === 'test' ? (e.name || 'Test') + ' tomorrow' : 'Exam tomorrow' });
      left -= m;
    });
    // Questions due for review, up to about a third of the day.
    Object.keys(SUBJECTS).forEach((s) => {
      const due = sim.due(s, date);
      if (!due || left < 10) return;
      const k = Math.min(due, Math.floor(Math.max(10, left * 0.3) / REVIEW_MIN));
      if (k < 1) return;
      tasks.push({ type: 'review', s: s, u: '', pts: [], n: k, all: due, mins: k * REVIEW_MIN, kind: 'Review' });
      left -= k * REVIEW_MIN;
    });
    // A timed paper on its day; the nearest exam or test has it when two fall together.
    const paper = ahead.find((e) => diff(date, e.date) >= 2 && paperDates(e, ctx).has(date));
    if (paper && left >= 30) {
      const m = Math.min(left, paper.mins + 15);
      tasks.push({ type: 'paper', s: paper.s, u: paper.u, pts: [], n: 1, mins: m, dur: paper.mins, part: m < paper.mins + 15, test: paper.kind === 'test', kind: paper.kind === 'test' ? 'Timed paper before your ' + (paper.name || 'test').toLowerCase() : 'Timed paper' });
      left -= m;
    }
    // Practice blocks for the rest. Months out: short blocks shared by up to three units. Close to
    // an exam: longer blocks, two units at most, and the nearest exam takes most of them.
    if (left >= 15 && open.length) {
      const n = clamp(Math.min(Math.round(left / len), Math.floor(left / 15)), 1, 6);
      const ws = open.map((e) => ({ e: e, w: weight(e, date, sim) })).sort((a, b) => b.w - a.w || a.e.date.localeCompare(b.e.date));
      // Exams within two days of the nearest are close together: they share the focus, and up to
      // three units a day get a block.
      const group = open[0] ? open.filter((e) => e.kind === open[0].kind && diff(open[0].date, e.date) <= 2) : [];
      const most = ramp && near != null && near <= 28 && group.length < 2 ? 2 : 3;
      let pick = ws.slice(0, Math.min(n, n >= 3 ? most : 2));
      const hasFresh = (e) => e.unit.pts.some((p) => !sim.pt(e.s, p.c).days && sim.pt(e.s, p.c).left > 0);
      let focusShare = !ramp || focusIn == null || group.length > 1 ? 0 : open[0].kind === 'test' ? (focusIn <= 7 ? 0.6 : 0) : (focusIn <= 7 ? 0.75 : focusIn <= 14 ? 0.6 : 0);
      if (focusShare && !hasFresh(open[0])) focusShare = Math.min(focusShare, 0.5);
      if (focusShare && !pick.some((x) => x.e === open[0])) pick = [ws.find((x) => x.e === open[0])].concat(pick.slice(0, pick.length - 1));
      // Close-together exams each get a block before anything else does.
      if (ramp && group.length > 1 && focusIn != null && focusIn <= 14) {
        // By need, so a unit left out today comes in tomorrow (its weight grows each idle day).
        const front = ws.filter((x) => group.indexOf(x.e) >= 0).slice(0, Math.min(3, n));
        pick = front.concat(pick.filter((x) => front.indexOf(x) < 0)).slice(0, Math.max(front.length, Math.min(pick.length, n)));
      }
      const total = pick.reduce((t, x) => t + x.w, 0) || 1;
      // Largest remainder: every unit picked gets a block, the rest by weight.
      const share = pick.map((x) => ({ x: x, k: 1, r: 0 }));
      let rest = n - share.length;
      share.forEach((y) => { const exact = rest * y.x.w / total; y.k += Math.floor(exact); y.r = exact - Math.floor(exact); });
      rest = n - share.reduce((t, y) => t + y.k, 0);
      share.slice().sort((a, b) => b.r - a.r).slice(0, Math.max(0, rest)).forEach((y) => { y.k += 1; });
      // The nearest exam's share in its last fortnight: blocks moved to it from the others.
      if (focusShare) {
        const f = share.find((y) => y.x.e === open[0]);
        const want = Math.ceil(n * focusShare);
        share.filter((y) => y !== f).sort((a, b) => b.k - a.k).forEach((y) => {
          while (f.k < want && y.k > 1) { y.k -= 1; f.k += 1; }
        });
      }
      const blockMins = Math.floor(left / n);
      share.filter((y) => y.k > 0).forEach((y) => {
        const got = practiceTasks(y.x.e, y.k, blockMins, date, sim, used, ctx);
        got.forEach((t) => { tasks.push(t); left -= t.mins; });
      });
    }
    tasks.forEach((t) => { t.id = [t.type, t.s, t.u, t.pts.join('+')].join(':'); });
    const planned = tasks.reduce((t, x) => t + (x.mins || 0), 0);
    return Object.assign(meta, { cap: cap, tasks: tasks, spare: Math.max(0, cap - planned) });
  }

  // What a planned day does to the projected state: its questions done, its points practised.
  function applyDay(day, ctx, sim) {
    day.tasks.forEach((t) => {
      if (!t.pts || !t.pts.length || !t.n) return;
      const u = ctx.units.get(t.u);
      if (!u) return;
      let left = t.n;
      t.pts.forEach((c, i) => {
        const p = point(u, c);
        if (!p) return;
        const st = sim.pt(t.s, c);
        const take = Math.min(st.left, i === t.pts.length - 1 ? left : Math.min(left, Math.max(1, Math.ceil(t.n / t.pts.length))));
        st.left -= take;
        st.done = Math.min(p.q, st.done + take);
        st.last = day.date;
        st.days += 1;
        left -= take;
      });
    });
  }

  // Today's list or its ticks changed: the bar's Planner link counts again (js/nav.js).
  const changed = () => { try { window.dispatchEvent(new CustomEvent('ialqb:planday')); } catch (e) { /* old browser */ } };

  function signature(plan) {
    return JSON.stringify([plan.exams.map((x) => [x.u, x.series || x.date]), plan.mins, plan.ramp !== false, (plan.tests || []).map((t) => [t.u, t.date])]);
  }

  // Today's list: worked out the first time it is asked for each day, then kept.
  // ctx is stale when the page was opened yesterday or the plan has changed since (another tab):
  // then the list kept for today is used as it is, and nothing is written over it.
  const stale = (ctx) => ctx.today !== todayStr() || signature(getPlan() || ctx.plan) !== signature(ctx.plan);
  function today(ctx) {
    const t = ctx.today;
    const sig = signature(ctx.plan);
    let day = read(K.day, null);
    if (stale(ctx)) {
      if (day && day.date === todayStr() && Array.isArray(day.tasks)) return day;
      const built = buildDay(t, ctx, makeSim(ctx));
      return Object.assign(built, { ticked: [], prev: null });
    }
    if (!day || day.date !== t || day.sig !== sig || !Array.isArray(day.tasks)) {
      const built = buildDay(t, ctx, makeSim(ctx));
      day = {
        date: t, sig: sig, cap: built.cap, spare: built.spare, tasks: built.tasks, ticked: [], prev: day ? (day.date !== t ? day.date : day.prev) : null,
        base: built.base, step: built.step, phase: built.phase, near: built.near, len: built.len, focus: built.focus, focusKind: built.focusKind, focusIn: built.focusIn
      };
      write(K.day, day);
      changed();
    }
    return day;
  }
  // Starts today's list again from where things stand now.
  function rebuild(ctx) {
    const day = read(K.day, null);
    write(K.day, null);
    const fresh = today(ctx);
    if (day && day.date === fresh.date) { fresh.prev = day.prev; write(K.day, fresh); }
    return fresh;
  }
  // One more task on the end of today's list.
  function addOne(ctx) {
    const day = today(ctx);
    const t = buildDay(ctx.today, ctx, makeSim(ctx), day.tasks);
    if (!t) return null;
    t.id = [t.type, t.s, t.u, t.pts.join('+'), 'extra'].join(':');
    t.extra = true;
    day.tasks.push(t);
    write(K.day, day);
    changed();
    return t;
  }

  // The next days after today, as planned now (today's list counted as done).
  function week(ctx, n) {
    const sim = makeSim(ctx);
    applyDay(today(ctx), ctx, sim);
    const out = [];
    for (let i = 1; i <= n; i++) {
      const d = addDays(ctx.today, i);
      const day = buildDay(d, ctx, sim);
      applyDay(day, ctx, sim);
      out.push(day);
    }
    return out;
  }

  /* How each exam stands if the plan is kept: the spec points practised by the exam, and the day
     the last new one is reached. */
  function forecast(ctx) {
    const sim = makeSim(ctx);
    const out = new Map();
    ctx.exams.forEach((e) => out.set(e.key, { total: e.unit.pts.filter((p) => p.q).length, now: practised(e.unit, sim), by: 0, allOn: null }));
    const last = ctx.exams.length ? ctx.exams[ctx.exams.length - 1].date : ctx.today;
    const t = today(ctx);
    applyDay(t, ctx, sim);
    const check = (d) => ctx.exams.forEach((e) => {
      const f = out.get(e.key);
      if (d > e.date) return;
      const n = practised(e.unit, sim);
      f.by = n;
      if (!f.allOn && n >= f.total) f.allOn = d;
    });
    check(ctx.today);
    for (let d = addDays(ctx.today, 1), i = 0; d <= last && i < 400; d = addDays(d, 1), i++) {
      const day = buildDay(d, ctx, sim);
      applyDay(day, ctx, sim);
      check(d);
    }
    return out;
  }
  const practised = (u, sim) => u.pts.filter((p) => p.q && sim.pt(u.s, p.c).days > 0).length;

  /* ---------- A task's progress ----------
     Practice: questions on its spec points marked done today. Review: questions reviewed today (or
     none left due). Paper: a mock of the unit finished, or one of its past papers ticked, today.
     Any task can also be ticked by hand. */
  function progress(t, day, act) {
    const a = ((act || activity())[day ? day.date : todayStr()] || {})[t.s] || {};
    const ticked = !!(day && Array.isArray(day.ticked) && day.ticked.indexOf(t.id) >= 0);
    let got = 0;
    let need = t.n || 1;
    if (t.type === 'exam') return { got: 0, need: 0, done: false, auto: false, ticked: false };
    if (t.type === 'review') {
      got = a._r || 0;
      const left = (() => {
        const q = read('ialqb_review_' + t.s, {});
        const now = todayStr();
        return Object.keys(q).filter((id) => q[id] && String(q[id].due) <= now).length;
      })();
      if (!left && got) got = need;
    } else if (t.type === 'paper') {
      need = 1;
      got = ((a._m || []).indexOf(t.u) >= 0 || (a._p || []).some((p) => String(p).indexOf(t.u) === 0)) ? 1 : 0;
    } else {
      got = (t.pts || []).reduce((n, c) => n + (a[c] > 0 ? a[c] : 0), 0);
    }
    const auto = got >= need;
    return { got: Math.min(got, need), need: need, done: auto || ticked, auto: auto, ticked: ticked };
  }
  function tick(t, on) {
    const day = read(K.day, null);
    if (!day || !Array.isArray(day.ticked)) return;
    const i = day.ticked.indexOf(t.id);
    if (on && i < 0) day.ticked.push(t.id);
    if (!on && i >= 0) day.ticked.splice(i, 1);
    write(K.day, day);
    changed();
  }
  // Writes to the activity log (the question bank and papers page do this too, the same way).
  function log(s, code, delta) {
    const act = activity();
    const d = todayStr();
    const day = act[d] = act[d] || {};
    const per = day[s] = day[s] || {};
    if (code.charAt(0) === '_' && typeof delta === 'string') {
      per[code] = Array.isArray(per[code]) ? per[code] : [];
      if (per[code].indexOf(delta) < 0) per[code].push(delta);
    } else {
      per[code] = Math.max(0, (per[code] || 0) + delta);
    }
    const keys = Object.keys(act).sort();
    keys.slice(0, Math.max(0, keys.length - 400)).forEach((k) => { delete act[k]; });
    write(K.act, act);
  }

  /* ---------- Words and links for a task ---------- */
  // "Unit 4: Further Mechanics", "P1: Pure Mathematics 1", "Paper 2: Fundamental Problem-solving".
  const unitName = (u) => (u.s === 'maths' ? u.key : (u.word || 'Unit') + ' ' + u.key) + ': ' + u.name;
  function unitLabel(ctx, code) {
    const u = ctx && ctx.units && ctx.units.get(code);
    return u ? unitName(u) : code;
  }
  function title(t, ctx) {
    const u = ctx.units.get(t.u);
    const p = u && t.pts.length ? point(u, t.pts[0]) : null;
    if (t.type === 'exam') return t.test ? (t.name || 'School test') + ': ' + t.u : t.u + ' exam' + (t.sess ? ', ' + sessionWord(t.sess) : '');
    if (t.type === 'review') return 'Due for review: ' + t.n + (t.n === 1 ? ' question' : ' questions');
    if (t.type === 'paper') return (t.part ? 'Part of a timed paper: ' : 'Timed paper: ') + t.u;
    if (t.type === 'final') return 'Final look before ' + (t.test ? 'your ' + t.u + ' test' : t.u);
    if (t.type === 'mix') return 'Mixed practice: ' + t.pts.join(', ');
    if (!p) return t.pts.join(', ');
    return p.c + ' ' + p.n + (t.pts.length > 1 ? ' and ' + (t.pts.length - 1) + ' more' : '');
  }
  // The facts under a task's title.
  function facts(t, ctx) {
    const u = ctx.units.get(t.u);
    const out = [];
    if (t.type === 'exam') {
      if (t.test) { out.push('your own test date'); out.push('mark it afterwards and rate the spec points it showed up'); return out; }
      out.push(durWords(t.dur || 90)); out.push('check the start time with your exam centre'); return out;
    }
    if (t.type === 'review') { out.push(SUBJECTS[t.s]); if (t.all > t.n) out.push(t.all + ' due in all'); out.push('about ' + minsWords(t.mins)); return out; }
    if (t.type === 'paper') {
      out.push(t.part ? 'about ' + minsWords(t.mins) + ' of questions' : durWords(t.dur) + ' timed, then mark it');
      out.push(NO_MOCK[t.s] ? 'a past paper you have not done' : 'a past paper you have not done, or a mock');
      return out;
    }
    if (t.type === 'final') { out.push(u && !u.page ? 'your weakest points, early night' : 'your weakest points, formula sheet, early night'); out.push('about ' + minsWords(t.mins)); return out; }
    out.push(t.n + (t.n === 1 ? ' question' : ' questions'));
    out.push('about ' + minsWords(t.mins));
    if (u && t.pts.length === 1) {
      const p = point(u, t.pts[0]);
      if (p && u.papers && p.y) out.push('in ' + p.y + ' of ' + u.papers + ' papers');
    }
    return out;
  }
  const rel = (path) => new URL(path, ROOT).href.replace(/\.html(?=[?#]|$)/, '');
  function href(t) {
    if (t.type === 'review') return rel('questions.html?s=' + t.s + '&due=1');
    if (t.type === 'paper') return rel('papers.html?s=' + t.s + '&unit=' + enc(t.u) + (NO_MOCK[t.s] ? '' : '#mock'));
    if (t.type === 'exam') return rel('planner.html');
    return rel('questions.html?s=' + t.s + t.pts.map((c) => '&code=' + enc(c)).join(''));
  }
  // A second link: the notes on a single spec point, the papers list for a paper, the formula
  // sheet before an exam.
  function second(t, ctx) {
    const u = ctx.units.get(t.u);
    if (t.type === 'paper') return { href: rel('papers.html?s=' + t.s + '&unit=' + enc(t.u)), text: 'Past papers' };
    if (t.type === 'final' && u && u.page && t.s !== 'biology') return { href: rel(u.page + '#formulae'), text: 'Formula sheet' };
    if ((t.type === 'learn' || t.type === 'weak') && u) {
      const p = point(u, t.pts[0]);
      if (p && p.notes) return { href: rel(p.notes), text: 'Notes' };
    }
    return null;
  }

  /* ---------- Shared parts of the page ---------- */
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const ARROW = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11.5m0 0-5-5m5 5-5 5"/></svg>';
  // The site's moving parts (js/control.js), or quiet stand-ins on a page without it.
  const CTL = () => window.CTL || {
    toast() {},
    typeIn: (n, t) => { n.textContent = t; },
    placeInk() {}
  };

  /* A task as a row: a tick box, what it is, its facts and a meter, and Start. opts.compact drops
     the facts and second link (the home page). opts.onTick runs after a tick by hand. */
  function taskRow(t, ctx, day, opts) {
    opts = opts || {};
    const pr = progress(t, day, ctx.act);
    const li = el('li', 'pl-task' + (pr.done ? ' is-done' : '') + (t.type === 'exam' ? ' is-exam' : ''));
    li.dataset.subject = t.s;
    li.dataset.type = t.type;
    li.dataset.id = t.id;
    const id = 'pl-t-' + Math.random().toString(36).slice(2, 8);
    if (t.type !== 'exam') {
      const box = el('input', 'ctl-check pl-tick');
      box.type = 'checkbox';
      box.checked = pr.done;
      box.disabled = pr.auto;
      box.setAttribute('aria-labelledby', id);
      box.dataset.k = 'tick:' + t.id;
      box.title = pr.auto ? 'Done: ticked by the questions you marked' : 'Tick when done';
      box.addEventListener('change', () => {
        tick(t, box.checked);
        if (opts.onTick) opts.onTick(t, box.checked);
      });
      li.appendChild(box);
    } else {
      li.appendChild(el('span', 'pl-tick-exam', ''));
    }
    const body = el('div', 'pl-task-body');
    const meta = el('p', 'pl-task-meta');
    meta.appendChild(el('span', 'pl-tag', t.u || SUBJECTS[t.s]));
    meta.appendChild(el('span', 'pl-kind', t.type === 'exam' ? (t.test ? 'Test today' : 'Exam today') : t.kind || ''));
    body.appendChild(meta);
    const name = el('a', 'pl-task-title', title(t, ctx));
    name.href = href(t);
    name.id = id;
    body.appendChild(name);
    if (!opts.compact) {
      const f = el('p', 'pl-task-facts');
      facts(t, ctx).forEach((x) => f.appendChild(el('span', null, x)));
      body.appendChild(f);
    }
    if (t.type !== 'exam' && t.type !== 'paper' && pr.need > 1) {
      const m = el('div', 'pl-task-prog');
      const bar = el('div', 'ctl-meter');
      bar.setAttribute('aria-hidden', 'true');
      bar.appendChild(el('span'));
      bar.style.setProperty('--p', String(pr.done ? 1 : pr.got / pr.need));
      m.appendChild(bar);
      m.appendChild(el('span', 'pl-task-n', pr.done && !pr.auto ? 'ticked' : pr.got + ' of ' + pr.need));
      body.appendChild(m);
    }
    li.appendChild(body);
    if (t.type !== 'exam') {
      const acts = el('div', 'pl-task-acts');
      const go = el('a', 'ctl-btn' + (pr.done ? '' : ' ctl-btn-solid'));
      go.href = href(t);
      go.innerHTML = '<span></span>' + ARROW;
      go.firstChild.textContent = pr.done ? 'Open' : pr.got ? 'Carry on' : 'Start';
      go.setAttribute('aria-label', (pr.done ? 'Open ' : pr.got ? 'Carry on with ' : 'Start ') + title(t, ctx));
      acts.appendChild(go);
      const two = !opts.compact && second(t, ctx);
      if (two) {
        const b = el('a', 'ctl-btn', two.text);
        b.href = two.href;
        acts.appendChild(b);
      }
      li.appendChild(acts);
    }
    return li;
  }

  // "12 days" in the subject's look, for countdowns.
  function countdown(e, ctx) {
    const n = diff(ctx.today, e.date);
    const box = el('div', 'pl-count');
    box.dataset.subject = e.s;
    const big = el('p', 'pl-count-n');
    big.appendChild(el('b', null, n < 0 ? 'Done' : n === 0 ? 'Today' : String(n)));
    if (n > 0) big.appendChild(el('span', null, n === 1 ? 'day' : 'days'));
    box.appendChild(big);
    return box;
  }

  /* ---------- The home page: Today's plan ----------
     #plan-home, a band across the page between the title and the subjects. With a plan: on the
     left the next exam, how many tasks are left and the way into the planner; beside it today's
     tasks side by side (four at most). Without a plan: one line on what the planner does and a
     link to make one. */
  function home() {
    const box = document.getElementById('plan-home');
    if (!box) return;
    const plan = getPlan();
    if (!plan) {
      box.className = 'plan-home ctl-panel is-empty';
      box.textContent = '';
      const head = el('div', 'pl-home-head');
      const h = el('h2', 'ctl-label', 'Study planner');
      h.id = 'plan-home-title';
      head.appendChild(h);
      head.appendChild(el('p', 'pl-home-lede', 'Pick your exams, school tests and the time you have. Each day you get a short list of what to practise, worked out from what you have done.'));
      const go = el('a', 'ctl-btn ctl-btn-solid pl-home-go');
      go.href = rel('planner.html');
      go.innerHTML = '<span>Make a study plan</span>' + ARROW;
      box.append(head, go);
      box.hidden = false;
      return;
    }
    load().then((ctx) => {
      if (!ctx.plan) return;
      const day = today(ctx);
      box.className = 'plan-home ctl-panel';
      box.textContent = '';
      const head = el('div', 'pl-home-head');
      const h = el('h2', 'ctl-label', "Today's plan");
      h.id = 'plan-home-title';
      head.appendChild(h);
      const next = ctx.exams.find((e) => e.date >= ctx.today);
      if (next) {
        const n = diff(ctx.today, next.date);
        box.dataset.subject = next.s;   // the accent line along its top, as the subject panels have
        const line = el('p', 'pl-home-next');
        const word = next.kind === 'test' ? (next.name || 'test').toLowerCase() : 'exam';
        line.append(el('b', null, next.u), ' ' + (n <= 0 ? word + ' today' : word + ' ' + untilWords(n)));
        head.appendChild(line);
        head.appendChild(el('p', 'pl-home-date', dateFull(next.date) + (next.sess ? ', ' + sessionWord(next.sess) : '')));
      }
      const tasks = day.tasks;
      const left = tasks.filter((t) => t.type !== 'exam' && !progress(t, day, ctx.act).done).length;
      const foot = el('p', 'pl-home-foot');
      foot.textContent = !tasks.length ? (day.cap ? 'Nothing planned today.' : 'A rest day in your plan.')
        : left ? left + (left === 1 ? ' task left today' : ' tasks left today') + (tasks.length > 4 ? ', ' + (tasks.length - 4) + ' more in the planner' : '')
          : "That's today done.";
      head.appendChild(foot);
      const go = el('a', 'ctl-btn pl-home-go');
      go.href = rel('planner.html');
      go.innerHTML = '<span>Open the planner</span>' + ARROW;
      head.appendChild(go);
      box.appendChild(head);
      const list = el('ul', 'pl-tasks pl-home-tasks');
      list.style.setProperty('--n', String(Math.max(1, Math.min(4, tasks.length))));
      tasks.slice(0, 4).forEach((t) => list.appendChild(taskRow(t, ctx, day, { compact: true, onTick: home })));
      if (!tasks.length) list.appendChild(el('li', 'pl-home-none', day.cap ? 'Every unit is waiting on its spacing gap today. The planner can add a task if you want one.' : 'Rest is part of revising. The planner can add a task if you want one anyway.'));
      box.appendChild(list);
      box.hidden = false;
      // The review panel's questions are in the plan now.
      const due = document.getElementById('due');
      if (due) due.classList.add('is-in-plan');
    }).catch(() => { box.hidden = true; });
  }

  /* ---------- The question bank: the plan strip ----------
     #planbar over the questions. When the questions shown are one of today's tasks (its spec
     points, or Due for review), it says how far the task has got and fills as questions are marked
     done; once it is done it offers the next task. js/topicbank.js sends 'ialqb:bankview'
     { s, codes, due, mock } when the choice changes (and leaves it in window.IALQB_BANKVIEW) and
     'ialqb:mark' after a question is marked. */
  function strip() {
    const bar = document.getElementById('planbar');
    if (!bar || !getPlan()) return;
    let ctx = null;
    let view = window.IALQB_BANKVIEW || null;
    let shown = null;      // the task the strip is about
    let wasDone = false;
    const find = () => {
      if (!ctx || !view || view.mock) return null;
      const day = today(ctx);
      const mine = day.tasks.filter((t) => t.s === view.s && t.type !== 'exam' && t.type !== 'paper');
      if (view.due) return mine.find((t) => t.type === 'review') || null;
      const codes = new Set(view.codes || []);
      if (!codes.size) return null;
      // The task whose points are all in view first, then any that shares one.
      return mine.find((t) => t.pts.length && t.pts.every((c) => codes.has(c))) || mine.find((t) => t.pts.some((c) => codes.has(c))) || null;
    };
    const nextOf = (day, cur) => day.tasks.find((t) => t !== cur && t.type !== 'exam' && !progress(t, day).done);
    function paint(fromMark) {
      const day = ctx ? today(ctx) : null;
      const t = find();
      if (!t || !day) { bar.hidden = true; shown = null; return; }
      const pr = progress(t, day);
      if (shown !== t.id) { shown = t.id; wasDone = pr.done; }
      bar.textContent = '';
      bar.dataset.subject = t.s;
      const head = el('p', 'pl-strip-t');
      head.appendChild(el('span', 'pl-strip-k', "Today's plan"));
      head.appendChild(el('span', 'pl-strip-name', title(t, ctx)));
      bar.appendChild(head);
      const meter = el('div', 'ctl-meter pl-strip-meter');
      meter.setAttribute('aria-hidden', 'true');
      meter.appendChild(el('span'));
      meter.style.setProperty('--p', String(pr.done ? 1 : pr.got / pr.need));
      bar.appendChild(meter);
      const n = el('p', 'pl-strip-n');
      n.setAttribute('aria-live', 'polite');
      n.textContent = pr.done ? 'Done' : pr.got + ' of ' + pr.need + (t.type === 'review' ? ' reviewed' : ' done');
      bar.appendChild(n);
      const acts = el('div', 'pl-strip-acts');
      const next = pr.done ? nextOf(day, t) : null;
      if (next) {
        const a = el('a', 'ctl-btn ctl-btn-solid');
        a.href = href(next);
        a.innerHTML = '<span>Next task</span>' + ARROW;
        a.title = title(next, ctx);
        acts.appendChild(a);
      }
      const p = el('a', 'ctl-btn', 'Planner');
      p.href = rel('planner.html');
      acts.appendChild(p);
      bar.appendChild(acts);
      bar.hidden = false;
      if (fromMark && pr.done && !wasDone) {
        CTL().toast('Plan task done', title(t, ctx), next ? 'Next: ' + title(next, ctx) : "That's today's plan done.", 'check');
      }
      wasDone = pr.done;
    }
    window.addEventListener('ialqb:bankview', (e) => { view = e.detail; paint(false); });
    window.addEventListener('ialqb:mark', () => {
      if (!ctx) return;
      // A tab left open past midnight, or a plan changed elsewhere: work it out again first.
      if (stale(ctx)) { load().then((c) => { if (c.plan) { ctx = c; paint(true); } else bar.hidden = true; }); return; }
      ctx.act = activity();
      paint(true);
    });
    load().then((c) => { if (!c.plan) return; ctx = c; paint(false); }).catch(() => { /* no strip */ });
  }

  /* ---------- Unit pages: the exam date and the plan ----------
     #up-plan in the unit page's head (tools/build-unit-pages.py writes the dates). With this unit
     in the plan: the days left and how many spec points are practised. Otherwise a link that opens
     the planner with this unit ticked. */
  function unitPage() {
    const box = document.getElementById('up-plan');
    if (!box) return;
    const code = box.dataset.code;
    // Dates written when the page was built that have passed since.
    const now = todayStr();
    const dates = box.querySelector('.up-plan-dates');
    box.querySelectorAll('[data-date]').forEach((s) => { if (s.dataset.date < now) s.remove(); });
    if (dates && !dates.querySelector('[data-date]')) dates.remove();
    const plan = getPlan();
    const inPlan = plan && plan.exams.find((x) => x.u === code);
    const link = box.querySelector('.up-plan-go');
    if (!inPlan) {
      if (link) link.href = rel('planner.html?add=' + enc(code) + '#setup');
      return;
    }
    load().then((ctx) => {
      const e = ctx.exams && (ctx.exams.find((x) => x.u === code && x.kind === 'exam') || ctx.exams.find((x) => x.u === code));
      if (!e) return;
      const n = diff(ctx.today, e.date);
      const done = e.unit.pts.filter((p) => p.q && (p.done || p.days)).length;
      const total = e.unit.pts.filter((p) => p.q).length;
      const mine = el('p', 'up-plan-mine');
      mine.append(el('b', null, n < 0 ? 'Exam taken' : n === 0 ? 'Exam today' : n + (n === 1 ? ' day' : ' days')),
        n < 0 ? ' on ' + dayShort(e.date) : ' to your exam, ' + dayShort(e.date) + (e.sess ? ' ' + sessionWord(e.sess) : ''));
      mine.appendChild(el('span', 'up-plan-pts', done + ' of ' + total + ' spec points practised'));
      box.insertBefore(mine, box.firstChild);
      box.classList.add('is-mine');
      if (link) {
        link.href = rel('planner.html#topics-' + enc(code));
        link.querySelector('span').textContent = 'Your plan for ' + code;
      }
    }).catch(() => { /* the page is complete without it */ });
  }

  window.IALQB_PLAN = {
    SUBJECTS: SUBJECTS, CONF: CONF, ROOT: ROOT,
    load: load, exams: exams, subjectData: subjectData,
    get: getPlan, save: savePlan, clear: clearPlan, conf: getConf, setConf: setConf,
    today: today, rebuild: rebuild, addOne: addOne, week: week, forecast: forecast,
    progress: progress, tick: tick, log: log, activity: activity,
    title: title, facts: facts, href: href, second: second, unitLabel: unitLabel, unitName: unitName,
    taskRow: taskRow, countdown: countdown, paperWindow: paperWindow, examDate: examDate, capacity: capacity, SLACK: SLACK,
    date: { today: todayStr, add: addDays, diff: diff, weekday: weekday, parse: parse, ds: ds, dayLong: dayLong, dayShort: dayShort, dateFull: dateFull, fmt: fmt },
    words: { session: sessionWord, dur: durWords, durShort: durShort, mins: minsWords, until: untilWords },
    rel: rel, el: el, ARROW: ARROW, ui: CTL
  };

  const start = () => { home(); strip(); unitPage(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
