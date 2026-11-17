/* IAL Prep — a student's own progress on the subject pages (/physics/) and unit pages
   (/physics/unit-1) that tools/build-unit-pages.py writes. "Show the gap": with nothing saved in
   this browser the pages stay exactly as written; once questions are marked done in the question
   bank (js/topicbank.js) they show how much is done.

   Subject page: each unit panel gets "120 of 937 done" and a meter, from what the question bank
   last saved per Unit (ialqb_tb_progress_<subject>, as the bar's menus read it, js/nav.js).
   Unit page: each spec point's number becomes "12 / 25", each topic "40 of 468 done", and the
   head says how much of the unit is done. The questions under each spec point row (data-pt) are
   in data/specids-<subject>.json, fetched only when this browser has questions marked done
   (ialqb_tb_done_<subject>). The counts are of past-paper questions, as the page's numbers are.
   Load with defer. */
(function () {
  'use strict';

  const subject = document.body.dataset.subject;
  if (!subject) return;
  const src = document.currentScript && document.currentScript.src;
  const ROOT = src ? new URL('../', src) : new URL('../', location.href);
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const num = (n) => Number(n).toLocaleString();

  // A line of words and a thin meter that fills once the page is up.
  function fill(box, words, share) {
    box.textContent = '';
    box.appendChild(words);
    const bar = el('div', 'ctl-meter');
    bar.setAttribute('aria-hidden', 'true');
    bar.appendChild(el('span'));
    bar.style.setProperty('--p', '0');
    box.appendChild(bar);
    box.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => bar.style.setProperty('--p', String(Math.max(0.006, Math.min(1, share))))));
  }
  function line(cls, done, total, after) {
    const p = el('p', cls);
    p.append(el('b', null, num(done)), ' of ' + num(total) + ' ' + after);
    return p;
  }

  /* ---------- Subject page: each unit ---------- */
  const prog = read('ialqb_tb_progress_' + subject);
  document.querySelectorAll('.up-unit-prog[data-unit-key]').forEach((box) => {
    const p = prog && prog.units && prog.units[box.dataset.unitKey];
    if (!p || !p[0] || !p[1]) return;
    fill(box, line('up-prog-line', p[0], p[1], 'done in the question bank'), p[0] / p[1]);
  });

  /* ---------- Unit page: each spec point and topic ---------- */
  const main = document.querySelector('main.up[data-unit]');
  if (!main) return;
  const done = new Set(read('ialqb_tb_done_' + subject) || []);
  if (!done.size) return;
  fetch(new URL('data/specids-' + subject + '.json', ROOT).href, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      const rows = json && json[main.dataset.unit];
      if (!rows) return;
      let all = 0;
      let allDone = 0;
      document.querySelectorAll('.up-topic').forEach((topic) => {
        let total = 0;
        let got = 0;
        topic.querySelectorAll('li[data-pt]').forEach((li) => {
          const ids = (rows[Number(li.dataset.pt)] || '').split(' ').filter(Boolean);
          const n = ids.filter((id) => done.has(id)).length;
          total += ids.length;
          got += n;
          if (!n) return;
          li.classList.add(n === ids.length ? 'is-full' : 'is-started');
          const tag = li.querySelector('.up-pt-num');
          if (tag) tag.prepend(el('span', 'up-pt-done', num(n) + ' / '));
          const link = li.querySelector('.up-pt');
          if (link) link.appendChild(el('span', 'up-sr', ', ' + n + ' of ' + ids.length + ' done'));
        });
        all += total;
        allDone += got;
        const count = topic.querySelector('.up-count');
        if (got && count) {
          count.textContent = num(got) + ' of ' + num(total) + ' done';
          count.classList.add('is-started');
        }
      });
      const mine = document.querySelector('.up-mine');
      if (allDone && mine) {
        const key = document.querySelector('.up-h1-key');
        fill(mine, line('up-prog-line', allDone, all, 'past-paper questions in ' + (key ? key.textContent : 'this unit') + ' done'), allDone / all);
      }
    })
    .catch(() => { /* no progress shown: the page is complete without it */ });
})();
