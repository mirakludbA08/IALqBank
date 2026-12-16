/* IAL Prep: small study tools for the Computer Science and IT notes.
   <div class="cs-widget" data-widget="NAME"></div> becomes the tool called NAME.
   Part 1 is pure logic (no DOM) and is exported for Node tests; part 2 is the interface. */
(function (global) {
'use strict';

/* =========================================================== Part 1: logic */
var L = {};

function pad(s, n) { s = String(s); while (s.length < n) s = '0' + s; return s; }
function sum(a) { var t = 0; for (var i = 0; i < a.length; i++) t += a[i]; return t; }
function popcount(n) { var c = 0; while (n) { c += n & 1; n >>>= 1; } return c; }
function count1(s) { return (String(s).match(/1/g) || []).length; }

L.fmt = function (n, dp) {
  if (!isFinite(n)) return String(n);
  var neg = n < 0 ? '−' : '', a = Math.abs(n), s;
  if (a === Math.floor(a)) s = String(a);
  else { s = a.toFixed(dp === undefined ? 3 : dp); s = s.replace(/0+$/, '').replace(/\.$/, ''); }
  var p = s.split('.');
  p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return neg + p.join('.');
};
var fmt = L.fmt;

/* ---- binary ---- */
L.toBits = function (n, len) { var m = Math.pow(2, len); n = ((n % m) + m) % m; return pad(n.toString(2), len); };
L.unsigned = function (b) { return b ? parseInt(b, 2) : 0; };
L.twos = function (b) { var u = L.unsigned(b); return b.charAt(0) === '1' ? u - Math.pow(2, b.length) : u; };
L.hex = function (b) {
  while (b.length % 4) b = '0' + b;
  var o = '';
  for (var i = 0; i < b.length; i += 4) o += parseInt(b.substr(i, 4), 2).toString(16).toUpperCase();
  return o;
};
L.nibbles = function (b) { while (b.length % 4) b = '0' + b; var o = []; for (var i = 0; i < b.length; i += 4) o.push(b.substr(i, 4)); return o; };
L.bcd = function (b) {
  var nb = L.nibbles(b), digits = [], valid = true;
  nb.forEach(function (x) { var v = parseInt(x, 2); if (v > 9) valid = false; digits.push(v); });
  return { valid: valid, nibbles: nb, digits: digits, text: valid ? digits.join('') : null };
};
L.placeValues = function (n) { var o = []; for (var i = n - 1; i >= 0; i--) o.push(Math.pow(2, i)); return o; };
L.unsignedWorking = function (b) {
  var n = b.length, t = [];
  for (var i = 0; i < n; i++) if (b.charAt(i) === '1') t.push(Math.pow(2, n - 1 - i));
  return t.length ? t.join(' + ') + ' = ' + L.unsigned(b) : '0';
};
L.twosWorking = function (b) {
  var n = b.length, t = [];
  for (var i = 0; i < n; i++) if (b.charAt(i) === '1') t.push(i === 0 ? '−' + Math.pow(2, n - 1) : '+ ' + Math.pow(2, n - 1 - i));
  if (!t.length) return '0';
  return t.join(' ').replace(/−(\d+) \+ /, '−$1 + ') + ' = ' + fmt(L.twos(b));
};

/* ---- floating point (binary point after the first mantissa bit, both parts two's complement) ---- */
L.fracValue = function (m) {
  var v = m.charAt(0) === '1' ? -1 : 0;
  for (var i = 1; i < m.length; i++) if (m.charAt(i) === '1') v += Math.pow(2, -i);
  return v;
};
L.floatValue = function (m, e) {
  var mv = L.fracValue(m), ev = L.twos(e);
  return { mantissa: mv, exponent: ev, value: mv * Math.pow(2, ev) };
};
L.isNormalised = function (m) { return m.length >= 2 && m.charAt(0) !== m.charAt(1); };
L.fracWorking = function (m) {
  var t = [];
  for (var i = 0; i < m.length; i++) if (m.charAt(i) === '1') t.push(i === 0 ? '−1' : fracStr(i));
  if (!t.length) return '0';
  return t.join(' + ').replace('+ −1', '−1') + ' = ' + fmt(L.fracValue(m), 8);
};
function fracStr(i) { var d = Math.pow(2, i); return d === 2 ? '0.5' : String(1 / d); }
L.normalise = function (m, e) {
  var emin = -Math.pow(2, e.length - 1), ev = L.twos(e), cur = m, steps = [], note = '', guard = 0;
  steps.push({ m: cur, ev: ev });
  if (!/1/.test(cur)) return { m: cur, e: e, ev: ev, steps: steps, changed: false, note: 'A mantissa of all 0s is the number zero and cannot be normalised.' };
  while (cur.length > 1 && cur.charAt(0) === cur.charAt(1) && guard++ < 64) {
    if (ev - 1 < emin) { note = 'The exponent cannot go any lower in ' + e.length + ' bits, so the shifting stops.'; break; }
    cur = cur.slice(1) + '0'; ev -= 1;
    steps.push({ m: cur, ev: ev });
  }
  return { m: cur, e: L.toBits(ev, e.length), ev: ev, steps: steps, changed: steps.length > 1, note: note };
};

/* ---- file size ---- */
L.imageBits = function (w, h, d) { return w * h * d; };
L.soundBits = function (rate, res, secs, ch) { return rate * res * secs * ch; };
L.sizes = function (bits) {
  var bytes = bits / 8, kib = bytes / 1024, mib = kib / 1024, gib = mib / 1024;
  return { bits: bits, bytes: bytes, kib: kib, mib: mib, gib: gib };
};

/* ---- run-length encoding ---- */
L.rle = function (s) {
  var p = [], i = 0;
  while (i < s.length) { var j = i; while (j < s.length && s.charAt(j) === s.charAt(i)) j++; p.push([j - i, s.charAt(i)]); i = j; }
  return p;
};
L.rleText = function (p, sep) { return p.map(function (x) { return x[0] + x[1]; }).join(sep === undefined ? ' ' : sep); };
L.rleChars = function (p) { return sum(p.map(function (x) { return String(x[0]).length + 1; })); };
L.rleSaving = function (s) {
  var p = L.rle(s), enc = L.rleChars(p);
  return { pairs: p, original: s.length, encoded: enc, saved: s.length - enc, percent: s.length ? Math.round((s.length - enc) * 100 / s.length) : 0 };
};

/* ---- logic expressions ---- */
var KW = { AND: 'AND', OR: 'OR', NOT: 'NOT', NAND: 'NAND', NOR: 'NOR', XOR: 'XOR' };
L.tokeniseLogic = function (s) {
  var t = [], i = 0, c;
  while (i < s.length) {
    c = s.charAt(i);
    if (/\s/.test(c)) { i++; continue; }
    if (c === '(' || c === ')') { t.push({ k: c }); i++; continue; }
    if ('.&∧·*'.indexOf(c) >= 0) { t.push({ k: 'AND' }); i++; continue; }
    if ('+|∨'.indexOf(c) >= 0) { t.push({ k: 'OR' }); i++; continue; }
    if ('^⊕'.indexOf(c) >= 0) { t.push({ k: 'XOR' }); i++; continue; }
    if ('¬!~'.indexOf(c) >= 0) { t.push({ k: 'NOT' }); i++; continue; }
    if (c === "'" || c === '’') { t.push({ k: 'POST' }); i++; continue; }
    if (/[A-Za-z]/.test(c)) {
      var j = i;
      while (j < s.length && /[A-Za-z]/.test(s.charAt(j))) j++;
      var w = s.slice(i, j), up = w.toUpperCase();
      if (KW[up]) t.push({ k: up });
      else if (/^[A-D]+$/.test(up)) for (var q = 0; q < up.length; q++) t.push({ k: 'VAR', v: up.charAt(q) });
      else throw new Error('"' + w + '" is not recognised. Use the letters A, B, C, D and the words AND, OR, NOT, NAND, NOR, XOR.');
      i = j; continue;
    }
    throw new Error('The character "' + c + '" cannot be used here. Use A, B, C, D, AND, OR, NOT, NAND, NOR, XOR and brackets.');
  }
  return t;
};
L.parseLogic = function (src) {
  try {
    var toks = L.tokeniseLogic(src || ''), p = 0;
    if (!toks.length) throw new Error('Type an expression, for example A AND NOT B.');
    var peek = function () { return toks[p]; };
    var lab = function (tk) { return tk.v || tk.k; };
    var primary = function () {
      var tk = toks[p++];
      if (!tk) throw new Error('The expression stops too soon: an operand (A, B, C, D or a bracket) is missing at the end.');
      if (tk.k === 'VAR') return { t: 'var', v: tk.v };
      if (tk.k === '(') {
        var e = orE();
        if (!peek() || peek().k !== ')') throw new Error('A closing bracket ")" is missing.');
        p++; return e;
      }
      if (tk.k === ')') throw new Error('There is a ")" with no matching "(".');
      throw new Error('Expected A, B, C, D or a bracket, but found ' + lab(tk) + '. Check that every operator has something on both sides.');
    };
    var post = function () { var x = primary(); while (peek() && peek().k === 'POST') { p++; x = { t: 'not', a: x }; } return x; };
    var unary = function () { if (peek() && peek().k === 'NOT') { p++; return { t: 'not', a: unary() }; } return post(); };
    var andE = function () {
      var l = unary(), pk;
      for (;;) {
        pk = peek();
        if (pk && (pk.k === 'AND' || pk.k === 'NAND')) { p++; l = { t: 'bin', op: pk.k, a: l, b: unary() }; }
        else if (pk && (pk.k === 'VAR' || pk.k === 'NOT' || pk.k === '(')) l = { t: 'bin', op: 'AND', a: l, b: unary() };
        else return l;
      }
    };
    var xorE = function () { var l = andE(); while (peek() && peek().k === 'XOR') { p++; l = { t: 'bin', op: 'XOR', a: l, b: andE() }; } return l; };
    var orE = function () { var l = xorE(); while (peek() && (peek().k === 'OR' || peek().k === 'NOR')) { var op = toks[p++].k; l = { t: 'bin', op: op, a: l, b: xorE() }; } return l; };
    var ast = orE();
    if (p < toks.length) {
      if (toks[p].k === ')') throw new Error('There is a ")" with no matching "(".');
      throw new Error('Unexpected ' + lab(toks[p]) + '. Check the operators and brackets.');
    }
    var seen = {};
    (function walk(n) { if (n.t === 'var') seen[n.v] = 1; else { walk(n.a); if (n.b) walk(n.b); } })(ast);
    return { ok: true, ast: ast, vars: Object.keys(seen).sort() };
  } catch (err) { return { ok: false, error: err.message }; }
};
L.evalLogic = function (n, env) {
  if (n.t === 'var') return env[n.v] ? 1 : 0;
  if (n.t === 'not') return L.evalLogic(n.a, env) ? 0 : 1;
  var a = L.evalLogic(n.a, env), b = L.evalLogic(n.b, env);
  switch (n.op) {
    case 'AND': return a & b;
    case 'OR': return a | b;
    case 'NAND': return (a & b) ? 0 : 1;
    case 'NOR': return (a | b) ? 0 : 1;
    default: return a ^ b;
  }
};
L.logicStr = function (n, top) {
  if (n.t === 'var') return n.v;
  if (n.t === 'not') return 'NOT ' + L.logicStr(n.a, false);
  var s = '(' + L.logicStr(n.a, false) + ' ' + n.op + ' ' + L.logicStr(n.b, false) + ')';
  return top ? s.slice(1, -1) : s;
};
L.truthTable = function (ast, vars) {
  var cols = [], seen = {};
  (function walk(n) {
    if (n.t === 'var') return;
    walk(n.a); if (n.b) walk(n.b);
    if (n === ast) return;
    if (n.t === 'not' && n.a.t === 'var') return;
    var k = L.logicStr(n, false);
    if (!seen[k]) { seen[k] = 1; cols.push({ label: L.logicStr(n, true), node: n }); }
  })(ast);
  cols.push({ label: L.logicStr(ast, true), node: ast, out: true });
  var rows = [], nv = vars.length;
  for (var r = 0; r < (1 << nv); r++) {
    var env = {}, inp = [];
    for (var i = 0; i < nv; i++) { var b = (r >> (nv - 1 - i)) & 1; env[vars[i]] = b; inp.push(b); }
    rows.push({ inputs: inp, vals: cols.map(function (c) { return L.evalLogic(c.node, env); }) });
  }
  return { vars: vars, cols: cols, rows: rows };
};

/* ---- Karnaugh maps ---- */
L.kmapLayout = function (nv) {
  var g2 = ['00', '01', '11', '10'], g1 = ['0', '1'], rl, cl, rv, cv;
  if (nv === 2) { rl = g1; cl = g1; rv = 'A'; cv = 'B'; }
  else if (nv === 3) { rl = g1; cl = g2; rv = 'A'; cv = 'BC'; }
  else { rl = g2; cl = g2; rv = 'AB'; cv = 'CD'; }
  var cells = rl.map(function (r) { return cl.map(function (c) { return parseInt(r + c, 2); }); });
  return { rowLabels: rl, colLabels: cl, rowVars: rv, colVars: cv, cells: cells };
};
L.primeImplicants = function (mins, n) {
  var cur = {}, primes = {}, any = true, k;
  mins.forEach(function (m) { cur[m + ':0'] = { v: m, m: 0 }; });
  while (any) {
    var next = {}, used = {}, list = Object.keys(cur).map(function (x) { return cur[x]; });
    any = false;
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
      var a = list[i], b = list[j];
      if (a.m !== b.m) continue;
      var d = a.v ^ b.v;
      if (popcount(d) !== 1) continue;
      var nm = a.m | d, nv = a.v & ~d;
      next[nv + ':' + nm] = { v: nv, m: nm };
      used[a.v + ':' + a.m] = 1; used[b.v + ':' + b.m] = 1; any = true;
    }
    list.forEach(function (x) { k = x.v + ':' + x.m; if (!used[k]) primes[k] = x; });
    cur = next;
  }
  return Object.keys(primes).map(function (x) { return primes[x]; });
};
L.implicantCovers = function (imp, mins) { return mins.filter(function (m) { return (m & ~imp.m) === imp.v; }); };
L.implicantTerm = function (imp, n, compact) {
  var lits = [];
  for (var i = 0; i < n; i++) {
    var bit = n - 1 - i;
    if ((imp.m >> bit) & 1) continue;
    var name = String.fromCharCode(65 + i);
    lits.push(((imp.v >> bit) & 1) ? name : (compact ? '¬' + name : 'NOT ' + name));
  }
  return lits.length ? lits.join(compact ? '.' : ' AND ') : '1';
};
L.kmapSolve = function (mins, n) {
  mins = mins.slice().sort(function (a, b) { return a - b; });
  var size = 1 << n;
  if (!mins.length) return { cover: [], expr: '0', compact: '0', primes: [] };
  if (mins.length === size) { var all = { v: 0, m: size - 1, cells: mins, term: '1', compact: '1' }; return { cover: [all], expr: '1', compact: '1', primes: [all] }; }
  var primes = L.primeImplicants(mins, n);
  var covs = primes.map(function (p) { return L.implicantCovers(p, mins); });
  var lits = function (p) { return n - popcount(p.m); };
  var best = null;
  (function search(chosen, covered) {
    var cost = [chosen.length, sum(chosen.map(function (i) { return lits(primes[i]); }))];
    if (best && (cost[0] > best.cost[0] || (cost[0] === best.cost[0] && cost[1] >= best.cost[1]))) return;
    var un = mins.filter(function (m) { return !covered[m]; });
    if (!un.length) { best = { sel: chosen.slice(), cost: cost }; return; }
    var m0 = un[0];
    primes.forEach(function (p, i) {
      if (covs[i].indexOf(m0) < 0) return;
      var c2 = {}; for (var k in covered) c2[k] = 1;
      covs[i].forEach(function (x) { c2[x] = 1; });
      chosen.push(i); search(chosen, c2); chosen.pop();
    });
  })([], {});
  var sel = best.sel.slice().sort(function (a, b) { return covs[a][0] - covs[b][0]; });
  var cover = sel.map(function (i) { return { v: primes[i].v, m: primes[i].m, cells: covs[i], term: L.implicantTerm(primes[i], n), compact: L.implicantTerm(primes[i], n, true) }; });
  return {
    cover: cover, primes: primes,
    expr: cover.map(function (c) { return c.term; }).join(' OR '),
    compact: cover.map(function (c) { return c.compact; }).join(' + ')
  };
};

/* ---- shifts and masks (bit strings, leftmost = most significant) ---- */
L.shift = function (bits, op, n) {
  var len = bits.length, z, sign = bits.charAt(0);
  n = Math.max(0, Math.min(n, len));
  var rep = function (c, k) { var s = ''; while (k-- > 0) s += c; return s; };
  switch (op) {
    case 'lsl': case 'asl': return { result: bits.slice(n) + rep('0', n), lost: bits.slice(0, n) };
    case 'lsr': return { result: rep('0', n) + bits.slice(0, len - n), lost: bits.slice(len - n) };
    case 'asr': return { result: rep(sign, n) + bits.slice(0, len - n), lost: bits.slice(len - n) };
    case 'rol': z = n % len; return { result: bits.slice(z) + bits.slice(0, z), lost: '' };
    case 'ror': z = n % len; return { result: z ? bits.slice(len - z) + bits.slice(0, len - z) : bits, lost: '' };
  }
  return { result: bits, lost: '' };
};
L.mask = function (bits, mask, op) {
  var o = '';
  for (var i = 0; i < bits.length; i++) {
    var a = +bits.charAt(i), b = +mask.charAt(i);
    o += op === 'and' ? (a & b) : op === 'or' ? (a | b) : (a ^ b);
  }
  return o;
};

/* ---- parity ---- */
L.parityBit = function (data, mode) {
  var odd = count1(data) % 2 === 1;
  return mode === 'even' ? (odd ? '1' : '0') : (odd ? '0' : '1');
};
L.rowOk = function (bits, mode) { return (count1(bits) % 2 === 1) === (mode === 'odd'); };
/* rows: array of 7-bit strings. Returns grid of 8-bit strings (parity bit first) plus the parity byte. */
L.buildBlock = function (rows, mode) {
  var grid = rows.map(function (r) { return L.parityBit(r, mode) + r; });
  var last = '';
  for (var c = 0; c < 8; c++) last += L.parityBit(grid.map(function (r) { return r.charAt(c); }).join(''), mode);
  grid.push(last);
  return grid;
};
L.checkBlock = function (grid, mode) {
  var badRows = [], badCols = [];
  grid.forEach(function (r, i) { if (!L.rowOk(r, mode)) badRows.push(i); });
  for (var c = 0; c < grid[0].length; c++) if (!L.rowOk(grid.map(function (r) { return r.charAt(c); }).join(''), mode)) badCols.push(c);
  var located = (badRows.length === 1 && badCols.length === 1) ? { r: badRows[0], c: badCols[0] } : null;
  return { badRows: badRows, badCols: badCols, located: located };
};

/* ---- sorting: every step is a snapshot ---- */
L.sortSteps = function (list, algo) {
  var a = list.slice(), n = a.length, steps = [], cmp = 0, swp = 0, pass = 0;
  var push = function (kind, hi, msg, fixed) {
    steps.push({ kind: kind, arr: a.slice(), hi: hi || [], msg: msg, fixed: fixed || [], pass: pass, comparisons: cmp, swaps: swp });
  };
  var range = function (f, t) { var o = []; for (var i = f; i <= t; i++) o.push(i); return o; };
  push('start', [], 'Start: the list is unsorted. Press Step to begin.');
  var i, j;
  if (algo === 'insertion') {
    if (n) push('pass', [], 'The first item ' + a[0] + ' is a sorted list of one item.', [0]);
    for (i = 1; i < n; i++) {
      pass++;
      push('pass', [i], 'Pass ' + pass + ': take ' + a[i] + ' and insert it into the sorted part on its left.', range(0, i - 1));
      for (j = i; j > 0; j--) {
        cmp++;
        if (a[j - 1] > a[j]) {
          push('compare', [j - 1, j], 'Compare ' + a[j - 1] + ' and ' + a[j] + ': ' + a[j - 1] + ' > ' + a[j] + ', so move ' + a[j] + ' left.', range(0, i));
          var t = a[j - 1]; a[j - 1] = a[j]; a[j] = t; swp++;
          push('swap', [j - 1, j], 'Swap: ' + a[j - 1] + ' moves left of ' + a[j] + '.', range(0, i));
        } else {
          push('compare', [j - 1, j], 'Compare ' + a[j - 1] + ' and ' + a[j] + ': ' + a[j - 1] + ' <= ' + a[j] + ', so ' + a[j] + ' is in place. This pass stops early.', range(0, i));
          break;
        }
      }
      push('passend', [], 'Pass ' + pass + ' finished: items 0 to ' + i + ' are now in order.', range(0, i));
    }
    push('done', [], 'Sorted. ' + pass + ' passes, ' + cmp + ' comparisons, ' + swp + ' swaps.', range(0, n - 1));
    return steps;
  }
  /* bubble sort, with the early stop, and the range shrinking by one each pass */
  var stoppedEarly = false;
  for (i = 0; i < n - 1; i++) {
    pass++;
    var swapped = false, fixed = range(n - i, n - 1);
    for (j = 0; j < n - 1 - i; j++) {
      cmp++;
      if (a[j] > a[j + 1]) {
        push('compare', [j, j + 1], 'Pass ' + pass + ': compare ' + a[j] + ' and ' + a[j + 1] + ': ' + a[j] + ' > ' + a[j + 1] + ', so swap.', fixed);
        var tt = a[j]; a[j] = a[j + 1]; a[j + 1] = tt; swp++; swapped = true;
        push('swap', [j, j + 1], 'Swapped: ' + a[j] + ' and ' + a[j + 1] + ' are now in order.', fixed);
      } else {
        push('compare', [j, j + 1], 'Pass ' + pass + ': compare ' + a[j] + ' and ' + a[j + 1] + ': already in order, no swap.', fixed);
      }
    }
    if (!swapped) {
      push('passend', [], 'Pass ' + pass + ' made no swaps, so the list is sorted. Stop early: no more passes are needed.', range(0, n - 1));
      stoppedEarly = true; break;
    }
    push('passend', [], 'Pass ' + pass + ' finished with at least one swap: ' + a[n - 1 - i] + ' is now in its final place.', range(n - 1 - i, n - 1));
  }
  push('done', [], (stoppedEarly ? 'Sorted (stopped early). ' : 'Sorted. ') + pass + ' passes, ' + cmp + ' comparisons, ' + swp + ' swaps.', range(0, n - 1));
  return steps;
};

/* ---- searching ---- */
L.linearSteps = function (list, target) {
  var steps = [];
  for (var i = 0; i < list.length; i++) {
    var hit = list[i] === target;
    steps.push({ i: i, value: list[i], comparisons: i + 1, found: hit, msg: 'Is list[' + i + '] = ' + list[i] + ' equal to ' + target + '? ' + (hit ? 'Yes: found at index ' + i + '.' : 'No, move to the next item.') });
    if (hit) return steps;
  }
  steps.push({ i: -1, comparisons: list.length, found: false, done: true, msg: 'The end of the list is reached: ' + target + ' is not in the list (' + list.length + ' comparisons).' });
  return steps;
};
L.binarySteps = function (list, target) {
  var low = 0, high = list.length - 1, steps = [], cmp = 0;
  while (low <= high) {
    var mid = Math.floor((low + high) / 2), v = list[mid]; cmp++;
    var st = { low: low, high: high, mid: mid, value: v, comparisons: cmp };
    var w = 'low = ' + low + ', high = ' + high + ', mid = (' + low + ' + ' + high + ') DIV 2 = ' + mid + '. list[' + mid + '] = ' + v + '. ';
    if (v === target) { st.found = true; st.msg = w + v + ' = ' + target + ': found at index ' + mid + '.'; steps.push(st); return steps; }
    if (v < target) { st.msg = w + v + ' < ' + target + ', so the target is on the right: low = mid + 1 = ' + (mid + 1) + '.'; low = mid + 1; }
    else { st.msg = w + v + ' > ' + target + ', so the target is on the left: high = mid - 1 = ' + (mid - 1) + '.'; high = mid - 1; }
    steps.push(st);
  }
  steps.push({ low: low, high: high, mid: -1, comparisons: cmp, found: false, done: true, msg: 'low = ' + low + ' is now greater than high = ' + high + ', so ' + target + ' is not in the list (' + cmp + ' comparisons).' });
  return steps;
};

/* ---- abstract data types ---- */
L.newStack = function (size) { var d = []; for (var i = 0; i < size; i++) d.push(null); return { data: d, top: -1, size: size }; };
L.push = function (s, v) {
  if (s.top === s.size - 1) return { ok: false, msg: 'Stack full: TopOfStack = ' + s.top + ' is the last place, so ' + v + ' cannot be pushed (stack overflow).' };
  s.top++; s.data[s.top] = v;
  return { ok: true, msg: 'Push ' + v + ': TopOfStack becomes ' + s.top + ', then Stack[' + s.top + '] = ' + v + '.' };
};
L.pop = function (s) {
  if (s.top === -1) return { ok: false, msg: 'Stack empty: TopOfStack = -1, so there is nothing to pop (stack underflow).' };
  var v = s.data[s.top]; s.data[s.top] = null; s.top--;
  return { ok: true, value: v, msg: 'Pop: returns ' + v + ' from Stack[' + (s.top + 1) + '], then TopOfStack becomes ' + s.top + '.' };
};
L.newQueue = function (size) { var d = []; for (var i = 0; i < size; i++) d.push(null); return { data: d, front: 0, rear: -1, count: 0, size: size }; };
L.enqueue = function (q, v) {
  if (q.count === q.size) return { ok: false, msg: 'Queue full: Count = ' + q.count + ' equals the size ' + q.size + ', so ' + v + ' cannot be added.' };
  q.rear = (q.rear + 1) % q.size; q.data[q.rear] = v; q.count++;
  return { ok: true, msg: 'Enqueue ' + v + ': Rear = (Rear + 1) MOD ' + q.size + ' = ' + q.rear + ', Queue[' + q.rear + '] = ' + v + ', Count = ' + q.count + '.' };
};
L.dequeue = function (q) {
  if (q.count === 0) return { ok: false, msg: 'Queue empty: Count = 0, so there is nothing to remove.' };
  var v = q.data[q.front]; q.data[q.front] = null; var old = q.front;
  q.front = (q.front + 1) % q.size; q.count--;
  return { ok: true, value: v, msg: 'Dequeue: returns ' + v + ' from Queue[' + old + '], Front = (Front + 1) MOD ' + q.size + ' = ' + q.front + ', Count = ' + q.count + '.' };
};
L.newList = function (size) {
  var d = [], nx = [];
  for (var i = 0; i < size; i++) { d.push(null); nx.push(i + 1 < size ? i + 1 : -1); }
  return { data: d, next: nx, start: -1, free: 0, size: size };
};
L.listOrder = function (l) { var o = [], c = l.start, g = 0; while (c !== -1 && g++ < l.size + 1) { o.push(c); c = l.next[c]; } return o; };
L.listInsert = function (l, v) {
  if (l.free === -1) return { ok: false, msg: 'List full: FreeListPointer = -1, so there is no free node for ' + v + '.' };
  var node = l.free, prev = -1, cur = l.start, look = [];
  l.free = l.next[node]; l.data[node] = v;
  while (cur !== -1 && l.data[cur] < v) { look.push(l.data[cur]); prev = cur; cur = l.next[cur]; }
  l.next[node] = cur;
  if (prev === -1) l.start = node; else l.next[prev] = node;
  return { ok: true, node: node, msg: 'Insert ' + v + ': take free node ' + node + ' (FreeListPointer moves to ' + l.free + '), store ' + v + ' in Data[' + node + ']. ' +
    (prev === -1 ? 'It is the smallest, so StartPointer = ' + node + '.' : 'It goes after ' + l.data[prev] + ' (node ' + prev + '), so NextPointer[' + prev + '] = ' + node + '.') + ' NextPointer[' + node + '] = ' + cur + '.' };
};
L.listDelete = function (l, v) {
  var prev = -1, cur = l.start;
  while (cur !== -1 && l.data[cur] !== v) { prev = cur; cur = l.next[cur]; }
  if (cur === -1) return { ok: false, msg: v + ' is not in the list, so nothing is deleted.' };
  if (prev === -1) l.start = l.next[cur]; else l.next[prev] = l.next[cur];
  l.next[cur] = l.free; l.free = cur;
  return { ok: true, msg: 'Delete ' + v + ' (node ' + cur + '): ' + (prev === -1 ? 'StartPointer = ' + l.start : 'NextPointer[' + prev + '] = ' + l.next[prev]) + '. Node ' + cur + ' goes to the front of the free list: FreeListPointer = ' + cur + '.' };
};

/* ---- binary search tree ---- */
L.newTree = function () { return { nodes: [], root: -1 }; };
L.treeInsert = function (t, v) {
  if (t.root === -1) { t.nodes.push({ d: v, l: -1, r: -1 }); t.root = 0; return { ok: true, idx: 0, path: [], msg: v + ' becomes the root (index 0).' }; }
  var cur = t.root, path = [];
  for (;;) {
    var nd = t.nodes[cur];
    if (v === nd.d) return { ok: false, path: path, msg: v + ' is already in the tree; this tree holds no duplicates.' };
    path.push(nd.d);
    var dir = v < nd.d ? 'l' : 'r';
    if (nd[dir] === -1) {
      t.nodes.push({ d: v, l: -1, r: -1 });
      var idx = t.nodes.length - 1; nd[dir] = idx;
      return { ok: true, idx: idx, path: path, msg: 'Insert ' + v + ': compare with ' + path.join(', ') + ', going ' + (dir === 'l' ? 'left' : 'right') + ' each time as needed. ' + v + ' is stored at index ' + idx + ' as the ' + (dir === 'l' ? 'left' : 'right') + ' child of ' + nd.d + '.' };
    }
    cur = nd[dir];
  }
};
L.treeOrder = function (t, kind) {
  var out = [];
  (function go(i) {
    if (i === -1) return;
    var n = t.nodes[i];
    if (kind === 'pre') out.push(i);
    go(n.l);
    if (kind === 'in') out.push(i);
    go(n.r);
    if (kind === 'post') out.push(i);
  })(t.root);
  return out;
};
L.treeLayout = function (t) {
  var pos = {}, rank = 0, depthMax = 0;
  (function go(i, d) {
    if (i === -1) return;
    go(t.nodes[i].l, d + 1);
    pos[i] = { x: rank++, y: d }; if (d > depthMax) depthMax = d;
    go(t.nodes[i].r, d + 1);
  })(t.root, 0);
  return { pos: pos, width: rank, depth: depthMax };
};

/* ---- Reverse Polish ---- */
var PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 };
L.rpnTokens = function (s) {
  var t = [], i = 0, c;
  while (i < s.length) {
    c = s.charAt(i);
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) { var j = i; while (j < s.length && /[0-9.]/.test(s.charAt(j))) j++; var w = s.slice(i, j); if (!/^\d+(\.\d+)?$/.test(w)) throw new Error('"' + w + '" is not a valid number.'); t.push({ k: 'num', v: w }); i = j; continue; }
    if (/[A-Za-z]/.test(c)) { t.push({ k: 'var', v: c }); i++; continue; }
    if (PREC[c]) { t.push({ k: 'op', v: c }); i++; continue; }
    if (c === '×') { t.push({ k: 'op', v: '*' }); i++; continue; }
    if (c === '÷') { t.push({ k: 'op', v: '/' }); i++; continue; }
    if (c === '(' || c === ')') { t.push({ k: c, v: c }); i++; continue; }
    throw new Error('The character "' + c + '" cannot be used. Use numbers, single letters, + - * / ^ and brackets.');
  }
  return t;
};
L.toRPN = function (src) {
  try {
    var toks = L.rpnTokens(src || '');
    if (!toks.length) throw new Error('Type an expression, for example (3+4)*2.');
    var out = [], stack = [], steps = [], prevOperand = false, depthOpen = 0;
    var snap = function (tk, act) { steps.push({ token: tk.v, action: act, output: out.slice(), stack: stack.slice() }); };
    toks.forEach(function (tk) {
      if (tk.k === 'num' || tk.k === 'var') {
        if (prevOperand) throw new Error('An operator is missing before ' + tk.v + '.');
        out.push(tk.v); prevOperand = true; snap(tk, 'Operand: add to the output.');
      } else if (tk.k === 'op') {
        if (!prevOperand) throw new Error('The operator ' + tk.v + ' has no operand on its left (this tool does not use unary minus).');
        var popped = [];
        while (stack.length) {
          var top = stack[stack.length - 1];
          if (top === '(') break;
          if (PREC[top] > PREC[tk.v] || (PREC[top] === PREC[tk.v] && tk.v !== '^')) { out.push(stack.pop()); popped.push(top); } else break;
        }
        stack.push(tk.v); prevOperand = false;
        snap(tk, popped.length ? 'Operator: ' + popped.join(' ') + ' has higher or equal precedence, so move it to the output; then push ' + tk.v + '.' : 'Operator: push onto the stack' + (stack.length > 1 && stack[stack.length - 2] !== '(' ? ' (higher precedence than the one below).' : '.'));
      } else if (tk.k === '(') {
        if (prevOperand) throw new Error('An operator is missing before "(".');
        stack.push('('); depthOpen++; snap(tk, 'Left bracket: push onto the stack.');
      } else {
        if (!prevOperand) throw new Error('Something is missing before ")": there is no operand after the previous operator or bracket.');
        if (!depthOpen) throw new Error('There is a ")" with no matching "(".');
        while (stack[stack.length - 1] !== '(') out.push(stack.pop());
        stack.pop(); depthOpen--; snap(tk, 'Right bracket: move operators to the output until "(", then discard the bracket.');
      }
    });
    if (!prevOperand) throw new Error('The expression ends with an operator; an operand is missing.');
    if (depthOpen) throw new Error('A closing bracket ")" is missing.');
    var rest = stack.slice();
    while (stack.length) out.push(stack.pop());
    steps.push({ token: 'end', action: rest.length ? 'End of input: move the remaining operators (' + rest.slice().reverse().join(' ') + ') to the output.' : 'End of input: the stack is empty.', output: out.slice(), stack: [] });
    return { ok: true, output: out, steps: steps, text: out.join(' ') };
  } catch (e) { return { ok: false, error: e.message }; }
};
L.evalRPN = function (out) {
  var st = [], steps = [];
  for (var i = 0; i < out.length; i++) {
    var tk = out[i], act;
    if (/^\d/.test(tk)) { st.push(parseFloat(tk)); act = 'Push ' + tk + '.'; }
    else {
      var b = st.pop(), a = st.pop(), r;
      if (tk === '+') r = a + b; else if (tk === '-') r = a - b; else if (tk === '*') r = a * b;
      else if (tk === '/') { if (b === 0) return { ok: false, error: 'Division by zero: ' + a + ' / 0.', steps: steps }; r = a / b; }
      else r = Math.pow(a, b);
      st.push(r); act = 'Pop ' + b + ' then ' + a + ': ' + a + ' ' + tk + ' ' + b + ' = ' + fmt(r, 6) + '. Push ' + fmt(r, 6) + '.';
    }
    steps.push({ token: tk, action: act, stack: st.slice() });
  }
  return { ok: true, value: st[0], steps: steps };
};

/* ---- IPv4 ---- */
L.parseIPv4 = function (s) {
  s = (s || '').trim();
  var p = s.split('.');
  if (p.length !== 4) return null;
  var o = [];
  for (var i = 0; i < 4; i++) {
    if (!/^\d{1,3}$/.test(p[i])) return null;
    var v = parseInt(p[i], 10);
    if (v > 255) return null;
    o.push(v);
  }
  return o;
};
L.ipToInt = function (o) { return o[0] * 16777216 + o[1] * 65536 + o[2] * 256 + o[3]; };
L.intToIp = function (n) { return [Math.floor(n / 16777216) % 256, Math.floor(n / 65536) % 256, Math.floor(n / 256) % 256, n % 256]; };
L.prefixMask = function (p) { return p === 0 ? 0 : (p === 32 ? 4294967295 : (4294967296 - Math.pow(2, 32 - p))); };
L.parseMask = function (s) {
  s = (s || '').trim();
  if (/^\/?\d{1,2}$/.test(s)) { var p = parseInt(s.replace('/', ''), 10); if (p > 32) return { error: 'A prefix length must be from 0 to 32.' }; return { prefix: p }; }
  var o = L.parseIPv4(s);
  if (!o) return { error: 'The mask must look like 255.255.255.0 or /24.' };
  var n = L.ipToInt(o), inv = 4294967295 - n;
  if ((inv + 1) % 2 !== 0 && inv !== 0) return { error: 'That is not a valid subnet mask: it must be a run of 1s followed by 0s.' };
  var p2 = 32 - Math.round(Math.log(inv + 1) / Math.LN2);
  if (L.prefixMask(p2) !== n) return { error: 'That is not a valid subnet mask: it must be a run of 1s followed by 0s.' };
  return { prefix: p2 };
};
L.ipBinary = function (o) { return o.map(function (x) { return L.toBits(x, 8); }).join('.'); };
L.ipInfo = function (addr, maskStr) {
  var o = L.parseIPv4(addr);
  if (!o) return { ok: false, error: '"' + (addr || '').trim() + '" is not a valid IPv4 address. It needs four numbers from 0 to 255 separated by dots, such as 192.168.1.130.' };
  var m = L.parseMask(maskStr);
  if (m.error) return { ok: false, error: m.error };
  var p = m.prefix, a = L.ipToInt(o), mk = L.prefixMask(p), size = Math.pow(2, 32 - p);
  var net = Math.floor(a / size) * size, bc = net + size - 1, host = a - net;
  var hosts = Math.max(0, size - 2);
  var kind, why;
  if (o[0] === 10) { kind = 'private'; why = 'It is in 10.0.0.0 to 10.255.255.255.'; }
  else if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) { kind = 'private'; why = 'It is in 172.16.0.0 to 172.31.255.255.'; }
  else if (o[0] === 192 && o[1] === 168) { kind = 'private'; why = 'It is in 192.168.0.0 to 192.168.255.255.'; }
  else if (o[0] === 127) { kind = 'loopback'; why = '127.x.x.x is the loopback range (this computer talking to itself).'; }
  else if (o[0] === 169 && o[1] === 254) { kind = 'link-local'; why = '169.254.x.x is link-local: given automatically when no DHCP server answers.'; }
  else { kind = 'public'; why = 'It is not in any of the private ranges (10.x.x.x, 172.16 to 172.31, 192.168.x.x).'; }
  return {
    ok: true, octets: o, prefix: p, mask: L.intToIp(mk), network: L.intToIp(net), broadcast: L.intToIp(bc), hostId: L.intToIp(host),
    first: hosts ? L.intToIp(net + 1) : null, last: hosts ? L.intToIp(bc - 1) : null, hostBits: 32 - p, hosts: hosts, kind: kind, why: why
  };
};

/* ---- hash table ---- */
L.hashSlot = function (key, n) { return ((key % n) + n) % n; };
L.hashInsert = function (t, key) {
  var n = t.length, home = L.hashSlot(key, n), probes = [];
  if (t.indexOf(key) >= 0) return { ok: false, dup: true, home: home, probes: [], msg: key + ' is already in the table.' };
  for (var k = 0; k < n; k++) {
    var s = (home + k) % n; probes.push(s);
    if (t[s] === null) { t[s] = key; return { ok: true, home: home, slot: s, probes: probes, collisions: k }; }
  }
  return { ok: false, full: true, home: home, probes: probes, msg: 'The table is full: every slot has been tried, so ' + key + ' cannot be stored.' };
};
L.hashSearch = function (t, key) {
  var n = t.length, home = L.hashSlot(key, n), probes = [];
  for (var k = 0; k < n; k++) {
    var s = (home + k) % n; probes.push(s);
    if (t[s] === key) return { found: true, slot: s, home: home, probes: probes };
    if (t[s] === null) return { found: false, home: home, probes: probes, empty: s };
  }
  return { found: false, home: home, probes: probes };
};

L.names = ['binary', 'float', 'filesize', 'rle', 'logic', 'kmap', 'shift', 'parity', 'sort', 'search', 'adt', 'tree', 'rpn', 'ip', 'hash'];

if (typeof module !== 'undefined' && module.exports) module.exports = L;
if (typeof document === 'undefined') return;

/* ====================================================== Part 2: interface */
var W = {};
var timers = [];

function h(tag, a, kids) {
  var e = document.createElement(tag), k;
  if (a) for (k in a) {
    var v = a[k];
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids);
  return e;
}
function add(e, kids) {
  if (kids === null || kids === undefined || kids === false) return;
  if (!Array.isArray(kids)) kids = [kids];
  kids.forEach(function (c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) add(e, c);
    else e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  });
}
function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
function fill(e, kids) { clear(e); add(e, kids); return e; }
function keep(box, fn) {
  var a = document.activeElement, k = a && box.contains(a) && a.getAttribute('data-k');
  fn();
  if (k) { var n = box.querySelector('[data-k="' + k + '"]'); if (n) n.focus(); }
}
function btn(text, on, cls, extra) {
  var a = { type: 'button', class: 'ctl-btn csw-btn' + (cls ? ' ' + cls : ''), onclick: on, text: text };
  if (extra) for (var k in extra) a[k] = extra[k];
  return h('button', a);
}
function field(label, input, cls) { return h('label', { class: 'csw-field' + (cls ? ' ' + cls : '') }, [h('span', { class: 'csw-lab', text: label }), input]); }
function num(val, min, max, on, extra) {
  var a = { type: 'number', inputmode: 'numeric', class: 'csw-in', value: val, min: min, max: max, oninput: on };
  if (extra) for (var k in extra) a[k] = extra[k];
  return h('input', a);
}
function textIn(val, on, extra) {
  var a = { type: 'text', class: 'csw-in', value: val, oninput: on, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' };
  if (extra) for (var k in extra) a[k] = extra[k];
  return h('input', a);
}
function seg(label, opts, cur, on) {
  var box = h('div', { class: 'csw-seg', role: 'group', 'aria-label': label });
  var bs = opts.map(function (o) {
    var b = h('button', { type: 'button', class: 'ctl-btn csw-btn', 'aria-pressed': String(o[0] === cur), text: o[1], onclick: function () { set(o[0]); on(o[0]); } });
    b._v = o[0]; return b;
  });
  function set(v) { bs.forEach(function (b) { var on_ = b._v === v; b.setAttribute('aria-pressed', String(on_)); b.classList.toggle('is-on', on_); }); }
  set(cur); add(box, bs); box.set = set;
  return box;
}
function kv(rows) {
  var d = h('dl', { class: 'csw-kv' });
  rows.forEach(function (r) { if (r) { d.appendChild(h('dt', { text: r[0] })); d.appendChild(h('dd', null, r[1])); } });
  return d;
}
function work(lines) { return h('div', { class: 'csw-work' }, lines.map(function (l) { return h('div', null, l); })); }
function note(t, cls) { return h('p', { class: 'csw-note' + (cls ? ' ' + cls : ''), text: t }); }
function table(head, rows, cls, cellCls) {
  var t = h('table', { class: 'csw-tbl' + (cls ? ' ' + cls : '') });
  if (head) t.appendChild(h('thead', null, h('tr', null, head.map(function (x) { return h('th', { scope: 'col', text: x }); }))));
  var tb = h('tbody');
  rows.forEach(function (r, i) {
    tb.appendChild(h('tr', { class: r.cls }, (r.cells || r).map(function (c, j) { return h(j === 0 && r.rowHead ? 'th' : 'td', r.rowHead && j === 0 ? { scope: 'row' } : null, c); })));
  });
  t.appendChild(tb);
  return t;
}
function scroll(el_) { return h('div', { class: 'csw-scroll', tabindex: '0', role: 'group', 'aria-label': 'Table (scrolls sideways)' }, el_); }
function shell(el, title, task) {
  el.classList.add('csw');
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', title);
  clear(el);
  var head = h('div', { class: 'csw-head' }, [h('span', { class: 'csw-title', text: title }), h('p', { class: 'csw-task', text: task })]);
  var body = h('div', { class: 'csw-body' });
  var out = h('div', { class: 'csw-out', 'aria-live': 'polite' });
  add(el, [head, body, out]);
  return { body: body, out: out };
}
function bitStr(a) { return a.join(''); }
function bitCols(bits, prefixKey, onFlip, labels, group) {
  /* a row of bit buttons with place values above, grouped in fours so they wrap in 4s */
  var box = h('div', { class: 'csw-bits' });
  var n = bits.length, g = group || 4, cur = null;
  bits.forEach(function (b, i) {
    if (i % g === 0) { cur = h('div', { class: 'csw-nib' }); box.appendChild(cur); }
    var lab = labels ? labels[i] : '';
    cur.appendChild(h('div', { class: 'csw-bitcol' + (i === 1 && labels && labels.point ? ' csw-point' : '') }, [
      h('span', { class: 'csw-pv', 'aria-hidden': 'true', text: lab }),
      h('button', { type: 'button', class: 'csw-bit' + (b === '1' || b === 1 ? ' on' : ''), 'data-k': prefixKey + i, 'aria-pressed': String(b === '1' || b === 1), 'aria-label': 'Bit ' + (n - 1 - i) + ' is ' + b + (labels ? ', place value ' + lab : '') + '. Press to flip.', text: String(b), onclick: function () { onFlip(i); } })
    ]));
  });
  return box;
}

/* ---------- binary ---------- */
W.binary = function (el) {
  var S = { n: 8, bits: '01001101'.split('') };
  var P = shell(el, 'Binary converter', 'Click the bits (or type a denary number) and read the same value in other forms.');
  var inp = textIn('77', function () {
    var t = inp.value.trim();
    if (!/^-?\d+$/.test(t)) { err.textContent = t ? 'Type a whole number.' : ''; return; }
    var v = parseInt(t, 10), lo = -Math.pow(2, S.n - 1), hi = Math.pow(2, S.n) - 1;
    if (v < lo || v > hi) { err.textContent = S.n + ' bits hold ' + lo + ' to ' + hi + ' (' + lo + ' to ' + (Math.pow(2, S.n - 1) - 1) + ' as two’s complement).'; return; }
    err.textContent = ''; S.bits = L.toBits(v, S.n).split(''); draw(true);
  }, { inputmode: 'numeric' });
  var err = h('span', { class: 'csw-err', role: 'status' });
  var size = seg('Number of bits', [[8, '8 bits'], [16, '16 bits']], 8, function (n) {
    var s = bitStr(S.bits); S.n = n; S.bits = (n > s.length ? pad(s, n) : s.slice(s.length - n)).split(''); draw();
  });
  var row = h('div', { class: 'csw-bitsbox' });
  add(P.body, [h('div', { class: 'csw-row' }, [size, field('Denary number', inp)]), err, row]);
  function draw(fromInput) {
    var b = bitStr(S.bits), n = S.n;
    keep(row, function () {
      fill(row, bitCols(S.bits, 'b', function (i) { S.bits[i] = S.bits[i] === '1' ? '0' : '1'; draw(); }, L.placeValues(n)));
    });
    if (!fromInput) { inp.value = String(L.unsigned(b)); err.textContent = ''; }
    var bcd = L.bcd(b), nb = L.nibbles(b);
    fill(P.out, kv([
      ['Unsigned denary', [h('code', { text: L.unsignedWorking(b) })]],
      ['Hexadecimal', [h('code', { text: nb.join(' ') + ' → ' + nb.map(function (x) { return parseInt(x, 2).toString(16).toUpperCase(); }).join(' ') }), ' = ', h('strong', { text: L.hex(b) })]],
      ["Two’s complement", [h('code', { text: b.charAt(0) === '1' ? L.twosWorking(b) : L.unsignedWorking(b) }), b.charAt(0) === '1' ? ' (the left bit is −' + Math.pow(2, n - 1) + ')' : ' (left bit is 0, so it is positive)']],
      ['BCD', bcd.valid ? [h('code', { text: nb.join(' ') + ' → ' + bcd.digits.join(' ') }), ' = ', h('strong', { text: bcd.text })] : [h('code', { text: nb.join(' ') }), ' is not valid BCD: ' + nb.filter(function (x) { return parseInt(x, 2) > 9; }).map(function (x) { return x + ' = ' + parseInt(x, 2); }).join(', ') + ' is more than 9.']]
    ]));
  }
  draw();
};

/* ---------- float ---------- */
W.float = function (el) {
  var S = { m: '00110100'.split(''), e: '0100'.split(''), last: null };
  var P = shell(el, 'Floating-point number', 'Set the mantissa and exponent bits, then press Normalise to see the shifts.');
  var mSel = h('select', { class: 'csw-in', onchange: function () { resize('m', +mSel.value); } }, [6, 8, 10, 12].map(function (n) { return h('option', { value: n, text: n, selected: n === 8 }); }));
  var eSel = h('select', { class: 'csw-in', onchange: function () { resize('e', +eSel.value); } }, [3, 4, 5, 6].map(function (n) { return h('option', { value: n, text: n, selected: n === 4 }); }));
  function resize(w, n) {
    var cur = bitStr(S[w]), z = '';
    if (n <= cur.length) cur = w === 'm' ? cur.slice(0, n) : cur.slice(cur.length - n);
    else { while (z.length < n - cur.length) z += (w === 'm' ? '0' : cur.charAt(0)); cur = w === 'm' ? cur + z : z + cur; }
    S[w] = cur.split(''); S.last = null; draw();
  }
  var mBox = h('div', { class: 'csw-bitsbox' }), eBox = h('div', { class: 'csw-bitsbox' });
  var nb = btn('Normalise', function () {
    var r = L.normalise(bitStr(S.m), bitStr(S.e));
    S.last = r; S.m = r.m.split(''); S.e = r.e.split(''); draw();
  }, 'ctl-btn-solid');
  add(P.body, [
    h('div', { class: 'csw-row' }, [field('Mantissa bits', mSel), field('Exponent bits', eSel), nb]),
    h('p', { class: 'csw-sub', text: 'Mantissa (binary point after the first bit)' }), mBox,
    h('p', { class: 'csw-sub', text: 'Exponent (two’s complement whole number)' }), eBox
  ]);
  function draw() {
    var m = bitStr(S.m), e = bitStr(S.e), mn = m.length, en = e.length;
    var ml = [], i;
    for (i = 0; i < mn; i++) ml.push(i === 0 ? '−1' : (i === 1 ? '½' : (i === 2 ? '¼' : '1/' + Math.pow(2, i))));
    ml.point = true;
    var el_ = []; for (i = 0; i < en; i++) el_.push(i === 0 ? '−' + Math.pow(2, en - 1) : String(Math.pow(2, en - 1 - i)));
    keep(mBox, function () { fill(mBox, bitCols(S.m, 'm', function (k) { S.m[k] = S.m[k] === '1' ? '0' : '1'; S.last = null; draw(); }, ml)); });
    keep(eBox, function () { fill(eBox, bitCols(S.e, 'e', function (k) { S.e[k] = S.e[k] === '1' ? '0' : '1'; S.last = null; draw(); }, el_)); });
    var f = L.floatValue(m, e), norm = L.isNormalised(m), rows;
    var steps = null;
    if (S.last) {
      steps = [h('p', { class: 'csw-sub', text: 'Normalising' })];
      var ln = S.last.steps.map(function (s, k) {
        return k === 0 ? 'Start: ' + s.m.charAt(0) + '.' + s.m.slice(1) + '  exponent ' + s.ev
          : 'Shift left 1: ' + s.m.charAt(0) + '.' + s.m.slice(1) + '  exponent ' + (S.last.steps[k - 1].ev) + ' − 1 = ' + s.ev;
      });
      if (!S.last.changed) ln.push(S.last.note || 'Already normalised: the first two bits differ, so there is nothing to shift.');
      else ln.push('Now the first two bits differ (' + S.last.m.slice(0, 2) + '). Same value, one exponent step lower for each shift.');
      if (S.last.note && S.last.changed) ln.push(S.last.note);
      steps.push(work(ln));
    }
    fill(P.out, [kv([
      ['Mantissa', [h('code', { text: m.charAt(0) + '.' + m.slice(1) + ' = ' + L.fracWorking(m) })]],
      ['Exponent', [h('code', { text: e + ' = ' + (e.charAt(0) === '1' ? L.twosWorking(e) : L.unsignedWorking(e)) })]],
      ['Number', [h('code', { text: fmt(f.mantissa, 8) + ' × 2^' + f.exponent + ' = ' }), h('strong', { text: fmt(f.value, 8) })]],
      ['Normalised?', !/1/.test(m) ? 'Zero: the mantissa is all 0s.' : (norm ? 'Yes: the first two bits are ' + m.slice(0, 2) + ', which differ.' : 'No: the first two bits are ' + m.slice(0, 2) + ', which are the same. Press Normalise.')]
    ]), steps]);
    nb.disabled = norm || !/1/.test(m);
  }
  draw();
};

/* ---------- filesize ---------- */
W.filesize = function (el) {
  var S = { mode: 'image' };
  var P = shell(el, 'File size calculator', 'Choose Image or Sound, type the numbers, and read the size and the working.');
  var tabs = seg('File type', [['image', 'Image'], ['sound', 'Sound']], 'image', function (m) { S.mode = m; build(); });
  var form = h('div', { class: 'csw-row' }), I = {};
  add(P.body, [tabs, form]);
  function field_(k, label, v) { I[k] = num(v, 1, null, draw, { step: 'any', inputmode: 'decimal' }); return field(label, I[k]); }
  function build() {
    clear(form);
    if (S.mode === 'image') add(form, [field_('w', 'Width (pixels)', 1920), field_('h', 'Height (pixels)', 1080), field_('d', 'Colour depth (bits)', 24)]);
    else add(form, [field_('r', 'Sample rate (Hz)', 44100), field_('s', 'Sampling resolution (bits)', 16), field_('t', 'Length (seconds)', 60), field_('c', 'Channels', 2)]);
    draw();
  }
  function draw() {
    var v = {}, ok = true;
    Object.keys(I).forEach(function (k) { v[k] = parseFloat(I[k].value); if (!(v[k] > 0)) ok = false; });
    if (!ok) { fill(P.out, note('Type a number greater than 0 in every box.', 'csw-err')); return; }
    var bits, line, extra;
    if (S.mode === 'image') {
      bits = L.imageBits(v.w, v.h, v.d);
      line = fmt(v.w) + ' × ' + fmt(v.h) + ' × ' + fmt(v.d) + ' = ' + fmt(bits) + ' bits';
      extra = ['Colours', 'Number of colours = 2^' + fmt(v.d) + ' = ' + fmt(Math.pow(2, v.d))];
    } else {
      bits = L.soundBits(v.r, v.s, v.t, v.c);
      line = fmt(v.r) + ' × ' + fmt(v.s) + ' × ' + fmt(v.t) + ' × ' + fmt(v.c) + ' = ' + fmt(bits) + ' bits';
      extra = ['Sample values', 'Different values per sample = 2^' + fmt(v.s) + ' = ' + fmt(Math.pow(2, v.s))];
    }
    var z = L.sizes(bits), ln = [line, '÷ 8 = ' + fmt(z.bytes) + ' bytes', '÷ 1024 = ' + fmt(z.kib) + ' KiB'];
    if (z.kib >= 512) ln.push('÷ 1024 = ' + fmt(z.mib) + ' MiB');
    if (z.mib >= 512) ln.push('÷ 1024 = ' + fmt(z.gib) + ' GiB');
    fill(P.out, [work(ln), kv([extra]), note(S.mode === 'image' ? 'Size = width × height × colour depth. Metadata and compression are ignored.' : 'Size = sample rate × resolution × seconds × channels. Metadata and compression are ignored.')]);
  }
  build();
};

/* ---------- rle ---------- */
W.rle = function (el) {
  var S = { mode: 'text', pix: 'WWWWKKKRRWWWWWBB'.split(''), brush: 'K' };
  var P = shell(el, 'Run-length encoding', 'Type some text, or paint a row of pixels, and see it as counts and values.');
  var colours = { W: ['White', '#ffffff', '#111'], K: ['Black', '#111111', '#fff'], R: ['Red', '#c8323c', '#fff'], B: ['Blue', '#2d5fc4', '#fff'] };
  var tabs = seg('Input type', [['text', 'Text'], ['pix', 'Pixels']], 'text', function (m) { S.mode = m; build(); });
  var area = h('div'), inp = textIn('AAAABBBCCD', draw, { maxlength: 60, 'aria-label': 'Text to encode' });
  add(P.body, [tabs, area]);
  function build() {
    clear(area);
    if (S.mode === 'text') add(area, field('Text to compress (up to 60 characters)', inp));
    else {
      add(area, [h('p', { class: 'csw-sub', text: 'Choose a colour, then press pixels to paint them' }), h('div', { class: 'csw-row', role: 'group', 'aria-label': 'Colours' }, Object.keys(colours).map(function (k) {
        return h('button', { type: 'button', class: 'csw-swatch', 'data-k': 'c' + k, 'aria-pressed': String(S.brush === k), style: 'background:' + colours[k][1] + ';color:' + colours[k][2], 'aria-label': colours[k][0] + ' (' + k + ')', text: k, onclick: function () { S.brush = k; build(); } });
      })), h('div', { class: 'csw-pixrow', role: 'group', 'aria-label': 'Row of 16 pixels' })]);
      var pr = area.querySelector('.csw-pixrow');
      S.pix.forEach(function (c, i) {
        pr.appendChild(h('button', { type: 'button', class: 'csw-pix', 'data-k': 'p' + i, style: 'background:' + colours[c][1] + ';color:' + colours[c][2], 'aria-label': 'Pixel ' + (i + 1) + ' is ' + colours[c][0] + '. Press to paint ' + colours[S.brush][0] + '.', text: c, onclick: function () { S.pix[i] = S.brush; keep(area, build); } }));
      });
    }
    draw();
  }
  function draw() {
    var s = S.mode === 'text' ? inp.value : S.pix.join('');
    if (!s) { fill(P.out, note('Type at least one character.')); return; }
    var r = L.rleSaving(s);
    var rows = r.pairs.map(function (p) { return [String(p[0]), p[1], p[0] + p[1]]; });
    var verdict = r.saved > 0 ? 'Saves ' + r.saved + ' character' + (r.saved === 1 ? '' : 's') + ' (' + r.percent + '%).' : (r.saved === 0 ? 'No saving: the data has few repeats.' : 'Longer by ' + (-r.saved) + ' character' + (r.saved === -1 ? '' : 's') + ': run-length encoding does not suit data with few repeats.');
    fill(P.out, [
      kv([['Original', h('code', { text: s })], ['Encoded', [h('strong', { text: L.rleText(r.pairs) })]], ['Size', r.original + ' characters → ' + r.encoded + ' characters (a count and a value for each run). ' + verdict]]),
      scroll(table(['Run', 'Value', 'Pair'], rows.map(function (x, i) { return [String(i + 1) + ': ' + x[0] + ' × ' + x[1], x[1], x[2]]; }))),
      note('Each run is written as count then value, so ' + L.rleText(r.pairs) + ' stands for ' + r.pairs.map(function (p) { return p[0] + ' × ' + p[1]; }).join(', ') + '.')
    ]);
  }
  build();
};

/* ---------- logic ---------- */
W.logic = function (el) {
  var P = shell(el, 'Truth table maker', 'Type a logic expression and read its truth table, with a column for each bracket.');
  var inp = textIn('(A AND B) OR NOT C', draw, { 'aria-label': 'Logic expression', enterkeyhint: 'done' });
  var keys = h('div', { class: 'csw-row csw-keys', role: 'group', 'aria-label': 'Insert into the expression' },
    ['A', 'B', 'C', 'D', 'AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', '(', ')'].map(function (t) {
      return btn(t, function () {
        var s = inp.selectionStart == null ? inp.value.length : inp.selectionStart, e = inp.selectionEnd == null ? s : inp.selectionEnd;
        var ins = t.length > 1 ? ' ' + t + ' ' : t;
        inp.value = inp.value.slice(0, s) + ins + inp.value.slice(e);
        inp.value = inp.value.replace(/ {2,}/g, ' ');
        inp.focus(); draw();
      }, 'csw-key');
    }));
  add(P.body, [field('Expression (A B C D, AND OR NOT NAND NOR XOR, brackets; . + and ¬ also work)', inp), keys]);
  function draw() {
    var r = L.parseLogic(inp.value);
    if (!r.ok) { fill(P.out, note(r.error, 'csw-err')); return; }
    var tt = L.truthTable(r.ast, r.vars);
    var head = tt.vars.concat(tt.cols.map(function (c) { return c.label; }));
    var rows = tt.rows.map(function (row) { return { cells: row.inputs.concat(row.vals).map(String), cls: row.vals[row.vals.length - 1] ? 'is-one' : '' }; });
    var t = table(head, rows);
    fill(P.out, [scroll(t), note('Output column: ' + tt.cols[tt.cols.length - 1].label + '. It is 1 in ' + rows.filter(function (x) { return x.cls; }).length + ' of ' + rows.length + ' rows (shaded). NOT binds tightest, then AND, then XOR, then OR; use brackets to be sure.')]);
  }
  draw();
};

/* ---------- kmap ---------- */
var GCOL = ['#e0457b', '#2a9d8f', '#e9a23b', '#5b7fe0', '#8f5bd6', '#7aa32b'];
W.kmap = function (el) {
  var S = { n: 3, v: [1, 1, 1, 0, 0, 0, 1, 0] };
  var P = shell(el, 'Karnaugh map', 'Choose the number of variables, press cells to switch them between 0 and 1, and read the groups.');
  var sg = seg('Number of variables', [[2, '2 variables'], [3, '3 variables'], [4, '4 variables']], 3, function (n) {
    S.n = n; S.v = []; for (var i = 0; i < (1 << n); i++) S.v.push(0);
    if (n === 2) S.v = [1, 1, 0, 0]; if (n === 4) S.v = [1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0];
    draw();
  });
  var gridBox = h('div', { class: 'csw-scroll' });
  add(P.body, [h('div', { class: 'csw-row' }, [sg, btn('Clear', function () { S.v = S.v.map(function () { return 0; }); draw(); }), btn('Fill with 1s', function () { S.v = S.v.map(function () { return 1; }); draw(); })]), gridBox]);
  function draw() {
    var n = S.n, lay = L.kmapLayout(n), mins = [];
    S.v.forEach(function (x, i) { if (x) mins.push(i); });
    var sol = L.kmapSolve(mins, n);
    var cellG = {};
    sol.cover.forEach(function (c, gi) { c.cells.forEach(function (m) { (cellG[m] = cellG[m] || []).push(gi); }); });
    keep(gridBox, function () {
      var t = h('table', { class: 'csw-tbl csw-kmap' });
      var corner = lay.rowVars + ' \\ ' + lay.colVars;
      t.appendChild(h('thead', null, h('tr', null, [h('th', { text: corner, scope: 'col' })].concat(lay.colLabels.map(function (c) { return h('th', { scope: 'col', text: c }); })))));
      var tb = h('tbody');
      lay.cells.forEach(function (row, r) {
        tb.appendChild(h('tr', null, [h('th', { scope: 'row', text: lay.rowLabels[r] })].concat(row.map(function (m) {
          var gs = cellG[m] || [], sh = gs.map(function (g, k) { return 'inset 0 0 0 ' + (3 + 3 * k) + 'px ' + GCOL[g % GCOL.length]; }).join(',');
          return h('td', null, h('button', { type: 'button', class: 'csw-kcell' + (S.v[m] ? ' on' : ''), 'data-k': 'k' + m, style: sh ? 'box-shadow:' + sh : null, 'aria-pressed': String(!!S.v[m]),
            'aria-label': 'Cell ' + m + ', ' + (lay.rowVars + '=' + lay.rowLabels[r] + ' ' + lay.colVars + '=' + lay.colLabels[row.indexOf(m)]) + ', value ' + S.v[m] + (gs.length ? ', in group ' + gs.map(function (g) { return g + 1; }).join(' and ') : ''),
            onclick: function () { S.v[m] = S.v[m] ? 0 : 1; draw(); } }, [String(S.v[m]), h('span', { class: 'csw-kn', 'aria-hidden': 'true', text: m })]));
        }))));
      });
      t.appendChild(tb);
      fill(gridBox, t);
    });
    var list = sol.cover.map(function (c, gi) {
      return h('li', null, [h('span', { class: 'csw-chip', style: 'background:' + GCOL[gi % GCOL.length], text: String(gi + 1), 'aria-hidden': 'true' }), 'Group ' + (gi + 1) + ': cells ' + c.cells.join(', ') + ' (' + c.cells.length + ' ones) → ' + c.term]);
    });
    var wrap = [];
    if (mins.length && mins.length < (1 << n) && sol.cover.some(function (c) { return c.cells.length > 1 && lay.cells.length; })) wrap.push(note('A group can wrap round the edges: the first and last row (or column) of the map are neighbours.'));
    fill(P.out, [
      kv([['Simplified', mins.length ? [h('strong', { text: 'X = ' + sol.expr })] : 'X = 0 (no 1s in the map).'], ['Shorthand', 'X = ' + sol.compact + '   (¬ is NOT, . is AND, + is OR)']]),
      list.length ? h('ul', { class: 'csw-list' }, list) : null,
      note('Groups are the fewest, largest blocks of 1s whose size is 1, 2, 4, 8 or 16 cells; each outline colour matches a group. Cell numbers are the minterm numbers.')
    ].concat(wrap));
  }
  draw();
};

/* ---------- shift ---------- */
W.shift = function (el) {
  var S = { reg: '00010110'.split(''), mask: '00001000'.split(''), op: 'lsl', kind: 'shift', n: 1 };
  var P = shell(el, 'Shifts and masks', 'Set the 8-bit register, then press an operation to see before and after.');
  var rb = h('div', { class: 'csw-bitsbox' }), mb = h('div', { class: 'csw-bitsbox' });
  var nSel = h('select', { class: 'csw-in', onchange: function () { S.n = +nSel.value; draw(); } }, [1, 2, 3, 4, 5, 6, 7].map(function (k) { return h('option', { value: k, text: k }); }));
  var ops = [['lsl', 'Logical left'], ['lsr', 'Logical right'], ['asl', 'Arithmetic left'], ['asr', 'Arithmetic right'], ['rol', 'Cyclic left'], ['ror', 'Cyclic right']];
  var mops = [['and', 'AND'], ['or', 'OR'], ['xor', 'XOR']];
  var opBtns = [];
  var mk = function (list, kind) {
    return list.map(function (o) {
      var b = btn(o[1], function () { S.kind = kind; S.op = o[0]; draw(); }, null, { 'aria-pressed': 'false' }); b._o = o[0]; b._kind = kind; opBtns.push(b); return b;
    });
  };
  var place = L.placeValues(8).map(String);
  add(P.body, [
    h('p', { class: 'csw-sub', text: 'Register' }), rb,
    h('div', { class: 'csw-row' }, [field('Places to shift', nSel)]),
    h('div', { class: 'csw-row', role: 'group', 'aria-label': 'Shifts' }, mk(ops, 'shift')),
    h('p', { class: 'csw-sub', text: 'Mask' }), mb,
    h('div', { class: 'csw-row', role: 'group', 'aria-label': 'Mask operations' }, mk(mops, 'mask')),
    h('div', { class: 'csw-row' }, [btn('Keep the result as the register', function () { S.reg = cur.after.split(''); draw(); }, 'ctl-btn-solid')])
  ]);
  var cur = null;
  function describe(before, after, lost) {
    var u = L.unsigned, t = L.twos, n = S.n, op = S.op, w = [];
    var pow = Math.pow(2, n);
    if (S.kind === 'mask') {
      var mask = bitStr(S.mask), ones = count1(mask), k = 7 - mask.indexOf('1');
      if (op === 'and') {
        w.push('AND keeps a bit only where the mask has a 1; every bit under a 0 in the mask is cleared.');
        if (ones === 1) w.push('The mask has one 1, at bit ' + k + ', so this tests bit ' + k + ': the result is ' + (u(after) === 0 ? 'zero, so bit ' + k + ' of the register is 0.' : 'not zero, so bit ' + k + ' of the register is 1.'));
      } else if (op === 'or') {
        w.push('OR sets a bit to 1 wherever the mask has a 1, and leaves the other bits as they were.');
        if (ones === 1) w.push('The mask has one 1, so this sets bit ' + k + ' to 1.');
      } else {
        w.push('XOR flips (toggles) each bit wherever the mask has a 1, and leaves the other bits as they were.');
        if (ones === 1) w.push('The mask has one 1, so this flips bit ' + k + '.');
      }
      return w;
    }
    var bn = op === 'lsl' ? 'Logical shift left' : op === 'lsr' ? 'Logical shift right' : op === 'asl' ? 'Arithmetic shift left' : op === 'asr' ? 'Arithmetic shift right' : op === 'rol' ? 'Cyclic shift left' : 'Cyclic shift right';
    if (op === 'lsl') {
      w.push(bn + ' by ' + n + ': bits move left, 0s fill the right. Unsigned ' + u(before) + ' → ' + u(after) + '.');
      w.push(/1/.test(lost) ? 'A 1 was shifted off the left (' + lost + '), so the answer is not ' + u(before) + ' × ' + pow + ': the value overflowed.' : 'No 1s were lost, so this multiplies by 2^' + n + ': ' + u(before) + ' × ' + pow + ' = ' + u(after) + '.');
    } else if (op === 'lsr') {
      w.push(bn + ' by ' + n + ': bits move right, 0s fill the left. Unsigned ' + u(before) + ' → ' + u(after) + '.');
      w.push('This divides by 2^' + n + ' and drops the remainder: ' + u(before) + ' DIV ' + pow + ' = ' + u(after) + (/1/.test(lost) ? ' (the bits lost on the right were ' + lost + ').' : '.'));
    } else if (op === 'asl') {
      w.push(bn + ' by ' + n + ': the same bit movement as a logical shift left. Two’s complement ' + t(before) + ' → ' + t(after) + '.');
      w.push(t(before) * pow === t(after) ? 'The sign is kept, so this multiplies by 2^' + n + ': ' + t(before) + ' × ' + pow + ' = ' + t(after) + '.' : 'The result is not ' + t(before) + ' × ' + pow + ' = ' + t(before) * pow + ': it needs more than 8 bits, so the sign bit has been overwritten (overflow).');
    } else if (op === 'asr') {
      w.push(bn + ' by ' + n + ': bits move right and the sign bit (' + before.charAt(0) + ') is copied in on the left. Two’s complement ' + t(before) + ' → ' + t(after) + '.');
      w.push('This divides by 2^' + n + ' rounding down, and keeps the number’s sign: ' + t(before) + ' ÷ ' + pow + ' → ' + t(after) + '.');
    } else {
      w.push(bn + ' by ' + n + ': each bit that leaves one end re-enters at the other end. Nothing is lost.');
      w.push('The pattern changes from ' + before + ' to ' + after + ' (unsigned ' + u(before) + ' → ' + u(after) + '); this is not a multiplication or division.');
    }
    return w;
  }
  function draw() {
    var before = bitStr(S.reg), r, opname;
    if (S.kind === 'shift') { r = L.shift(before, S.op, S.n); opname = ops.filter(function (o) { return o[0] === S.op; })[0][1] + ' ' + S.n; }
    else { r = { result: L.mask(before, bitStr(S.mask), S.op), lost: '' }; opname = S.op.toUpperCase() + ' with ' + bitStr(S.mask); }
    cur = { after: r.result };
    keep(rb, function () { fill(rb, bitCols(S.reg, 'r', function (i) { S.reg[i] = S.reg[i] === '1' ? '0' : '1'; draw(); }, place)); });
    keep(mb, function () { fill(mb, bitCols(S.mask, 'm', function (i) { S.mask[i] = S.mask[i] === '1' ? '0' : '1'; draw(); }, place)); });
    opBtns.forEach(function (b) { var on = b._kind === S.kind && b._o === S.op; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('is-on', on); });
    fill(P.out, [
      table(null, [{ rowHead: true, cells: ['Before', before, 'unsigned ' + L.unsigned(before) + ', two’s complement ' + L.twos(before)] }, { rowHead: true, cells: ['Operation', opname, ''] }, { rowHead: true, cells: ['After', r.result, 'unsigned ' + L.unsigned(r.result) + ', two’s complement ' + L.twos(r.result)] }], 'csw-shift'),
      work(describe(before, r.result, r.lost)),
      note('Bits are numbered from 0 on the right to 7 on the left.')
    ]);
    P.out.querySelectorAll('tbody td:nth-child(2)').forEach(function (c) { c.classList.add('csw-mono'); });
  }
  draw();
};

/* ---------- parity ---------- */
W.parity = function (el) {
  var S = { mode: 'even', tab: 'byte', data: '1001000'.split(''), base: ['1001000', '1000101', '1001100', '1001100', '1001111'], grid: null };
  var P = shell(el, 'Parity checker', 'Set the bits and see the parity bit, then flip one bit in the block to find the error.');
  var modeSeg = seg('Parity type', [['even', 'Even parity'], ['odd', 'Odd parity']], 'even', function (m) { S.mode = m; resetBlock(); draw(); });
  var tabs = seg('Part', [['byte', 'One byte'], ['block', 'Parity block']], 'byte', function (t) { S.tab = t; draw(); });
  var area = h('div', { class: 'csw-bitsbox' });
  add(P.body, [h('div', { class: 'csw-row' }, [tabs, modeSeg]), area]);
  function resetBlock() { S.sent = L.buildBlock(S.base, S.mode); S.grid = S.sent.slice(); }
  resetBlock();
  function draw() {
    var odd = S.mode === 'odd';
    if (S.tab === 'byte') {
      var d = bitStr(S.data), pb = L.parityBit(d, S.mode), ones = count1(d);
      var labs = ['6', '5', '4', '3', '2', '1', '0'];
      keep(area, function () {
        fill(area, [h('p', { class: 'csw-sub', text: 'Seven data bits (bit 6 to bit 0)' }), bitCols(S.data, 'd', function (i) { S.data[i] = S.data[i] === '1' ? '0' : '1'; draw(); }, labs.map(function (x) { return 'bit ' + x; }))]);
      });
      fill(P.out, [
        kv([['Number of 1s', h('code', { text: d.split('').filter(function (c) { return c === '1'; }).length + ' in ' + d })], ['Parity bit', [h('strong', { text: pb }), ' : ' + ones + ' is ' + (ones % 2 ? 'odd' : 'even') + ', and ' + S.mode + ' parity needs an ' + S.mode + ' total, so the parity bit is ' + pb + '.']], ['Byte sent', [h('code', { text: pb + d }), '  (parity bit in the leftmost place, bit 7)']]]),
        note('The total number of 1s in the byte, including the parity bit, is now ' + (ones + +pb) + ', which is ' + S.mode + '.')
      ]);
      return;
    }
    var chk = L.checkBlock(S.grid, S.mode), g = S.grid, t = h('table', { class: 'csw-tbl csw-pgrid' });
    var cl = ['P', '6', '5', '4', '3', '2', '1', '0'];
    t.appendChild(h('thead', null, h('tr', null, [h('th', { text: '', scope: 'col' })].concat(cl.map(function (c, ci) { return h('th', { scope: 'col', text: c === 'P' ? 'Parity' : 'Bit ' + c, class: chk.badCols.indexOf(ci) >= 0 ? 'is-bad' : '' }); })).concat([h('th', { scope: 'col', text: 'Row' })]))));
    var tb = h('tbody');
    g.forEach(function (row, ri) {
      var rowBad = chk.badRows.indexOf(ri) >= 0;
      tb.appendChild(h('tr', null, [h('th', { scope: 'row', text: ri === g.length - 1 ? 'Parity byte' : 'Byte ' + (ri + 1) })].concat(row.split('').map(function (b, ci) {
        var hit = chk.located && chk.located.r === ri && chk.located.c === ci, diff = b !== S.sent[ri].charAt(ci);
        return h('td', null, h('button', { type: 'button', class: 'csw-bit csw-pbit' + (b === '1' ? ' on' : '') + (hit ? ' is-hit' : '') + (ci === 0 || ri === g.length - 1 ? ' is-par' : ''), 'data-k': 'g' + ri + '-' + ci, 'aria-pressed': String(b === '1'), 'aria-label': (ri === g.length - 1 ? 'Parity byte' : 'Byte ' + (ri + 1)) + ', ' + (ci === 0 ? 'parity bit' : 'bit ' + (7 - ci)) + ' is ' + b + (hit ? ', this is the bit in error' : '') + '. Press to flip.', text: b, onclick: function () { var a = S.grid[ri].split(''); a[ci] = a[ci] === '1' ? '0' : '1'; S.grid[ri] = a.join(''); draw(); } }));
      })).concat([h('td', { class: 'csw-chk ' + (rowBad ? 'is-bad' : 'is-ok'), text: rowBad ? 'fails' : 'ok' })])));
    });
    tb.appendChild(h('tr', null, [h('th', { scope: 'row', text: 'Column' })].concat(cl.map(function (c, ci) { var bad = chk.badCols.indexOf(ci) >= 0; return h('td', { class: 'csw-chk ' + (bad ? 'is-bad' : 'is-ok'), text: bad ? 'fails' : 'ok' }); })).concat([h('td')])));
    t.appendChild(tb);
    fill(area, [h('p', { class: 'csw-sub', text: 'Press any bit to flip it, as if it was damaged in transmission' }), scroll(t)]);
    var msg;
    if (!chk.badRows.length && !chk.badCols.length) msg = 'Every row and every column has an ' + S.mode + ' number of 1s, so no error is found.';
    else if (chk.located) msg = 'Row ' + (chk.located.r === g.length - 1 ? '(parity byte)' : chk.located.r + 1) + ' fails and the column for ' + (chk.located.c === 0 ? 'the parity bit' : 'bit ' + (7 - chk.located.c)) + ' fails, so the bit where they cross (outlined) is in error. Flip it back to correct it.';
    else msg = chk.badRows.length + ' row(s) and ' + chk.badCols.length + ' column(s) fail. One flipped bit makes exactly one row and one column fail; with more flips the error can be detected but not located.';
    fill(P.out, [note('Each row and each column (including the parity byte and the parity column) must contain an ' + S.mode + ' number of 1s.'), note(msg, chk.badRows.length || chk.badCols.length ? 'csw-strong' : ''), btn('Reset the block', function () { S.grid = S.sent.slice(); draw(); })]);
  }
  draw();
};

/* ---------- sort ---------- */
function parseList(str, max) {
  var parts = String(str).split(/[\s,;]+/).filter(Boolean), out = [];
  for (var i = 0; i < parts.length; i++) { if (!/^-?\d+$/.test(parts[i])) return { error: '"' + parts[i] + '" is not a whole number. Separate numbers with spaces or commas.' }; out.push(parseInt(parts[i], 10)); }
  if (!out.length) return { error: 'Type at least one number.' };
  if (out.length > max) return { error: 'Use at most ' + max + ' numbers.' };
  return { list: out };
}
W.sort = function (el) {
  var S = { algo: 'bubble', list: [5, 1, 4, 2, 8], steps: null, i: 0, run: null };
  var P = shell(el, 'Sorting steps', 'Choose a sort and press Step (or Run) to watch each comparison and swap.');
  var inp = textIn('5 1 4 2 8', function () { var r = parseList(inp.value, 8); if (r.error) { fill(P.out, note(r.error, 'csw-err')); stop(); return; } S.list = r.list; reset(); }, { 'aria-label': 'List of up to 8 numbers' });
  var sg = seg('Algorithm', [['bubble', 'Bubble sort'], ['insertion', 'Insertion sort']], 'bubble', function (a) { S.algo = a; reset(); });
  var stepB = btn('Step', function () { stop(); next(); }, 'ctl-btn-solid');
  var runB = btn('Run', function () { if (S.run) { stop(); return; } if (S.i >= S.steps.length - 1) reset(); S.run = setInterval(function () { if (!next()) stop(); }, 700); timers.push(S.run); runB.textContent = 'Pause'; });
  var view = h('div', { class: 'csw-bitsbox' });
  add(P.body, [field('List (up to 8 whole numbers)', inp), h('div', { class: 'csw-row' }, [sg]), h('div', { class: 'csw-row' }, [stepB, runB, btn('Reset', function () { reset(); })]), view]);
  function stop() { if (S.run) { clearInterval(S.run); S.run = null; } runB.textContent = 'Run'; }
  function reset() { stop(); S.steps = L.sortSteps(S.list, S.algo); S.i = 0; draw(); }
  function next() { if (S.i >= S.steps.length - 1) return false; S.i++; draw(); return S.i < S.steps.length - 1; }
  function draw() {
    var s = S.steps[S.i], last = S.i >= S.steps.length - 1;
    stepB.disabled = last;
    fill(view, h('div', { class: 'csw-cells', role: 'list' }, s.arr.map(function (v, i) {
      var cls = 'csw-cell' + (s.hi.indexOf(i) >= 0 ? (s.kind === 'swap' ? ' is-swap' : ' is-cmp') : '') + (s.fixed.indexOf(i) >= 0 ? ' is-done' : '');
      return h('div', { class: cls, role: 'listitem', 'aria-label': 'Index ' + i + ', value ' + v + (s.hi.indexOf(i) >= 0 ? ', ' + (s.kind === 'swap' ? 'just swapped' : 'being compared') : '') }, [h('b', { text: String(v) }), h('span', { text: String(i), 'aria-hidden': 'true' })]);
    })));
    fill(P.out, [
      kv([['Pass', String(s.pass)], ['Comparisons', String(s.comparisons)], ['Swaps', String(s.swaps)]]),
      note(s.msg, last ? 'csw-strong' : ''),
      note('Highlighted: items being compared (outline) or swapped (filled). Darker items are already in their final order.')
    ]);
  }
  reset();
};

/* ---------- search ---------- */
W.search = function (el) {
  var S = { algo: 'binary', list: [3, 8, 12, 17, 23, 31, 40, 52], target: 31, steps: null, i: -1 };
  var P = shell(el, 'Searching steps', 'Choose linear or binary search, set a target, and press Step to follow each comparison.');
  var inp = textIn('3 8 12 17 23 31 40 52', change, { 'aria-label': 'Sorted list' });
  var tgt = num(31, null, null, change, { 'aria-label': 'Target', inputmode: 'numeric' });
  var sg = seg('Algorithm', [['linear', 'Linear search'], ['binary', 'Binary search']], 'binary', function (a) { S.algo = a; reset(); });
  var stepB = btn('Step', function () { if (S.i < S.steps.length - 1) { S.i++; draw(); } }, 'ctl-btn-solid');
  var view = h('div', { class: 'csw-bitsbox' }), msg = h('div');
  add(P.body, [field('Sorted list (up to 12 whole numbers)', inp), h('div', { class: 'csw-row' }, [field('Target', tgt), sg]), h('div', { class: 'csw-row' }, [stepB, btn('Reset', reset)]), msg, view]);
  function change() {
    var r = parseList(inp.value, 12);
    if (r.error) { fill(msg, note(r.error, 'csw-err')); return; }
    var t = parseInt(tgt.value, 10);
    if (isNaN(t)) { fill(msg, note('Type a whole number as the target.', 'csw-err')); return; }
    S.list = r.list.slice().sort(function (a, b) { return a - b; }); S.target = t; reset();
    fill(msg, sameOrder(r.list, S.list) ? null : note('The list has been put in order, because binary search needs sorted data.'));
  }
  function sameOrder(a, b) { return a.join() === b.join(); }
  function reset() { S.steps = S.algo === 'linear' ? L.linearSteps(S.list, S.target) : L.binarySteps(S.list, S.target); S.i = -1; draw(); }
  function draw() {
    var s = S.i >= 0 ? S.steps[S.i] : null, last = S.i >= S.steps.length - 1;
    stepB.disabled = last;
    var cells = S.list.map(function (v, i) {
      var cls = 'csw-cell', tag = [];
      if (s && S.algo === 'binary') {
        if (!s.done && (i < s.low || i > s.high)) cls += ' is-dim';
        if (i === s.mid) { cls += s.found ? ' is-swap' : ' is-cmp'; tag.push('mid'); }
        if (!s.done && i === s.low) tag.push('low');
        if (!s.done && i === s.high) tag.push('high');
      } else if (s && S.algo === 'linear') {
        if (i === s.i) { cls += s.found ? ' is-swap' : ' is-cmp'; tag.push('i'); }
        else if (i < s.i || s.done) cls += ' is-dim';
      }
      return h('div', { class: cls, role: 'listitem', 'aria-label': 'Index ' + i + ', value ' + v + (tag.length ? ', ' + tag.join(' and ') : '') }, [h('b', { text: String(v) }), h('span', { text: String(i), 'aria-hidden': 'true' }), h('em', { text: tag.join('/') || ' ', 'aria-hidden': 'true' })]);
    });
    fill(view, scroll(h('div', { class: 'csw-cells', role: 'list' }, cells)));
    fill(P.out, [
      kv([['Target', String(S.target)], ['Comparisons', s ? String(s.comparisons) : '0'], S.algo === 'binary' && s && !s.done ? ['Low, mid, high', s.low + ', ' + s.mid + ', ' + s.high] : (S.algo === 'linear' && s && !s.done ? ['Index', String(s.i)] : null)]),
      note(s ? s.msg : 'Press Step to make the first comparison.', last ? 'csw-strong' : ''),
      note(S.algo === 'binary' ? 'Binary search halves the part of the list still in play each time; dimmed items are ruled out.' : 'Linear search checks each item in turn from index 0.')
    ]);
  }
  reset();
};

/* ---------- adt ---------- */
W.adt = function (el) {
  var S = { tab: 'stack', stack: L.newStack(6), queue: L.newQueue(6), list: L.newList(6), msg: '' };
  [10, 25, 7].forEach(function (v) { L.push(S.stack, v); });
  [14, 9, 31].forEach(function (v) { L.enqueue(S.queue, v); });
  [20, 10, 30].forEach(function (v) { L.listInsert(S.list, v); });
  var P = shell(el, 'Stack, queue and linked list', 'Choose a structure, type a value, and use the buttons to see the array and its pointers change.');
  var tabs = seg('Structure', [['stack', 'Stack'], ['queue', 'Circular queue'], ['list', 'Linked list']], 'stack', function (t) { S.tab = t; S.msg = ''; draw(); });
  var val = num(42, null, null, function () {}, { 'aria-label': 'Value', inputmode: 'numeric' });
  var acts = h('div', { class: 'csw-row' }), view = h('div', { class: 'csw-bitsbox' });
  add(P.body, [tabs, h('div', { class: 'csw-row' }, [field('Value', val)]), acts, view]);
  function v() { var x = parseInt(val.value, 10); return isNaN(x) ? null : x; }
  function go(fn) { return function () { var r = fn(); S.msg = r; draw(); }; }
  function need(f) { var x = v(); if (x === null) return 'Type a whole number in the Value box first.'; return f(x).msg; }
  function draw() {
    var rows, head, info;
    var acts_;
    if (S.tab === 'stack') {
      acts_ = [btn('Push', go(function () { return need(function (x) { return L.push(S.stack, x); }); }), 'ctl-btn-solid'), btn('Pop', go(function () { return L.pop(S.stack).msg; }))];
      head = ['Index', 'Stack', 'Pointer'];
      rows = [];
      for (var i = S.stack.size - 1; i >= 0; i--) rows.push({ cells: [String(i), S.stack.data[i] === null ? '' : String(S.stack.data[i]), i === S.stack.top ? '← TopOfStack' : ''], cls: i === S.stack.top ? 'is-hit' : (S.stack.data[i] === null ? 'is-dim' : '') });
      info = 'TopOfStack = ' + S.stack.top + (S.stack.top === -1 ? ' (empty)' : (S.stack.top === S.stack.size - 1 ? ' (full)' : ''));
    } else if (S.tab === 'queue') {
      var q = S.queue;
      acts_ = [btn('Enqueue', go(function () { return need(function (x) { return L.enqueue(q, x); }); }), 'ctl-btn-solid'), btn('Dequeue', go(function () { return L.dequeue(q).msg; }))];
      head = ['Index', 'Queue', 'Pointers'];
      rows = q.data.map(function (d, i) {
        var p = []; if (q.count && i === q.front) p.push('← Front'); if (q.count && i === q.rear) p.push('← Rear');
        var inQ = d !== null;
        return { cells: [String(i), d === null ? '' : String(d), p.join(' ')], cls: inQ ? '' : 'is-dim' };
      });
      info = 'Front = ' + q.front + ', Rear = ' + q.rear + ', Count = ' + q.count + (q.count === q.size ? ' (full)' : (q.count === 0 ? ' (empty)' : '')) + '. The queue wraps round: after index ' + (q.size - 1) + ' comes index 0.';
    } else {
      var l = S.list, order = L.listOrder(l);
      acts_ = [btn('Insert in order', go(function () { return need(function (x) { return L.listInsert(l, x); }); }), 'ctl-btn-solid'), btn('Delete', go(function () { return need(function (x) { return L.listDelete(l, x); }); }))];
      head = ['Index', 'Data', 'NextPointer', 'Pointers'];
      var free = [], c = l.free, g = 0; while (c !== -1 && g++ < 12) { free.push(c); c = l.next[c]; }
      rows = l.data.map(function (d, i) {
        var p = []; if (i === l.start) p.push('← StartPointer'); if (i === l.free) p.push('← FreeListPointer');
        var used = order.indexOf(i) >= 0;
        return { cells: [String(i), used ? String(d) : '', String(l.next[i]), p.join(' ')], cls: used ? '' : 'is-dim' };
      });
      info = 'StartPointer = ' + l.start + ', FreeListPointer = ' + l.free + '. A pointer of -1 means null (the end of the list). In order: ' + (order.length ? order.map(function (i) { return l.data[i]; }).join(' → ') : '(empty list)') + '. Free nodes: ' + (free.length ? free.join(', ') : 'none') + '.';
    }
    fill(acts, acts_);
    fill(view, scroll(table(head, rows, 'csw-adt')));
    fill(P.out, [note(S.msg || 'Try Push, Pop, Enqueue, Dequeue, Insert or Delete.', S.msg ? 'csw-strong' : ''), note(info)]);
  }
  draw();
};

/* ---------- tree ---------- */
W.tree = function (el) {
  var S = { t: L.newTree(), order: [], kind: '', msg: '' };
  [40, 25, 60, 10, 30, 50, 70].forEach(function (x) { L.treeInsert(S.t, x); });
  var P = shell(el, 'Binary search tree', 'Insert numbers to grow the tree, then list it in-order, pre-order or post-order.');
  var val = num(35, null, null, function () {}, { 'aria-label': 'Value to insert', inputmode: 'numeric' });
  add(P.body, [h('div', { class: 'csw-row' }, [field('Value', val), btn('Insert', function () {
    var x = parseInt(val.value, 10);
    if (isNaN(x)) { S.msg = 'Type a whole number first.'; draw(); return; }
    if (S.t.nodes.length >= 15) { S.msg = 'The tool holds up to 15 nodes.'; draw(); return; }
    S.msg = L.treeInsert(S.t, x).msg; S.order = []; S.kind = ''; draw();
  }, 'ctl-btn-solid'), btn('Clear', function () { S.t = L.newTree(); S.order = []; S.kind = ''; S.msg = 'The tree is empty.'; draw(); })]),
  h('div', { class: 'csw-row', role: 'group', 'aria-label': 'Traversals' }, [['in', 'In-order'], ['pre', 'Pre-order'], ['post', 'Post-order']].map(function (o) {
    return btn(o[1], function () { S.kind = o[0]; S.order = L.treeOrder(S.t, o[0]); draw(); }, null, { 'aria-pressed': 'false', 'data-k': 't' + o[0] });
  }))]);
  var svgBox = h('div', { class: 'csw-scroll csw-tree', tabindex: '0', role: 'group', 'aria-label': 'Tree diagram (scrolls sideways)' }), tblBox = h('div');
  add(P.body, [svgBox, tblBox]);
  function draw() {
    var t = S.t, lay = L.treeLayout(t), X = 44, Y = 58, R = 18, ns = 'http://www.w3.org/2000/svg';
    var w = Math.max(1, lay.width) * X + 20, ht = (lay.depth + 1) * Y + 14;
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + ht); svg.setAttribute('width', w); svg.setAttribute('height', ht); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', t.nodes.length ? 'Binary search tree with root ' + t.nodes[t.root].d + ' and ' + t.nodes.length + ' nodes' : 'Empty tree');
    var mk = function (n, a, txt) { var e = document.createElementNS(ns, n); for (var k in a) e.setAttribute(k, a[k]); if (txt !== undefined) e.textContent = txt; return e; };
    var px = function (i) { return 10 + X / 2 + lay.pos[i].x * X; }, py = function (i) { return R + 6 + lay.pos[i].y * Y; };
    t.nodes.forEach(function (n, i) { [n.l, n.r].forEach(function (c) { if (c !== -1) svg.appendChild(mk('line', { x1: px(i), y1: py(i), x2: px(c), y2: py(c), 'class': 'csw-tedge' })); }); });
    t.nodes.forEach(function (n, i) {
      var g = mk('g', { 'class': 'csw-tnode' + (S.order.indexOf(i) >= 0 ? ' is-on' : '') });
      g.appendChild(mk('circle', { cx: px(i), cy: py(i), r: R }));
      g.appendChild(mk('text', { x: px(i), y: py(i) + 5, 'text-anchor': 'middle' }, String(n.d)));
      var k = S.order.indexOf(i);
      if (k >= 0) { g.appendChild(mk('circle', { cx: px(i) + R - 2, cy: py(i) - R + 2, r: 9, 'class': 'csw-badge' })); g.appendChild(mk('text', { x: px(i) + R - 2, y: py(i) - R + 6, 'text-anchor': 'middle', 'class': 'csw-badget' }, String(k + 1))); }
      svg.appendChild(g);
    });
    fill(svgBox, t.nodes.length ? svg : note('The tree is empty. Insert a number.'));
    fill(tblBox, scroll(table(['Index', 'Left pointer', 'Data', 'Right pointer'], t.nodes.map(function (n, i) { return { cells: [String(i), String(n.l), String(n.d), String(n.r)], cls: S.order.indexOf(i) >= 0 ? 'is-hit' : '' }; }), 'csw-adt')));
    var names = { in: 'In-order (left, root, right)', pre: 'Pre-order (root, left, right)', post: 'Post-order (left, right, root)' };
    fill(P.out, [
      note(S.msg || 'Insert a number: go left if it is smaller than the node, right if larger.', S.msg ? 'csw-strong' : ''),
      kv([['Root pointer', String(t.root) + (t.root === -1 ? ' (empty tree)' : '')], S.kind ? [names[S.kind], h('strong', { text: S.order.map(function (i) { return t.nodes[i].d; }).join(', ') })] : null]),
      note('-1 is the null pointer. The numbers in the circles show the order in which a traversal visits the nodes. An in-order traversal of a binary search tree gives the data in ascending order.')
    ]);
    el.querySelectorAll('[data-k^="t"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-k') === 't' + S.kind)); b.classList.toggle('is-on', b.getAttribute('data-k') === 't' + S.kind); });
  }
  draw();
};

/* ---------- rpn ---------- */
W.rpn = function (el) {
  var P = shell(el, 'Reverse Polish converter', 'Type an infix expression to see it in Reverse Polish, and its value if it is all numbers.');
  var inp = textIn('(3+4)*2', draw, { 'aria-label': 'Infix expression', enterkeyhint: 'done' });
  add(P.body, field('Infix expression (numbers or single letters, + - * / ^ and brackets)', inp));
  function draw() {
    var r = L.toRPN(inp.value);
    if (!r.ok) { fill(P.out, note(r.error, 'csw-err')); return; }
    var parts = [kv([['Reverse Polish', [h('strong', { text: r.text })]]])];
    parts.push(h('p', { class: 'csw-sub', text: 'Conversion (shunting-yard): precedence ^ then * and / then + and -' }));
    parts.push(scroll(table(['Token', 'What happens', 'Output', 'Operator stack'], r.steps.map(function (s) { return [s.token, s.action, s.output.join(' '), s.stack.length ? s.stack.join(' ') + ' (top at right)' : '(empty)']; }), 'csw-steps')));
    var allNum = r.output.every(function (t) { return /^\d/.test(t) || PREC[t]; });
    if (allNum) {
      var ev = L.evalRPN(r.output);
      parts.push(h('p', { class: 'csw-sub', text: 'Evaluation using a stack' }));
      parts.push(scroll(table(['Token', 'What happens', 'Stack'], ev.steps.map(function (s) { return [s.token, s.action, s.stack.length ? s.stack.map(function (x) { return fmt(x, 6); }).join(' ') + ' (top at right)' : '(empty)']; }), 'csw-steps')));
      parts.push(ev.ok ? kv([['Value', [h('strong', { text: fmt(ev.value, 6) })]]]) : note(ev.error, 'csw-err'));
    } else parts.push(note('There are letters, so the expression cannot be evaluated to a number. Replace the letters with numbers to see the stack evaluation.'));
    fill(P.out, parts);
  }
  draw();
};

/* ---------- ip ---------- */
W.ip = function (el) {
  var P = shell(el, 'IPv4 address and subnet mask', 'Type an address and a mask (255.255.255.192 or /26) to split it into network and host.');
  var a = textIn('192.168.1.130', draw, { 'aria-label': 'IPv4 address', inputmode: 'decimal' }), m = textIn('/26', draw, { 'aria-label': 'Subnet mask or prefix length' });
  add(P.body, h('div', { class: 'csw-row' }, [field('IPv4 address', a), field('Subnet mask or /n', m)]));
  function bin(o, p) {
    var s = L.ipBinary(o).split('.'), out = [], bit = 0;
    s.forEach(function (oct, i) {
      var spans = [];
      oct.split('').forEach(function (c) { spans.push(h('span', { class: bit < p ? 'csw-net' : 'csw-host', text: c })); bit++; });
      out.push(h('span', { class: 'csw-oct' }, spans)); if (i < 3) out.push(h('span', { class: 'csw-dot', text: '.' }));
    });
    return h('span', { class: 'csw-mono csw-binip' }, out);
  }
  function dot(o) { return o.join('.'); }
  function draw() {
    var r = L.ipInfo(a.value, m.value);
    if (!r.ok) { fill(P.out, note(r.error, 'csw-err')); return; }
    var p = r.prefix;
    fill(P.out, [
      scroll(table(['', 'Decimal', 'Binary (network bits | host bits)'], [
        { rowHead: true, cells: ['Address', dot(r.octets), bin(r.octets, p)] },
        { rowHead: true, cells: ['Mask /' + p, dot(r.mask), bin(r.mask, p)] },
        { rowHead: true, cells: ['Network ID (address AND mask)', dot(r.network), bin(r.network, p)] },
        { rowHead: true, cells: ['Host ID (the host bits)', dot(r.hostId), bin(r.hostId, p)] }
      ], 'csw-ip')),
      kv([
        ['Network ID', dot(r.network)],
        ['First usable host', r.first ? dot(r.first) : 'none'],
        ['Last usable host', r.last ? dot(r.last) : 'none'],
        ['Broadcast address', dot(r.broadcast)],
        ['Hosts', r.hosts ? 'Host bits = 32 − ' + p + ' = ' + r.hostBits + '; 2^' + r.hostBits + ' − 2 = ' + fmt(r.hosts) + ' usable addresses (the all-0s and all-1s host values are not used).' : 'Host bits = ' + r.hostBits + ': no usable host addresses in a network this small.'],
        ['Private or public?', [h('strong', { text: r.kind }), ' ' + r.why]]
      ]),
      note('The first ' + p + ' bits (shaded) are the network part; the remaining ' + r.hostBits + ' bits are the host part.')
    ]);
  }
  draw();
};

/* ---------- hash ---------- */
W.hash = function (el) {
  var S = { n: 10, t: null, hi: [], found: -1, msg: '', work: [] };
  var P = shell(el, 'Hash table', 'Choose the table size, type a key and Insert or Search; collisions use the next free slot.');
  var nIn = num(10, 2, 20, function () { var n = parseInt(nIn.value, 10); if (n >= 2 && n <= 20) { S.n = n; S.t = newT(); S.hi = []; S.msg = 'New table of ' + n + ' slots.'; S.work = []; draw(); } }, { 'aria-label': 'Number of slots' });
  var kIn = num(52, null, null, function () {}, { 'aria-label': 'Key', inputmode: 'numeric' });
  function newT() { var t = []; for (var i = 0; i < S.n; i++) t.push(null); return t; }
  S.t = newT(); [27, 17, 45, 35].forEach(function (k) { L.hashInsert(S.t, k); });
  function key() { var k = parseInt(kIn.value, 10); if (isNaN(k) || k < 0) { S.msg = 'Type a whole number, 0 or more, as the key.'; S.work = []; S.hi = []; draw(); return null; } return k; }
  add(P.body, [h('div', { class: 'csw-row' }, [field('Slots (N)', nIn), field('Key', kIn)]), h('div', { class: 'csw-row' }, [
    btn('Insert', function () {
      var k = key(); if (k === null) return;
      var r = L.hashInsert(S.t, k), w = ['hash(' + k + ') = ' + k + ' MOD ' + S.n + ' = ' + r.home];
      r.probes.forEach(function (s, i) {
        var lastOk = r.ok && i === r.probes.length - 1;
        w.push('Slot ' + s + ': ' + (lastOk ? 'free: store ' + k + ' here.' : 'taken by ' + S.t[s] + ': collision, try slot ' + ((s + 1) % S.n) + '.'));
      });
      if (r.dup) w = [r.msg]; if (r.full) w.push(r.msg);
      S.work = w; S.hi = r.probes; S.found = r.ok ? r.slot : -1;
      S.msg = r.ok ? (r.collisions ? k + ' stored in slot ' + r.slot + ' after ' + r.collisions + ' collision' + (r.collisions > 1 ? 's' : '') + '.' : k + ' stored in its own slot ' + r.slot + ': no collision.') : r.msg;
      draw();
    }, 'ctl-btn-solid'),
    btn('Search', function () {
      var k = key(); if (k === null) return;
      var r = L.hashSearch(S.t, k), w = ['hash(' + k + ') = ' + k + ' MOD ' + S.n + ' = ' + r.home];
      r.probes.forEach(function (s, i) { w.push('Probe ' + (i + 1) + ': slot ' + s + ' holds ' + (S.t[s] === null ? 'nothing' : S.t[s]) + (S.t[s] === k ? ': found.' : (S.t[s] === null ? ': an empty slot, so ' + k + ' is not in the table.' : ': not ' + k + ', try slot ' + ((s + 1) % S.n) + '.'))); });
      S.work = w; S.hi = r.probes; S.found = r.found ? r.slot : -1;
      S.msg = r.found ? k + ' found in slot ' + r.slot + ' after ' + r.probes.length + ' probe' + (r.probes.length > 1 ? 's' : '') + '.' : k + ' is not in the table (' + r.probes.length + ' probe' + (r.probes.length > 1 ? 's' : '') + ').';
      draw();
    }),
    btn('Clear table', function () { S.t = newT(); S.hi = []; S.work = []; S.msg = 'The table is empty.'; draw(); })
  ])]);
  var view = h('div');
  P.body.appendChild(view);
  function draw() {
    fill(view, scroll(table(['Slot', 'Key'], S.t.map(function (k, i) { return { cells: [String(i), k === null ? '' : String(k)], cls: (i === S.found ? 'is-hit' : (S.hi.indexOf(i) >= 0 ? 'is-probe' : '')) + (k === null ? ' is-dim' : '') }; }), 'csw-adt csw-hash')));
    fill(P.out, [note(S.msg || 'Insert a key: its home slot is key MOD N.', S.msg ? 'csw-strong' : ''), S.work.length ? work(S.work) : null,
      note('Linear probing: if a slot is taken, try the next one (wrapping from the last slot to slot 0) until a free slot is found. A search follows the same path and stops at the key or at an empty slot.')]);
  }
  draw();
};

/* ---------- mount ---------- */
function mount(el) {
  if (!el || el.getAttribute('data-csw-ready')) return;
  var name = el.getAttribute('data-widget');
  if (!W[name]) { el.classList.add('csw'); fill(el, note('Unknown tool: ' + name, 'csw-err')); return; }
  el.setAttribute('data-csw-ready', '1');
  try { W[name](el); } catch (e) { fill(el, note('This tool could not start.', 'csw-err')); if (global.console) console.error(e); }
}
function mountAll() { var list = document.querySelectorAll('.cs-widget[data-widget]'); for (var i = 0; i < list.length; i++) mount(list[i]); }
global.IALWidgets = { mount: mount, names: L.names.slice() };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll); else mountAll();

})(typeof window !== 'undefined' ? window : this);
