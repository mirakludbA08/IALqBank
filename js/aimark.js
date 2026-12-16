/* IAL Prep — "Mark with AI" on every question in the bank (questions.html).

   window.IALQB_AIMARK.open(q) shows a dialog with what a student needs to have their answer marked
   by any AI chat (ChatGPT, Claude, Gemini, ...): one picture, on white paper, of the question (with
   anything written on the paper itself), their answer space and the mark scheme's rows for it, and a
   short prompt telling the AI to mark harshly, in the mark scheme's own terms and following its logic
   exactly. Buttons copy the picture and the prompt, or save the picture to upload.

   q, from js/topicbank.js: { id, subject ('Physics'), title (paper and part), name, marks, img
   (the question picture, or null), question (the question's text when it has no picture), mcq (the
   letter picked for a multiple choice question, '' if none, null if not one), msPicture (a function
   that resolves to a canvas of the mark scheme's rows, or null), msText (the mark scheme as text when
   there is no picture), maths (true: M, A and B marks) }.

   The writing comes from js/ink.js: the answer space under the question's id, writing on the paper
   under 'pic:' + id; both are on a page 1000 units wide. Nothing leaves the browser: the student
   pastes the picture and the prompt into the AI themselves. */
(function () {
  'use strict';

  const W = 1000;            // the picture's width in pixels
  const PAD = 28;
  const FONT = '"Overpass", "Segoe UI", system-ui, sans-serif';
  let dlg = null;
  let current = null;        // { q, blob, url, prompt }

  const $ = (sel, root) => (root || document).querySelector(sel);
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const toast = (title, msg, sub, icon) => { if (window.CTL && window.CTL.toast) window.CTL.toast(title, msg, sub || '', icon || 'check'); };
  const marksText = (n) => (n == null ? '' : n + (n === 1 ? ' mark' : ' marks'));

  /* ---------- The prompt ---------- */
  function prompt(q, hasAnswer) {
    const total = q.marks != null ? q.marks : '?';
    const parts = [q.img || q.question ? 'the question' : null, q.mcq != null ? null : 'my answer', q.msPicture ? 'the official mark scheme' : null].filter(Boolean);
    const L = [];
    // Computer Science (9618) and IT (9626) are Cambridge's; every other subject is Pearson's,
    // Edexcel IT included (js/topicbank.js passes the board).
    const caie = q.board ? q.board === 'Cambridge' : q.subject === 'Computer Science' || q.subject === 'IT';
    const board = caie ? 'Cambridge International AS & A Level ' : 'Pearson Edexcel International A Level ';
    L.push('Mark my answer to this ' + board + q.subject + ' question: ' + q.title +
      (q.name ? ' (' + q.name + ')' : '') + (q.marks != null ? ', ' + marksText(q.marks) : '') + '.');
    L.push('');
    if (parts.length) L.push('The attached picture shows ' + (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]) + ', in that order.' +
      (q.msText ? ' The mark scheme is written out below.' : ''));
    if (q.question && !q.img) { L.push(''); L.push('Question: ' + q.question); }
    if (q.mcq != null) { L.push(''); L.push('My answer: ' + (q.mcq || '(none chosen)')); }
    L.push('');
    L.push('Mark it as a strict ' + (caie ? 'Cambridge' : 'Pearson') + ' examiner would:');
    L.push('- Mark harshly. Give no benefit of the doubt: award a mark only if my answer clearly and explicitly contains that marking point.');
    L.push('- Follow the logic of the mark scheme exactly: award each mark only where the mark scheme awards it, for the reason it gives' +
      (q.maths ? ', keeping its M, A and B marks (no A mark without the M mark it depends on)' : '') +
      ', and allow error carried forward only where the mark scheme allows it.');
    L.push('- Use the same terminology as the mark scheme, in your marking and in what you expect from me: credit only answers that use its key terms, accept different wording only where it says allow or accept, and apply every reject, ignore and do not accept.');
    L.push('- Do not add marking points of your own, and give no more than ' + total + ' marks.');
    L.push('');
    L.push('Reply with each marking point (in the mark scheme\'s words), whether I earned it and why, then my total as a mark out of ' + total + ', then what I should have written to earn the marks I lost.');
    if (q.msText) { L.push(''); L.push('Mark scheme:'); L.push(q.msText); }
    if (!hasAnswer && q.mcq == null) { L.push(''); L.push('(I have not written an answer yet.)'); }
    return L.join('\n');
  }

  /* ---------- The picture ---------- */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('missing image'));
      // A picture from the extra bank (js/topicbank.js, EXTRA) is on another address: asked for
      // this way, it can still be drawn and read back.
      if (/^https?:\/\//i.test(src) && src.indexOf(location.origin + '/') !== 0) im.crossOrigin = 'anonymous';
      im.src = src;
    });
  }
  const INK = () => window.IALQB_INK;
  function inkData(key) {
    return INK() ? INK().load(key).catch(() => null) : Promise.resolve(null);
  }

  // A section's heading on the picture: plain bold text, as a label on an exam script.
  function heading(text) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = 54;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, c.height);
    g.fillStyle = '#111';
    g.font = '700 26px ' + FONT;
    g.textBaseline = 'middle';
    g.fillText(text, PAD, 30);
    g.fillStyle = '#c9c9c4';
    g.fillRect(PAD, 51, W - 2 * PAD, 2);
    return c;
  }
  // Text on white, wrapped to the picture's width (a question with no picture; a note).
  function textBlock(text, size, colour) {
    const m = document.createElement('canvas').getContext('2d');
    m.font = '400 ' + size + 'px ' + FONT;
    const lines = [];
    String(text).split('\n').forEach((para) => {
      let line = '';
      para.split(' ').forEach((w) => {
        const t = line ? line + ' ' + w : w;
        if (m.measureText(t).width > W - 2 * PAD && line) { lines.push(line); line = w; } else line = t;
      });
      lines.push(line);
    });
    const lh = Math.round(size * 1.45);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = lines.length * lh + 24;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, c.height);
    g.fillStyle = colour || '#111';
    g.font = m.font;
    g.textBaseline = 'alphabetic';
    lines.forEach((l, i) => g.fillText(l, PAD, 12 + (i + 1) * lh - lh * 0.3));
    return c;
  }
  // The question picture at the picture's width, with any writing on the paper drawn over it.
  async function questionPart(q) {
    const im = await loadImage(q.img);
    const h = Math.round(im.naturalHeight * W / im.naturalWidth);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, h);
    g.drawImage(im, 0, 0, W, h);
    const d = await inkData('pic:' + q.id);
    const wrote = !!(d && d.s && d.s.length);
    if (wrote) d.s.forEach((st) => INK().draw(g, st, W / 1000, INK().paperPalette(), 1.25));
    return { canvas: c, wrote: wrote };
  }
  // The answer space as ruled white paper, down to a line under the lowest writing.
  async function answerPart(q) {
    const d = await inkData(q.id);
    if (!d || !d.s || !d.s.length) return null;
    const gap = d.g || 40;
    let low = 0;
    d.s.forEach((st) => {
      if (st.t === 'text') { low = Math.max(low, st.y + 0.3 * st.h); return; }
      for (let j = 1; j < st.p.length; j += 3) low = Math.max(low, st.p[j]);
    });
    const lines = Math.max(2, Math.ceil(low / gap) + 1);
    const k = W / 1000;
    const h = Math.round(lines * gap * k);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, h);
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    g.lineWidth = 1;
    for (let i = 1; i < lines; i++) {
      const y = Math.round(i * gap * k) + 0.5;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    const pal = INK().paperPalette();
    d.s.forEach((st) => INK().draw(g, st, k, pal, gap / 40));
    return c;
  }
  // Every part one under the other, scaled to the picture's width.
  function stack(parts) {
    const scaled = parts.map((p) => ({ c: p, h: Math.round(p.height * W / p.width) }));
    const total = scaled.reduce((t, p) => t + p.h + 14, PAD);
    // Very tall pictures are made narrower, so they stay inside what browsers can draw and AIs read.
    const s = Math.min(1, 9000 / total);
    const out = document.createElement('canvas');
    out.width = Math.round(W * s);
    out.height = Math.round(total * s);
    const g = out.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, out.width, out.height);
    let y = PAD / 2;
    scaled.forEach((p) => { g.drawImage(p.c, 0, Math.round(y * s), out.width, Math.round(p.h * s)); y += p.h + 14; });
    return out;
  }

  async function compose(q) {
    const parts = [];
    let wrotePaper = false;
    parts.push(textBlock(q.title + (q.marks != null ? ', ' + marksText(q.marks) : ''), 22, '#444'));
    if (q.img) {
      parts.push(heading('Question'));
      try { const r = await questionPart(q); parts.push(r.canvas); wrotePaper = r.wrote; } catch (e) { parts.push(textBlock('(The question picture could not be loaded.)', 20, '#a00')); }
    } else if (q.question) {
      parts.push(heading('Question'));
      parts.push(textBlock(q.question, 22));
    }
    let answered = wrotePaper;
    if (q.mcq != null) {
      parts.push(heading('My answer'));
      parts.push(textBlock(q.mcq ? 'I chose ' + q.mcq + '.' : 'No answer chosen.', 24));
      answered = !!q.mcq;
    } else {
      const a = await answerPart(q);
      parts.push(heading('My answer' + (wrotePaper ? ' (also written on the question above)' : '')));
      if (a) { parts.push(a); answered = true; } else parts.push(textBlock(wrotePaper ? '(Written on the question above.)' : '(Nothing written in the answer space.)', 20, '#666'));
    }
    if (q.msPicture) {
      parts.push(heading('Mark scheme'));
      try { parts.push(await q.msPicture()); } catch (e) { parts.push(textBlock('(The mark scheme picture could not be loaded.)', 20, '#a00')); }
    }
    return { canvas: stack(parts), answered: answered };
  }

  /* ---------- The dialog ---------- */
  function build() {
    dlg = el('dialog', 'tb-aim');
    dlg.setAttribute('aria-labelledby', 'aim-title');
    dlg.innerHTML =
      '<div class="aim-head">' +
        '<h2 id="aim-title" class="aim-title">Mark with AI</h2>' +
        '<button type="button" class="aim-x" aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>' +
      '</div>' +
      '<p class="aim-what"></p>' +
      '<ol class="aim-steps">' +
        '<li>Copy the picture and paste it into the AI chat you use, or save it and upload it.</li>' +
        '<li>Copy the prompt and paste it in the same message, then send.</li>' +
      '</ol>' +
      '<p class="aim-warn" hidden></p>' +
      '<div class="aim-cols">' +
        '<figure class="aim-fig"><div class="aim-pic"><p class="aim-wait">Making the picture…</p></div></figure>' +
        '<div class="aim-side">' +
          '<label class="aim-label" for="aim-prompt">Prompt</label>' +
          '<textarea id="aim-prompt" class="aim-prompt" readonly rows="12"></textarea>' +
          '<div class="aim-btns">' +
            '<button type="button" class="ctl-btn ctl-btn-solid" data-aim="img" disabled>Copy picture</button>' +
            '<button type="button" class="ctl-btn ctl-btn-solid" data-aim="text">Copy prompt</button>' +
            '<button type="button" class="ctl-btn" data-aim="save" disabled>Save picture</button>' +
          '</div>' +
          '<p class="aim-note">The picture and the prompt stay on your device until you paste them. An AI can still get marking wrong: check what it says against the mark scheme.</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(dlg);
    $('.aim-x', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });   // a click on the backdrop
    dlg.addEventListener('close', () => { if (current && current.url) URL.revokeObjectURL(current.url); current = null; });
    dlg.addEventListener('click', (e) => {
      const b = e.target.closest('[data-aim]');
      if (!b || b.disabled || !current) return;
      if (b.dataset.aim === 'text') copyText(current.prompt);
      else if (b.dataset.aim === 'img') copyImage(current.blob);
      else if (b.dataset.aim === 'save') save();
    });
  }

  function copyText(text) {
    const ok = () => toast('Copied', 'The prompt is ready to paste.', 'Paste it into the AI chat with the picture.');
    const fallback = () => {
      const t = $('#aim-prompt', dlg);
      t.focus();
      t.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('Copy it yourself', 'The prompt is selected: press Ctrl+C or Cmd+C.', '', 'info'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
    else fallback();
  }
  function copyImage(blob) {
    if (!blob) return;
    if (!navigator.clipboard || !navigator.clipboard.write || typeof window.ClipboardItem !== 'function') {
      toast('Save it instead', 'This browser cannot copy pictures.', 'Use Save picture and upload it to the AI chat.', 'info');
      return;
    }
    navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]).then(
      () => toast('Copied', 'The picture is ready to paste.', 'Paste it into the AI chat, then the prompt.'),
      () => toast('Save it instead', 'The picture could not be copied here.', 'Use Save picture and upload it to the AI chat.', 'info'));
  }
  function save() {
    const a = document.createElement('a');
    a.href = current.url;
    a.download = current.q.id + '-for-marking.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function open(q) {
    if (!dlg) build();
    if (current && current.url) URL.revokeObjectURL(current.url);
    current = { q: q, blob: null, url: null, prompt: prompt(q, true) };
    const mine = current;
    $('.aim-what', dlg).textContent = q.title + (q.marks != null ? ', ' + marksText(q.marks) : '');
    $('#aim-prompt', dlg).value = current.prompt;
    const pic = $('.aim-pic', dlg);
    pic.textContent = '';
    pic.appendChild(el('p', 'aim-wait', 'Making the picture…'));
    $('.aim-warn', dlg).hidden = true;
    dlg.querySelectorAll('[data-aim="img"], [data-aim="save"]').forEach((b) => { b.disabled = true; });
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    let made;
    try { made = await compose(q); } catch (e) { made = null; }
    if (current !== mine) return;     // closed, or another question opened meanwhile
    if (!made) { pic.textContent = ''; pic.appendChild(el('p', 'aim-wait', 'The picture could not be made. Try reloading the page.')); return; }
    current.prompt = prompt(q, made.answered);
    $('#aim-prompt', dlg).value = current.prompt;
    if (!made.answered) {
      const w = $('.aim-warn', dlg);
      w.textContent = q.mcq != null ? 'You have not picked an answer yet.' : 'Your answer space is empty: write your answer first (with the pen, or type it with Type), then open this again.';
      w.hidden = false;
    }
    made.canvas.toBlob((blob) => {
      if (current !== mine || !blob) return;
      current.blob = blob;
      current.url = URL.createObjectURL(blob);
      const im = el('img', 'aim-img');
      im.src = current.url;
      im.alt = 'The picture for the AI: the question, your answer and the mark scheme';
      pic.textContent = '';
      pic.appendChild(im);
      dlg.querySelectorAll('[data-aim="img"], [data-aim="save"]').forEach((b) => { b.disabled = false; });
    }, 'image/png');
  }

  window.IALQB_AIMARK = { open: open, prompt: prompt };
})();
