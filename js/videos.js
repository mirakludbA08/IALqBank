/* IAL Prep — the unit videos page (videos.html).

   data/unit-videos.json (tools/build-unit-videos.py) lists the long unit videos: each unit is a few
   files (a topic each, served from R2 at /explainer/<file>.mp4 by functions/explainer) with a chapter
   per spec point. The page plays one unit: pick it, then a spec point in the list (or type its code
   or a word to find it) and the video jumps there. Previous / next go a spec point back or on;
   Auto-next (ialqb_video_auto, shared with the notes pages' videos) carries straight on, and when it
   is off the video stops at the end of each spec point. The speed is the notes pages' one too
   (ialqb_video_rate). The address follows the chapter (videos?u=chem-4&c=13.3), so it can be shared
   or opened from a notes page's "Whole unit" link; the last unit watched is remembered. */
(function () {
  'use strict';

  const src = document.currentScript && document.currentScript.src;
  const ROOT = src ? new URL('../', src) : new URL('./', location.href);
  const RATES = [0.5, 1, 1.5, 2];
  const $ = (id) => document.getElementById(id);
  const vid = $('uv-video');
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  };
  const clock = (s) => {
    s = Math.floor(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec;
  };
  const SUBJECT = { physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology', maths: 'Maths' };

  let data = null, unit = null;
  let file = -1;          // the file in the player
  let cur = -1;           // the chapter playing (or waiting to play)
  let last = 0;           // the time at the last timeupdate, to see a chapter's end go by
  let seeking = false;    // our own jump, not the viewer's

  const rate = () => { const r = parseFloat(store.get('ialqb_video_rate')) || 1; return RATES.indexOf(r) >= 0 ? r : 1; };
  const autoNext = () => store.get('ialqb_video_auto') !== '0';
  const verOf = (f) => (unit.files[f][2] ? '?v=' + encodeURIComponent(unit.files[f][2]) : '');
  // A file's address and its covers' carry the file's version (its size), so a remade file is new to Cloudflare.
  const url = (name, f) => new URL((data.base || 'explainer/') + name, ROOT).href + verOf(f);

  function setRate(r) {
    store.set('ialqb_video_rate', String(r));
    $('uv-rates').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.rate === r)));
    vid.playbackRate = r;
  }
  function setAuto(on) {
    store.set('ialqb_video_auto', on ? '1' : '0');
    $('uv-auto').setAttribute('aria-pressed', String(on));
  }

  // The chapter at time t of file f.
  function chapterAt(f, t) {
    const ch = unit.chapters;
    for (let i = 0; i < ch.length; i++) if (ch[i][5] === f && t >= ch[i][6] - 0.05 && t < ch[i][7]) return i;
    return cur;
  }

  // The playing spec point stays in view inside the list (a third of the way down), without moving
  // the page; `always` puts it there even when it is already in view (after the fonts change the rows).
  function keepInView(always) {
    const list = $('uv-list');
    const row = list.querySelector('.uv-row[aria-current]');
    if (!row || list.scrollHeight <= list.clientHeight + 4) return;
    const top = row.offsetTop, bottom = top + row.offsetHeight;
    if (always || top < list.scrollTop || bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = Math.max(0, top - list.clientHeight / 3);
    }
  }

  function show(i) {
    if (i === cur) return;
    cur = i;
    const c = unit.chapters[i];
    $('uv-now-code').textContent = c[0];
    $('uv-now-title').textContent = c[1];
    const notes = $('uv-now-notes');
    notes.hidden = !c[3];
    if (c[3]) notes.href = new URL(c[3] + '#' + c[4], ROOT).href;
    $('uv-prev').disabled = i <= 0;
    $('uv-next').disabled = i >= unit.chapters.length - 1;
    const list = $('uv-list');
    list.querySelectorAll('.uv-row[aria-current]').forEach((r) => r.removeAttribute('aria-current'));
    const row = list.querySelector('.uv-row[data-i="' + i + '"]');
    if (row) {
      row.setAttribute('aria-current', 'true');
      keepInView(false);
    }
    const q = new URLSearchParams(location.search);
    q.set('u', unit.key);
    if (c[0]) q.set('c', c[0]); else q.delete('c');
    history.replaceState(null, '', location.pathname + '?' + q.toString() + location.hash);
  }

  // Go to chapter i: its file from the chapter's start, playing if asked (and the browser allows).
  function jump(i, play) {
    const c = unit.chapters[i];
    if (!c) return;
    show(i);
    last = c[6];
    seeking = true;
    if (file !== c[5]) {
      file = c[5];
      vid.poster = url(c[9] + '.jpg', file);
      vid.src = url(unit.files[file][0] + '.mp4', file) + '#t=' + c[6];
      vid.load();
    } else {
      vid.currentTime = c[6];
    }
    if (play) vid.play().catch(() => { /* the browser wants a press first */ });
  }

  function buildList() {
    const list = $('uv-list');
    list.replaceChildren();
    let topic = null, group = null;
    unit.chapters.forEach((c, i) => {
      if (c[2] !== topic) {
        topic = c[2];
        const li = document.createElement('li');
        li.className = 'uv-topic';
        const h = document.createElement('h3');
        h.className = 'uv-topic-t';
        h.textContent = topic || 'Start';
        group = document.createElement('ol');
        group.className = 'uv-rows';
        li.append(h, group);
        list.appendChild(li);
      }
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'uv-row';
      b.dataset.i = String(i);
      b.dataset.find = (c[0] + ' ' + c[1]).toLowerCase();
      b.innerHTML = '<span class="uv-row-at"></span><span class="uv-row-code"></span><span class="uv-row-t"></span>';
      b.children[0].textContent = clock(c[8]);
      b.children[1].textContent = c[0];
      b.children[2].textContent = c[1];
      b.setAttribute('aria-label', (c[0] ? 'Spec point ' + c[0] + ': ' : '') + c[1] + ', at ' + clock(c[8]));
      b.addEventListener('click', () => jump(i, true));
      li.appendChild(b);
      group.appendChild(li);
    });
  }

  function find() {
    const q = $('uv-find').value.trim().toLowerCase();
    let any = false;
    $('uv-list').querySelectorAll('.uv-topic').forEach((t) => {
      let shown = 0;
      t.querySelectorAll('.uv-row').forEach((b) => {
        const hit = !q || b.dataset.find.indexOf(q) >= 0 || b.dataset.find.split(' ')[0] === q;
        b.parentElement.hidden = !hit;
        if (hit) shown++;
      });
      t.hidden = !shown;
      if (shown) any = true;
    });
    $('uv-none').hidden = any;
  }

  function pickUnit(key, code, play) {
    unit = data.units.find((u) => u.key === key) || data.units[0];
    store.set('ialqb_unit_video', unit.key);
    document.body.dataset.subject = unit.subject;
    $('uv-units').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === unit.key)));
    file = -1;
    cur = -1;
    buildList();
    find();
    let i = code ? unit.chapters.findIndex((c) => c[0] === code) : -1;
    if (i < 0) i = 0;
    jump(i, play);
  }

  function start(d) {
    data = d;
    if (!data || !data.units || !data.units.length) {
      $('uv-status').textContent = 'The unit videos are being made. The notes pages have a video for many spec points in the meantime.';
      return;
    }
    $('uv-status').hidden = true;
    $('uv-app').hidden = false;

    const units = $('uv-units');
    data.units.forEach((u) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'uv-unit';
      b.dataset.key = u.key;
      b.innerHTML = '<span class="uv-unit-n"></span><span class="uv-unit-t"></span>';
      b.children[0].textContent = (SUBJECT[u.subject] || u.subject) + ' ' + u.unit;
      const mins = Math.round(u.files.reduce((s, f) => s + f[1], 0) / 60);
      b.children[1].textContent = u.name + ', ' + (mins >= 60 ? Math.floor(mins / 60) + ' h ' : '') + (mins % 60) + ' min';
      b.dataset.subject = u.subject;
      b.addEventListener('click', () => { if (!unit || unit.key !== u.key) pickUnit(u.key, '', false); });
      units.appendChild(b);
    });

    RATES.forEach((r) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.rate = String(r);
      b.textContent = r + '×';
      b.setAttribute('aria-label', r + ' times speed');
      b.addEventListener('click', () => setRate(r));
      $('uv-rates').appendChild(b);
    });
    setRate(rate());
    setAuto(autoNext());
    $('uv-auto').addEventListener('click', () => setAuto(!autoNext()));
    $('uv-prev').addEventListener('click', () => jump(cur - 1, true));
    $('uv-next').addEventListener('click', () => jump(cur + 1, true));
    $('uv-find').addEventListener('input', find);

    vid.addEventListener('play', () => { vid.playbackRate = rate(); });
    vid.addEventListener('ratechange', () => {
      if (RATES.indexOf(vid.playbackRate) >= 0 && vid.playbackRate !== rate()) setRate(vid.playbackRate);
    });
    vid.addEventListener('seeked', () => {
      if (!seeking) show(chapterAt(file, vid.currentTime));
      seeking = false;
      last = vid.currentTime;
    });
    vid.addEventListener('timeupdate', () => {
      const t = vid.currentTime;
      const c = unit.chapters[cur];
      // Auto-next off: stop at the end of each spec point (play again carries on to the next).
      if (c && !autoNext() && c[5] === file && last < c[7] - 0.15 && t >= c[7] - 0.15 && t - c[7] < 3) vid.pause();
      if (!vid.seeking) show(chapterAt(file, t));
      last = t;
    });
    // The end of a file: the next topic's file, straight on with auto-next.
    vid.addEventListener('ended', () => {
      const next = unit.chapters.findIndex((c) => c[5] === file + 1);
      if (next >= 0) jump(next, autoNext());
    });

    const q = new URLSearchParams(location.search);
    const key = q.get('u') || store.get('ialqb_unit_video') || '';
    pickUnit(key, q.get('c') || '', !!q.get('c'));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => keepInView(true));
  }

  fetch(new URL('data/unit-videos.json', ROOT).href, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then(start);
})();
