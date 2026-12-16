/* IAL Prep — runnable code boxes for the Computer Science and IT notes, and the Code lab page.

   Every <div class="runner" data-lang="..." data-title="..."><pre>code</pre></div> on the page
   becomes an editor with Run and Reset, an Input box when the code reads input, and an output
   area. (An sql runner may hold <pre class="runner-setup">tables</pre> before its query.)
   Languages:
     pseudocode  Cambridge International pseudocode (9618), run by the interpreter below
     asm         the Cambridge assembly language (syllabus 4.2), with Step and a register table
     python      Python 3 through Pyodide (loaded from jsDelivr on the first Run, in a Worker)
     sql         SQLite through sql.js (loaded from jsDelivr on the first Run)
     web         a whole HTML document, shown live in a sandboxed frame
     js          JavaScript in a Worker; console.log is shown
   window.IALCode = { mount(el), langs } mounts a runner on an element made later.
   The two interpreters work without a page: in Node, require() this file for
   { runPseudocode, runAsm } (tools/notes/check-runners.mjs uses them). Styles: css/coderun.css. */
(function (root) {
  'use strict';

  /* =====================================================================================
     Cambridge pseudocode: tokeniser, parser and tree-walking evaluator
     ===================================================================================== */

  class PErr extends Error {
    constructor(msg, line) { super(msg); this.line = line; }
  }
  // A REAL value. INTEGER values are plain JS numbers, so / and DIV can differ as Cambridge
  // defines them: 7 / 2 is the REAL 3.5, 6 / 2 the REAL 3.0, 7 DIV 2 the INTEGER 3.
  class Real { constructor(v) { this.v = v; } }
  class PDate {
    constructor(d, m, y) { this.d = d; this.m = m; this.y = y; }
    valueOf() { return this.y * 10000 + this.m * 100 + this.d; }
  }
  class Box { constructor(type, v, name) { this.type = type; this.v = v; this.name = name; } }
  class Arr {
    constructor(dims, elemType, make) {
      this.dims = dims; this.elemType = elemType;
      let n = 1;
      dims.forEach((d) => { n *= (d[1] - d[0] + 1); });
      this.boxes = new Array(n);
      for (let i = 0; i < n; i++) this.boxes[i] = new Box(elemType, make ? make() : undefined);
    }
  }
  class Rec { constructor(def) { this.def = def; this.fields = new Map(); } }
  class FileHandle { constructor(mode) { this.mode = mode; this.pos = 0; } }

  const KW = new Set(('DECLARE CONSTANT TYPE ENDTYPE ARRAY OF PROCEDURE ENDPROCEDURE FUNCTION ENDFUNCTION ' +
    'RETURNS RETURN BYVAL BYREF CALL IF THEN ELSE ENDIF CASE OTHERWISE ENDCASE FOR TO STEP NEXT ' +
    'WHILE DO ENDWHILE REPEAT UNTIL INPUT OUTPUT OPENFILE READFILE WRITEFILE CLOSEFILE AND OR NOT ' +
    'DIV MOD TRUE FALSE INTEGER REAL CHAR STRING BOOLEAN DATE').split(' '));
  const NOT_HERE = {
    CLASS: 'Classes (CLASS) are not run here: use a Python runner for object-oriented code.',
    ENDCLASS: 'Classes (CLASS) are not run here: use a Python runner for object-oriented code.',
    INHERITS: 'Classes (CLASS) are not run here: use a Python runner for object-oriented code.',
    NEW: 'Objects (NEW) are not run here: use a Python runner for object-oriented code.',
    SEEK: 'Random files (SEEK) are not run here: only text files are.',
    GETRECORD: 'Random files (GETRECORD) are not run here: only text files are.',
    PUTRECORD: 'Random files (PUTRECORD) are not run here: only text files are.',
    TRY: 'Exception handling (TRY) is not run here: use a Python runner.',
    PRINT: 'Use OUTPUT to show a value (PRINT is not Cambridge pseudocode).',
    ELSEIF: 'Cambridge pseudocode has no ELSEIF: write ELSE, then a new IF inside it with its own ENDIF.',
    ENDFOR: 'A FOR loop ends with NEXT, not ENDFOR.',
    END: 'Each block has its own end word: ENDIF, ENDWHILE, ENDPROCEDURE, ENDFUNCTION, ENDCASE, ENDTYPE.'
  };
  const TYPES = new Set(['INTEGER', 'REAL', 'CHAR', 'STRING', 'BOOLEAN', 'DATE']);

  function tokenise(src) {
    const toks = [];
    let i = 0;
    let line = 1;
    const n = src.length;
    const push = (t, v, extra) => { const tk = { t: t, v: v, line: line }; if (extra) Object.assign(tk, extra); toks.push(tk); };
    while (i < n) {
      const c = src[i];
      if (c === '\n') {
        if (toks.length && toks[toks.length - 1].t !== 'nl') push('nl', '\n');
        line++; i++; continue;
      }
      if (c === ' ' || c === '\t' || c === '\r' || c === ' ' || c === '﻿') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        let j = i;
        while (j < n && /[0-9]/.test(src[j])) j++;
        let real = false;
        if (src[j] === '.' && /[0-9]/.test(src[j + 1] || '')) { real = true; j++; while (j < n && /[0-9]/.test(src[j])) j++; }
        push('num', Number(src.slice(i, j)), { real: real });
        i = j; continue;
      }
      if (c === '"' || c === '“' || c === '”') {
        let j = i + 1;
        while (j < n && src[j] !== '"' && src[j] !== '”' && src[j] !== '“' && src[j] !== '\n') j++;
        if (j >= n || src[j] === '\n') throw new PErr('This string has no closing quote mark (").', line);
        push('str', src.slice(i + 1, j));
        i = j + 1; continue;
      }
      if (c === "'" || c === '‘' || c === '’') {
        let j = i + 1;
        while (j < n && src[j] !== "'" && src[j] !== '’' && src[j] !== '‘' && src[j] !== '\n') j++;
        if (j >= n || src[j] === '\n') throw new PErr("This character has no closing quote mark (').", line);
        const s = src.slice(i + 1, j);
        if (s.length !== 1) throw new PErr("A CHAR in single quotes holds exactly one character. Use double quotes for a STRING: \"" + s + '".', line);
        push('str', s, { ch: true });
        i = j + 1; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let j = i;
        while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
        const w = src.slice(i, j);
        push(KW.has(w) ? 'kw' : 'id', w);
        i = j; continue;
      }
      const two = src.slice(i, i + 2);
      if (two === '<-' || two === '<=' || two === '>=' || two === '<>') { push('op', two); i += 2; continue; }
      if (c === '←') { push('op', '<-'); i++; continue; }
      if (c === '≠') { push('op', '<>'); i++; continue; }
      if (c === '≤') { push('op', '<='); i++; continue; }
      if (c === '≥') { push('op', '>='); i++; continue; }
      if (c === '−') { push('op', '-'); i++; continue; }
      if (c === '×') { push('op', '*'); i++; continue; }
      if ('+-*/^&()[],:.=<>'.includes(c)) { push('op', c); i++; continue; }
      throw new PErr('The character "' + c + '" is not part of Cambridge pseudocode.', line);
    }
    if (toks.length && toks[toks.length - 1].t !== 'nl') push('nl', '\n');
    push('eof', '');
    return toks;
  }

  const ENDS = {
    IF: 'ENDIF', WHILE: 'ENDWHILE', FOR: 'NEXT', REPEAT: 'UNTIL', CASE: 'ENDCASE',
    PROCEDURE: 'ENDPROCEDURE', FUNCTION: 'ENDFUNCTION', TYPE: 'ENDTYPE'
  };

  function parse(src) {
    const toks = tokenise(src);
    let p = 0;
    const procs = new Map();
    const types = new Map();
    const peek = (k) => toks[p + (k || 0)];
    const next = () => toks[p++];
    const isOp = (v, k) => { const t = peek(k); return t.t === 'op' && t.v === v; };
    const isKw = (v, k) => { const t = peek(k); return t.t === 'kw' && t.v === v; };
    const show = (t) => t.t === 'nl' ? 'the end of the line' : t.t === 'eof' ? 'the end of the program' : t.t === 'str' ? '"' + t.v + '"' : String(t.v);
    function fail(msg, t) { throw new PErr(msg, (t || peek()).line); }
    function expectOp(v, what) {
      if (!isOp(v)) fail((what || 'Expected "' + v + '"') + ' but found ' + show(peek()) + '.');
      return next();
    }
    function expectKw(v, what) {
      if (!isKw(v)) fail((what || 'Expected ' + v) + ' but found ' + show(peek()) + '.');
      return next();
    }
    function ident(what) {
      const t = peek();
      if (t.t !== 'id') {
        if (t.t === 'kw') fail(t.v + ' is a keyword, so it cannot be used as ' + (what || 'a name') + '.');
        fail('Expected ' + (what || 'a name') + ' but found ' + show(t) + '.');
      }
      return next();
    }
    const skipNl = () => { while (peek().t === 'nl') p++; };
    function endOfStatement() {
      const t = peek();
      if (t.t === 'nl' || t.t === 'eof' || t.t === 'kw') return;
      fail('Unexpected ' + show(t) + ' here. Each statement goes on its own line.');
    }

    // ---- types ----
    function parseType() {
      const t = peek();
      if (t.t === 'kw' && TYPES.has(t.v)) { next(); return { k: 'basic', n: t.v }; }
      if (t.t === 'kw' && t.v === 'ARRAY') {
        next();
        expectOp('[', 'ARRAY needs its bounds in square brackets, like ARRAY[1:10]');
        const dims = [];
        do {
          const lo = parseExpr();
          expectOp(':', 'Array bounds are written lower:upper, like [1:10]');
          const hi = parseExpr();
          dims.push([lo, hi]);
        } while (isOp(',') && next());
        expectOp(']', 'Expected ] after the array bounds');
        if (dims.length > 2) fail('Arrays here have one or two dimensions.', t);
        expectKw('OF', 'An array type needs OF and the element type, like ARRAY[1:10] OF INTEGER');
        return { k: 'array', dims: dims, of: parseType(), line: t.line };
      }
      if (t.t === 'id') { next(); return { k: 'rec', n: t.v, line: t.line }; }
      if (t.t === 'op' && t.v === '^') fail('Pointer types are not run here.', t);
      fail('Expected a data type (INTEGER, REAL, CHAR, STRING, BOOLEAN, DATE, ARRAY or a TYPE name) but found ' + show(t) + '.');
    }

    // ---- expressions ----
    function parseExpr() { return parseOr(); }
    function parseOr() {
      let l = parseAnd();
      while (isKw('OR')) { const t = next(); l = { k: 'bin', op: 'OR', l: l, r: parseAnd(), line: t.line }; }
      return l;
    }
    function parseAnd() {
      let l = parseNot();
      while (isKw('AND')) { const t = next(); l = { k: 'bin', op: 'AND', l: l, r: parseNot(), line: t.line }; }
      return l;
    }
    function parseNot() {
      if (isKw('NOT')) { const t = next(); return { k: 'un', op: 'NOT', e: parseNot(), line: t.line }; }
      return parseCmp();
    }
    function parseCmp() {
      let l = parseAdd();
      while (peek().t === 'op' && ['=', '<>', '<', '<=', '>', '>='].includes(peek().v)) {
        const t = next();
        l = { k: 'bin', op: t.v, l: l, r: parseAdd(), line: t.line };
      }
      return l;
    }
    function parseAdd() {
      let l = parseMul();
      while (peek().t === 'op' && ['+', '-', '&'].includes(peek().v)) {
        const t = next();
        l = { k: 'bin', op: t.v, l: l, r: parseMul(), line: t.line };
      }
      return l;
    }
    function parseMul() {
      let l = parseUnary();
      while ((peek().t === 'op' && (peek().v === '*' || peek().v === '/')) || ((isKw('DIV') || isKw('MOD')) && !isOp('(', 1))) {
        const t = next();
        l = { k: 'bin', op: t.v, l: l, r: parseUnary(), line: t.line };
      }
      return l;
    }
    function parseUnary() {
      if (isOp('-')) { const t = next(); return { k: 'un', op: '-', e: parseUnary(), line: t.line }; }
      if (isOp('+')) { next(); return parseUnary(); }
      return parsePow();
    }
    function parsePow() {
      const b = parsePostfix();
      if (isOp('^')) { const t = next(); return { k: 'bin', op: '^', l: b, r: parseUnary(), line: t.line }; }
      return b;
    }
    function parseArgs() {
      const args = [];
      expectOp('(');
      if (!isOp(')')) {
        do { args.push(parseExpr()); } while (isOp(',') && next());
      }
      expectOp(')', 'Expected ) after the arguments');
      return args;
    }
    function parsePostfix() {
      let e = parsePrimary();
      for (;;) {
        if (isOp('[')) {
          const t = next();
          const idx = [];
          do { idx.push(parseExpr()); } while (isOp(',') && next());
          expectOp(']', 'Expected ] after the array index');
          e = { k: 'idx', base: e, idx: idx, line: t.line };
        } else if (isOp('.')) {
          const t = next();
          const f = ident('a field name after the dot');
          e = { k: 'fld', base: e, name: f.v, line: t.line };
        } else break;
      }
      return e;
    }
    function parsePrimary() {
      const t = peek();
      if (t.t === 'num') { next(); return { k: 'num', v: t.v, real: t.real, line: t.line }; }
      if (t.t === 'str') { next(); return { k: 'str', v: t.v, line: t.line }; }
      if (t.t === 'kw' && (t.v === 'TRUE' || t.v === 'FALSE')) { next(); return { k: 'bool', v: t.v === 'TRUE', line: t.line }; }
      if (t.t === 'kw' && (t.v === 'DIV' || t.v === 'MOD') && isOp('(', 1)) {
        next();
        return { k: 'call', name: t.v, args: parseArgs(), line: t.line };
      }
      if (t.t === 'op' && t.v === '(') {
        next();
        const e = parseExpr();
        expectOp(')', 'A bracket was opened but not closed');
        return e;
      }
      if (t.t === 'id') {
        next();
        if (isOp('(')) return { k: 'call', name: t.v, args: parseArgs(), line: t.line };
        return { k: 'var', name: t.v, line: t.line };
      }
      if (t.t === 'nl' || t.t === 'eof') fail('A value is missing at the end of this line.', t);
      fail('Expected a value but found ' + show(t) + '.', t);
    }
    function isLvalue(e) { return e.k === 'var' || e.k === 'idx' || e.k === 'fld'; }
    function parseLvalue(what) {
      const t = peek();
      if (t.t !== 'id') {
        if (t.t === 'kw') fail(t.v + ' is a keyword, so it cannot be used as ' + what + '.');
        fail('Expected ' + what + ' but found ' + show(t) + '.');
      }
      const e = parsePostfix();
      if (!isLvalue(e)) fail('Expected ' + what + '.', t);
      return e;
    }

    // ---- statements ----
    function parseBlock(stops, opener) {
      const body = [];
      for (;;) {
        skipNl();
        const t = peek();
        if (t.t === 'eof') {
          if (opener) fail(opener.v + ' on line ' + opener.line + ' has no ' + ENDS[opener.v] + '.', t);
          return body;
        }
        if (t.t === 'kw' && stops.includes(t.v)) return body;
        const s = parseStatement();
        if (s) body.push(s);
      }
    }
    function parseParams() {
      const params = [];
      if (!isOp('(')) return params;
      next();
      let byref = false;
      if (!isOp(')')) {
        do {
          if (isKw('BYREF')) { next(); byref = true; } else if (isKw('BYVAL')) { next(); byref = false; }
          const nm = ident('a parameter name');
          expectOp(':', 'A parameter needs its type, like ' + nm.v + ' : INTEGER');
          params.push({ name: nm.v, type: parseType(), byref: byref });
        } while (isOp(',') && next());
      }
      expectOp(')', 'Expected ) after the parameters');
      return params;
    }
    function isLabelLine() {
      const t = peek();
      if (t.t === 'kw' && t.v !== 'TRUE' && t.v !== 'FALSE') return false;
      let depth = 0;
      for (let k = p; k < toks.length; k++) {
        const u = toks[k];
        if (u.t === 'nl' || u.t === 'eof') return false;
        if (u.t === 'op') {
          if (u.v === '(' || u.v === '[') depth++;
          else if (u.v === ')' || u.v === ']') depth--;
          else if (u.v === ':' && depth === 0) return true;
          else if (u.v === '<-') return false;
        }
      }
      return false;
    }
    function parseStatement() {
      const t = peek();
      if (t.t === 'id') {
        const up = t.v.toUpperCase();
        const assigning = isOp('<-', 1) || isOp('[', 1) || isOp('.', 1);
        if (!assigning && NOT_HERE[t.v]) fail(NOT_HERE[t.v]);
        if (!assigning && (KW.has(up) || NOT_HERE[up]) && t.v !== up) {
          fail('Keywords are written in capitals: write ' + up + ', not ' + t.v + '.');
        }
        const target = parsePostfix();
        if (isOp('<-')) {
          next();
          if (target.k === 'call') fail('You cannot assign a value to a function call.', t);
          const e = parseExpr();
          endOfStatement();
          return { k: 'assign', target: target, e: e, line: t.line };
        }
        if (isOp('=')) fail('Use ← (or <-) to assign a value, like ' + t.v + ' ← 0. The = sign compares two values.');
        if (target.k === 'call') fail('To run a procedure, write CALL ' + t.v + '(...). A function is used inside an expression, like X ← ' + t.v + '(...).', t);
        if (up === 'ENDIF' || up === 'NEXT' || up === 'ENDWHILE') fail('Keywords are written in capitals: write ' + up + '.');
        fail('A statement cannot start with ' + t.v + ' alone. Did you mean ' + t.v + ' ← ... ?', t);
      }
      if (t.t !== 'kw') {
        if (t.t === 'op' && t.v === '<-') fail('The assignment arrow needs a variable on its left.');
        fail('A statement cannot start with ' + show(t) + '.');
      }
      next();
      switch (t.v) {
        case 'DECLARE': {
          const names = [];
          do { names.push(ident('a variable name')); } while (isOp(',') && next());
          expectOp(':', 'DECLARE needs a colon and a type, like DECLARE ' + names[0].v + ' : INTEGER');
          const type = parseType();
          endOfStatement();
          return { k: 'decl', names: names.map((x) => x.v), type: type, line: t.line };
        }
        case 'CONSTANT': {
          const nm = ident('the constant’s name');
          if (!isOp('=') && !isOp('<-')) fail('A constant is given its value with = (or ←), like CONSTANT Pi = 3.142.');
          next();
          const e = parseExpr();
          endOfStatement();
          return { k: 'const', name: nm.v, e: e, line: t.line };
        }
        case 'TYPE': {
          const nm = ident('the type’s name');
          if (isOp('=')) fail('Only record types (TYPE ... DECLARE ... ENDTYPE) are run here, not enumerated or pointer types.');
          const fields = [];
          for (;;) {
            skipNl();
            if (isKw('ENDTYPE')) { next(); break; }
            if (peek().t === 'eof') fail('TYPE on line ' + t.line + ' has no ENDTYPE.');
            const d = expectKw('DECLARE', 'Inside TYPE, each field is a DECLARE line');
            const fnames = [];
            do { fnames.push(ident('a field name')); } while (isOp(',') && next());
            expectOp(':', 'A field needs a type, like DECLARE Name : STRING');
            const ft = parseType();
            fnames.forEach((f) => fields.push({ name: f.v, type: ft, line: d.line }));
            endOfStatement();
          }
          const key = nm.v.toLowerCase();
          if (types.has(key)) fail('There are two TYPEs called ' + nm.v + '.', nm);
          types.set(key, { name: nm.v, fields: fields });
          return null;
        }
        case 'PROCEDURE':
        case 'FUNCTION': {
          const nm = ident('the ' + t.v.toLowerCase() + '’s name');
          const params = parseParams();
          let returns = null;
          if (t.v === 'FUNCTION') {
            expectKw('RETURNS', 'A FUNCTION needs RETURNS and a type, like FUNCTION ' + nm.v + '(...) RETURNS INTEGER');
            returns = parseType();
          } else if (isKw('RETURNS')) fail('A PROCEDURE does not return a value: make it a FUNCTION.');
          const body = parseBlock([ENDS[t.v]], t);
          next();
          const key = nm.v.toLowerCase();
          if (procs.has(key)) fail('There are two procedures or functions called ' + nm.v + '.', nm);
          procs.set(key, { name: nm.v, isFunc: t.v === 'FUNCTION', params: params, returns: returns, body: body, line: t.line });
          return null;
        }
        case 'CALL': {
          const nm = ident('the procedure’s name');
          const args = isOp('(') ? parseArgs() : [];
          endOfStatement();
          return { k: 'call', name: nm.v, args: args, line: t.line };
        }
        case 'RETURN': {
          let e = null;
          if (peek().t !== 'nl' && peek().t !== 'eof' && !(peek().t === 'kw' && ['ENDIF', 'ELSE', 'ENDFUNCTION', 'ENDPROCEDURE'].includes(peek().v))) e = parseExpr();
          endOfStatement();
          return { k: 'return', e: e, line: t.line };
        }
        case 'INPUT': {
          const target = parseLvalue('a variable to INPUT into');
          endOfStatement();
          return { k: 'input', target: target, line: t.line };
        }
        case 'OUTPUT': {
          const items = [];
          do { items.push(parseExpr()); } while (isOp(',') && next());
          endOfStatement();
          return { k: 'output', items: items, line: t.line };
        }
        case 'IF': {
          const cond = parseExpr();
          skipNl();
          expectKw('THEN', 'IF needs THEN after its condition');
          const thenB = parseBlock(['ELSE', 'ENDIF'], t);
          let elseB = null;
          if (isKw('ELSE')) { next(); elseB = parseBlock(['ENDIF'], t); }
          expectKw('ENDIF');
          return { k: 'if', cond: cond, then: thenB, else: elseB, line: t.line };
        }
        case 'CASE': {
          expectKw('OF', 'Write CASE OF and then the variable');
          const e = parseExpr();
          const clauses = [];
          let other = null;
          for (;;) {
            skipNl();
            if (isKw('ENDCASE')) { next(); break; }
            if (peek().t === 'eof') fail('CASE on line ' + t.line + ' has no ENDCASE.');
            if (isKw('OTHERWISE')) {
              const o = next();
              if (isOp(':')) next();
              other = parseCaseBody(t);
              other.line = o.line;
              continue;
            }
            if (other) fail('OTHERWISE must be the last choice in a CASE.');
            const labels = [];
            const lt = peek();
            do {
              const lo = parseExpr();
              if (isKw('TO')) { next(); labels.push({ lo: lo, hi: parseExpr() }); } else labels.push({ v: lo });
            } while (isOp(',') && next());
            if (!isOp(':')) fail('Each CASE choice is a value, then a colon, then what to do, like 1 : OUTPUT "one".');
            next();
            clauses.push({ labels: labels, body: parseCaseBody(t), line: lt.line });
          }
          return { k: 'case', e: e, clauses: clauses, other: other, line: t.line };
        }
        case 'FOR': {
          const v = ident('the loop variable');
          if (!isOp('<-')) fail('A FOR loop starts like FOR I ← 1 TO 10.');
          next();
          const from = parseExpr();
          expectKw('TO', 'A FOR loop needs TO, like FOR I ← 1 TO 10');
          const to = parseExpr();
          let step = null;
          if (isKw('STEP')) { next(); step = parseExpr(); }
          const body = parseBlock(['NEXT'], t);
          next();
          if (peek().t === 'id') {
            const nv = next();
            if (nv.v.toLowerCase() !== v.v.toLowerCase()) fail('NEXT ' + nv.v + ' does not match FOR ' + v.v + ' on line ' + t.line + '.', nv);
          }
          endOfStatement();
          return { k: 'for', v: v.v, from: from, to: to, step: step, body: body, line: t.line };
        }
        case 'WHILE': {
          const cond = parseExpr();
          if (isKw('DO')) next();
          const body = parseBlock(['ENDWHILE'], t);
          next();
          return { k: 'while', cond: cond, body: body, line: t.line };
        }
        case 'REPEAT': {
          const body = parseBlock(['UNTIL'], t);
          next();
          const cond = parseExpr();
          endOfStatement();
          return { k: 'repeat', cond: cond, body: body, line: t.line };
        }
        case 'OPENFILE': {
          const f = parseExpr();
          expectKw('FOR', 'Write OPENFILE "name.txt" FOR READ (or WRITE or APPEND)');
          const m = peek();
          if (m.t !== 'id' || !['READ', 'WRITE', 'APPEND'].includes(m.v)) {
            if (m.t === 'id' && m.v === 'RANDOM') fail('Random files are not run here: only text files (READ, WRITE, APPEND).');
            fail('The file mode is READ, WRITE or APPEND.');
          }
          next();
          endOfStatement();
          return { k: 'open', f: f, mode: m.v, line: t.line };
        }
        case 'READFILE': {
          const f = parseExpr();
          expectOp(',', 'Write READFILE "name.txt", Variable');
          const target = parseLvalue('a variable to read the line into');
          endOfStatement();
          return { k: 'readf', f: f, target: target, line: t.line };
        }
        case 'WRITEFILE': {
          const f = parseExpr();
          expectOp(',', 'Write WRITEFILE "name.txt", Value');
          const e = parseExpr();
          endOfStatement();
          return { k: 'writef', f: f, e: e, line: t.line };
        }
        case 'CLOSEFILE': {
          const f = parseExpr();
          endOfStatement();
          return { k: 'closef', f: f, line: t.line };
        }
        case 'ENDIF': case 'ENDWHILE': case 'NEXT': case 'UNTIL': case 'ENDCASE': case 'ENDPROCEDURE':
        case 'ENDFUNCTION': case 'ENDTYPE': case 'ELSE': case 'OTHERWISE':
          fail(t.v + ' here has no matching start of its block.', t);
          break;
        case 'THEN':
          fail('THEN belongs straight after an IF condition.', t);
          break;
        default:
          fail('A statement cannot start with ' + t.v + '.', t);
      }
      return null;
    }
    function parseCaseBody(opener) {
      const body = [];
      for (;;) {
        skipNl();
        const t = peek();
        if (t.t === 'eof') fail('CASE on line ' + opener.line + ' has no ENDCASE.', t);
        if (t.t === 'kw' && (t.v === 'ENDCASE' || t.v === 'OTHERWISE')) return body;
        if (body.length && isLabelLine()) return body;
        if (!body.length && isLabelLine()) return body;
        const s = parseStatement();
        if (s) body.push(s);
      }
    }

    const main = parseBlock([], null);
    return { main: main, procs: procs, types: types };
  }

  // ---- values ----
  const isNum = (v) => typeof v === 'number' || v instanceof Real;
  const nv = (v) => (v instanceof Real ? v.v : v);
  function typeName(v) {
    if (typeof v === 'number') return 'INTEGER';
    if (v instanceof Real) return 'REAL';
    if (typeof v === 'string') return v.length === 1 ? 'CHAR or STRING' : 'STRING';
    if (typeof v === 'boolean') return 'BOOLEAN';
    if (v instanceof PDate) return 'DATE';
    if (v instanceof Arr) return 'ARRAY';
    if (v instanceof Rec) return v.def.name;
    return 'nothing';
  }
  function fmtReal(x) {
    if (!isFinite(x)) return String(x);
    if (Number.isInteger(x) && Math.abs(x) < 1e16) return x + '.0';
    return String(parseFloat(x.toPrecision(12)));
  }
  const pad2 = (x) => (x < 10 ? '0' : '') + x;
  function fmt(v, line) {
    if (typeof v === 'number') return String(v);
    if (v instanceof Real) return fmtReal(v.v);
    if (typeof v === 'string') return v;
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (v instanceof PDate) return pad2(v.d) + '/' + pad2(v.m) + '/' + v.y;
    if (v instanceof Arr) throw new PErr('A whole array cannot be output at once: output its elements one by one, in a FOR loop.', line);
    if (v instanceof Rec) throw new PErr('A whole record cannot be output at once: output its fields, like Student.Name.', line);
    return String(v);
  }
  function copyVal(v) {
    if (v instanceof Arr) {
      const a = Object.create(Arr.prototype);
      a.dims = v.dims; a.elemType = v.elemType;
      a.boxes = v.boxes.map((b) => new Box(b.type, copyVal(b.v)));
      return a;
    }
    if (v instanceof Rec) {
      const r = new Rec(v.def);
      v.fields.forEach((b, k) => r.fields.set(k, new Box(b.type, copyVal(b.v), b.name)));
      return r;
    }
    return v;
  }
  const NUMRE = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/;
  const INTRE = /^\s*[+-]?\d+\s*$/;

  const DEFAULT_STEPS = 2000000;

  function runPseudocode(code, opts) {
    opts = opts || {};
    const inputs = (opts.input || []).slice();
    const maxSteps = opts.maxSteps || DEFAULT_STEPS;
    const out = [];         // program output lines
    const transcript = [];  // { t, k: 'out' | 'in' }
    const files = new Map(Object.entries(opts.files || {}).map(([k, v]) => [k, v.slice()]));
    const handles = new Map();
    let steps = 0;
    let depth = 0;
    let inputsUsed = 0;
    let prog;
    try {
      prog = parse(String(code).replace(/\r\n?/g, '\n'));
    } catch (e) {
      if (e instanceof PErr) return { output: '', transcript: [], error: { message: e.message, line: e.line }, files: {} };
      throw e;
    }
    const RET = { ret: true, v: undefined };
    const globals = new Map();

    function stepTick(line) {
      if (++steps > maxSteps) throw new PErr('The program ran more than ' + maxSteps.toLocaleString('en-GB') + ' steps, so it was stopped. Is there a loop that never ends?', line);
    }
    function resolveType(type, scope) {
      if (type.k === 'basic') return type;
      if (type.k === 'rec') {
        const def = prog.types.get(type.n.toLowerCase());
        if (!def) throw new PErr('There is no data type called ' + type.n + '. Define it with TYPE ' + type.n + ' ... ENDTYPE, or use INTEGER, REAL, CHAR, STRING, BOOLEAN or DATE.', type.line);
        return { k: 'rec', n: def.name, def: def };
      }
      if (type.k === 'array') {
        if (type.resolved) return type.resolved;
        const dims = type.dims.map((d) => {
          const lo = evaluate(d[0], scope);
          const hi = evaluate(d[1], scope);
          if (typeof lo !== 'number' || typeof hi !== 'number') throw new PErr('Array bounds must be whole numbers.', type.line);
          if (hi < lo) throw new PErr('The upper bound of an array (' + hi + ') must not be less than the lower bound (' + lo + ').', type.line);
          if ((hi - lo + 1) > 1e6) throw new PErr('That array is too big to run here.', type.line);
          return [lo, hi];
        });
        let size = 1; dims.forEach((d) => { size *= d[1] - d[0] + 1; });
        if (size > 2e6) throw new PErr('That array is too big to run here.', type.line);
        return { k: 'array', dims: dims, of: resolveType(type.of, scope) };
      }
      return type;
    }
    function makeValue(type) {
      if (type.k === 'array') return new Arr(type.dims, type.of, (type.of.k === 'array' || type.of.k === 'rec') ? () => makeValue(type.of) : null);
      if (type.k === 'rec') {
        const r = new Rec(type.def);
        type.def.fields.forEach((f) => {
          const ft = resolveType(f.type, null);
          r.fields.set(f.name.toLowerCase(), new Box(ft, (ft.k === 'basic') ? undefined : makeValue(ft), f.name));
        });
        return r;
      }
      return undefined;
    }
    function typeLabel(type) {
      if (!type) return 'any type';
      if (type.k === 'basic') return type.n;
      if (type.k === 'rec') return type.n;
      return 'ARRAY';
    }
    function coerce(v, type, what, line) {
      if (!type) return copyVal(v);
      const bad = () => new PErr(what + ' is ' + typeLabel(type) + ', so it cannot hold the ' + typeName(v) + ' value ' + describeVal(v) + '.', line);
      if (type.k === 'basic') {
        switch (type.n) {
          case 'INTEGER':
            if (typeof v === 'number') return v;
            if (v instanceof Real) {
              if (Number.isInteger(v.v)) return v.v;
              throw new PErr(what + ' is an INTEGER, so it cannot hold ' + fmtReal(v.v) + '. Use INT() or DIV for a whole number, or declare it as REAL.', line);
            }
            throw bad();
          case 'REAL':
            if (isNum(v)) return new Real(nv(v));
            throw bad();
          case 'STRING':
            if (typeof v === 'string') return v;
            if (isNum(v)) throw new PErr(what + ' is a STRING, so it cannot hold the number ' + fmt(v) + '. Use NUM_TO_STR(' + fmt(v) + ') to turn it into a string.', line);
            throw bad();
          case 'CHAR':
            if (typeof v === 'string' && v.length === 1) return v;
            if (typeof v === 'string') throw new PErr(what + ' is a CHAR, so it holds one character, not "' + v + '".', line);
            throw bad();
          case 'BOOLEAN':
            if (typeof v === 'boolean') return v;
            throw bad();
          case 'DATE':
            if (v instanceof PDate) return v;
            throw bad();
        }
      }
      if (type.k === 'rec') {
        if (v instanceof Rec && v.def === type.def) return copyVal(v);
        throw bad();
      }
      if (type.k === 'array') {
        if (v instanceof Arr && v.dims.length === type.dims.length && v.dims.every((d, i) => d[0] === type.dims[i][0] && d[1] === type.dims[i][1])) return copyVal(v);
        throw new PErr(what + ' is an array of a different size, so the whole array cannot be copied into it.', line);
      }
      return v;
    }
    function describeVal(v) {
      if (typeof v === 'string') return '"' + v + '"';
      if (v instanceof Arr) return '(an array)';
      if (v instanceof Rec) return '(a record)';
      if (v === undefined) return '(nothing)';
      return fmt(v);
    }
    function findBox(name, scope, line, forWrite) {
      const key = name.toLowerCase();
      if (scope && scope.has(key)) return scope.get(key);
      if (globals.has(key)) return globals.get(key);
      if (forWrite) {
        const b = new Box(null, undefined, name);
        (scope || globals).set(key, b);
        return b;
      }
      if (prog.procs.has(key)) {
        const pr = prog.procs.get(key);
        throw new PErr(pr.name + ' is a ' + (pr.isFunc ? 'function: call it with brackets, like ' + pr.name + '(...)' : 'procedure: run it with CALL ' + pr.name) + '.', line);
      }
      throw new PErr('The variable ' + name + ' has not been declared. Add DECLARE ' + name + ' : <type> before it is used.', line);
    }
    function describe(e, scope) {
      if (e.k === 'var') return e.name;
      if (e.k === 'idx') return describe(e.base, scope) + '[' + e.idx.map((x) => { try { return fmt(evaluate(x, scope)); } catch (er) { return '?'; } }).join(', ') + ']';
      if (e.k === 'fld') return describe(e.base, scope) + '.' + e.name;
      return 'the value';
    }
    function resolveBox(e, scope, forWrite) {
      if (e.k === 'var') {
        const b = findBox(e.name, scope, e.line, forWrite);
        if (b.isConst && forWrite) throw new PErr(e.name + ' is a CONSTANT, so its value cannot be changed.', e.line);
        return b;
      }
      if (e.k === 'idx') {
        const ab = resolveBox(e.base, scope, false);
        const a = ab.v;
        const nm = describe(e.base, scope);
        if (!(a instanceof Arr)) {
          if (typeof a === 'string') throw new PErr(nm + ' is a STRING, not an array. Use MID(' + nm + ', position, 1) to get one character.', e.line);
          throw new PErr(nm + ' is not an array, so it cannot have an index in [ ].', e.line);
        }
        if (e.idx.length !== a.dims.length) throw new PErr(nm + ' is a ' + a.dims.length + 'D array, so it needs ' + a.dims.length + ' index' + (a.dims.length > 1 ? 'es, like ' + nm + '[1, 2]' : ', like ' + nm + '[1]') + '.', e.line);
        let off = 0;
        for (let i = 0; i < a.dims.length; i++) {
          const iv = evaluate(e.idx[i], scope);
          let ix = iv;
          if (iv instanceof Real && Number.isInteger(iv.v)) ix = iv.v;
          if (typeof ix !== 'number') throw new PErr('An array index must be a whole number, not ' + describeVal(iv) + '.', e.line);
          const d = a.dims[i];
          if (ix < d[0] || ix > d[1]) {
            throw new PErr('Index ' + ix + ' is outside the array ' + nm + (a.dims.length > 1 ? ' (dimension ' + (i + 1) + ')' : '') + ', whose bounds are ' + d[0] + ' to ' + d[1] + '.', e.line);
          }
          off = off * (d[1] - d[0] + 1) + (ix - d[0]);
        }
        return a.boxes[off];
      }
      if (e.k === 'fld') {
        const rb = resolveBox(e.base, scope, false);
        const r = rb.v;
        const nm = describe(e.base, scope);
        if (!(r instanceof Rec)) throw new PErr(nm + ' is not a record, so it has no field ' + e.name + '.', e.line);
        const b = r.fields.get(e.name.toLowerCase());
        if (!b) throw new PErr('The record type ' + r.def.name + ' has no field called ' + e.name + '. Its fields are ' + r.def.fields.map((f) => f.name).join(', ') + '.', e.line);
        return b;
      }
      throw new PErr('This is not a variable.', e.line);
    }
    function readBox(b, e, scope) {
      if (b.v === undefined) {
        throw new PErr(describe(e, scope) + ' has not been given a value yet. Assign it a value (with ← or INPUT) before using it.', e.line);
      }
      return b.v;
    }
    function assign(b, v, what, line) {
      b.v = coerce(v, b.type, what, line);
    }

    function num2(a, b, op, line) {
      if (!isNum(a) || !isNum(b)) {
        if (op === '+' && (typeof a === 'string' || typeof b === 'string')) throw new PErr('+ adds numbers. To join strings use &, like "Total: " & NUM_TO_STR(X).', line);
        throw new PErr(op + ' needs two numbers, but it was given ' + describeVal(a) + ' and ' + describeVal(b) + '.', line);
      }
    }
    function arith(op, a, b, line) {
      num2(a, b, op, line);
      const x = nv(a);
      const y = nv(b);
      const ints = typeof a === 'number' && typeof b === 'number';
      switch (op) {
        case '+': return ints ? x + y : new Real(x + y);
        case '-': return ints ? x - y : new Real(x - y);
        case '*': return ints ? x * y : new Real(x * y);
        case '/':
          if (y === 0) throw new PErr('Division by zero.', line);
          return new Real(x / y);
        case 'DIV':
        case 'MOD': {
          if (!Number.isInteger(x) || !Number.isInteger(y)) throw new PErr(op + ' works on whole numbers (INTEGER), not ' + fmt(a) + ' and ' + fmt(b) + '.', line);
          if (y === 0) throw new PErr((op === 'DIV' ? 'DIV' : 'MOD') + ' by zero.', line);
          return op === 'DIV' ? Math.trunc(x / y) : x % y;
        }
        case '^': {
          const r = Math.pow(x, y);
          return ints && y >= 0 ? r : new Real(r);
        }
      }
      return undefined;
    }
    function compare(op, a, b, line) {
      let x;
      let y;
      if (isNum(a) && isNum(b)) { x = nv(a); y = nv(b); } else if (typeof a === 'string' && typeof b === 'string') { x = a; y = b; } else if (typeof a === 'boolean' && typeof b === 'boolean') {
        if (op !== '=' && op !== '<>') throw new PErr('TRUE and FALSE can only be compared with = or <>.', line);
        x = a; y = b;
      } else if (a instanceof PDate && b instanceof PDate) { x = a.valueOf(); y = b.valueOf(); } else {
        throw new PErr('Cannot compare ' + describeVal(a) + ' (' + typeName(a) + ') with ' + describeVal(b) + ' (' + typeName(b) + ').', line);
      }
      switch (op) {
        case '=': return x === y;
        case '<>': return x !== y;
        case '<': return x < y;
        case '<=': return x <= y;
        case '>': return x > y;
        case '>=': return x >= y;
      }
      return false;
    }
    function bool(v, what, line) {
      if (typeof v !== 'boolean') throw new PErr(what + ' needs TRUE or FALSE, but it was given ' + describeVal(v) + '.', line);
      return v;
    }

    function evaluate(e, scope) {
      switch (e.k) {
        case 'num': return e.real ? new Real(e.v) : e.v;
        case 'str': return e.v;
        case 'bool': return e.v;
        case 'var':
        case 'idx':
        case 'fld': return readBox(resolveBox(e, scope, false), e, scope);
        case 'un': {
          const v = evaluate(e.e, scope);
          if (e.op === 'NOT') return !bool(v, 'NOT', e.line);
          if (!isNum(v)) throw new PErr('A minus sign needs a number, not ' + describeVal(v) + '.', e.line);
          return v instanceof Real ? new Real(-v.v) : -v;
        }
        case 'bin': {
          if (e.op === 'AND') { const l = bool(evaluate(e.l, scope), 'AND', e.line); return l ? bool(evaluate(e.r, scope), 'AND', e.line) : false; }
          if (e.op === 'OR') { const l = bool(evaluate(e.l, scope), 'OR', e.line); return l ? true : bool(evaluate(e.r, scope), 'OR', e.line); }
          const a = evaluate(e.l, scope);
          const b = evaluate(e.r, scope);
          if (e.op === '&') {
            if (typeof a !== 'string' || typeof b !== 'string') {
              const n = typeof a !== 'string' ? a : b;
              if (isNum(n)) throw new PErr('& joins strings, but ' + fmt(n) + ' is a number. Use NUM_TO_STR(' + fmt(n) + ') to turn it into a string first.', e.line);
              throw new PErr('& joins strings, but it was given ' + describeVal(n) + ' (' + typeName(n) + ').', e.line);
            }
            return a + b;
          }
          if (['=', '<>', '<', '<=', '>', '>='].includes(e.op)) return compare(e.op, a, b, e.line);
          return arith(e.op, a, b, e.line);
        }
        case 'call': return callFn(e, scope);
      }
      throw new PErr('Cannot work out this value.', e.line);
    }

    // ---- built-in functions ----
    function needArgs(name, args, n, eg, line) {
      if (args.length !== n) throw new PErr(name + ' takes ' + n + ' value' + (n === 1 ? '' : 's') + ', like ' + eg + '.', line);
    }
    function needStr(v, name, eg, line) { if (typeof v !== 'string') throw new PErr(name + ' needs a string, but it was given ' + describeVal(v) + '. Example: ' + eg + '.', line); return v; }
    function needInt(v, name, eg, line) {
      if (v instanceof Real && Number.isInteger(v.v)) return v.v;
      if (typeof v !== 'number') throw new PErr(name + ' needs a whole number, but it was given ' + describeVal(v) + '. Example: ' + eg + '.', line);
      return v;
    }
    function needNum(v, name, eg, line) { if (!isNum(v)) throw new PErr(name + ' needs a number, but it was given ' + describeVal(v) + '. Example: ' + eg + '.', line); return nv(v); }
    function fileOf(e, scope, line) {
      const f = evaluate(e, scope);
      if (typeof f !== 'string') throw new PErr('A file name is a string, like "data.txt".', line);
      return f;
    }
    const BUILTINS = {
      LENGTH: (a, L) => { needArgs('LENGTH', a, 1, 'LENGTH("Hello")', L); return needStr(a[0], 'LENGTH', 'LENGTH("Hello")', L).length; },
      LEFT: (a, L) => {
        needArgs('LEFT', a, 2, 'LEFT("Hello", 2)', L);
        const s = needStr(a[0], 'LEFT', 'LEFT("Hello", 2)', L); const k = needInt(a[1], 'LEFT', 'LEFT("Hello", 2)', L);
        if (k < 0 || k > s.length) throw new PErr('LEFT asked for ' + k + ' characters of "' + s + '", which has ' + s.length + '.', L);
        return s.slice(0, k);
      },
      RIGHT: (a, L) => {
        needArgs('RIGHT', a, 2, 'RIGHT("Hello", 3)', L);
        const s = needStr(a[0], 'RIGHT', 'RIGHT("Hello", 3)', L); const k = needInt(a[1], 'RIGHT', 'RIGHT("Hello", 3)', L);
        if (k < 0 || k > s.length) throw new PErr('RIGHT asked for ' + k + ' characters of "' + s + '", which has ' + s.length + '.', L);
        return k === 0 ? '' : s.slice(-k);
      },
      MID: (a, L) => {
        needArgs('MID', a, 3, 'MID("Hello", 2, 3)', L);
        const s = needStr(a[0], 'MID', 'MID("Hello", 2, 3)', L); const x = needInt(a[1], 'MID', 'MID("Hello", 2, 3)', L); const k = needInt(a[2], 'MID', 'MID("Hello", 2, 3)', L);
        if (x < 1 || k < 0 || x + k - 1 > s.length) throw new PErr('MID asked for ' + k + ' character' + (k === 1 ? '' : 's') + ' from position ' + x + ' of "' + s + '", which has ' + s.length + ' characters (positions start at 1).', L);
        return s.substr(x - 1, k);
      },
      LCASE: (a, L) => { needArgs('LCASE', a, 1, "LCASE('W')", L); return needStr(a[0], 'LCASE', "LCASE('W')", L).toLowerCase(); },
      UCASE: (a, L) => { needArgs('UCASE', a, 1, "UCASE('a')", L); return needStr(a[0], 'UCASE', "UCASE('a')", L).toUpperCase(); },
      TO_UPPER: (a, L) => { needArgs('TO_UPPER', a, 1, 'TO_UPPER("abc")', L); return needStr(a[0], 'TO_UPPER', 'TO_UPPER("abc")', L).toUpperCase(); },
      TO_LOWER: (a, L) => { needArgs('TO_LOWER', a, 1, 'TO_LOWER("ABC")', L); return needStr(a[0], 'TO_LOWER', 'TO_LOWER("ABC")', L).toLowerCase(); },
      NUM_TO_STR: (a, L) => { needArgs('NUM_TO_STR', a, 1, 'NUM_TO_STR(87.5)', L); needNum(a[0], 'NUM_TO_STR', 'NUM_TO_STR(87.5)', L); return fmt(a[0]); },
      STR_TO_NUM: (a, L) => {
        needArgs('STR_TO_NUM', a, 1, 'STR_TO_NUM("23.45")', L);
        const s = needStr(a[0], 'STR_TO_NUM', 'STR_TO_NUM("23.45")', L);
        if (!NUMRE.test(s)) throw new PErr('STR_TO_NUM cannot turn "' + s + '" into a number. Check it first with IS_NUM.', L);
        return INTRE.test(s) ? parseInt(s, 10) : new Real(parseFloat(s));
      },
      IS_NUM: (a, L) => { needArgs('IS_NUM', a, 1, 'IS_NUM("12.36")', L); return NUMRE.test(needStr(a[0], 'IS_NUM', 'IS_NUM("12.36")', L)); },
      ASC: (a, L) => {
        needArgs('ASC', a, 1, "ASC('A')", L);
        const s = needStr(a[0], 'ASC', "ASC('A')", L);
        if (s.length !== 1) throw new PErr('ASC needs one character, not "' + s + '".', L);
        return s.charCodeAt(0);
      },
      CHR: (a, L) => { needArgs('CHR', a, 1, 'CHR(65)', L); const k = needInt(a[0], 'CHR', 'CHR(65)', L); if (k < 0 || k > 65535) throw new PErr('CHR needs a character code from 0 to 65535.', L); return String.fromCharCode(k); },
      INT: (a, L) => { needArgs('INT', a, 1, 'INT(27.5415)', L); return Math.trunc(needNum(a[0], 'INT', 'INT(27.5415)', L)); },
      RAND: (a, L) => { needArgs('RAND', a, 1, 'RAND(87)', L); return new Real(Math.random() * needNum(a[0], 'RAND', 'RAND(87)', L)); },
      RANDOM: (a, L) => { needArgs('RANDOM', a, 0, 'RANDOM()', L); return new Real(Math.random()); },
      DIV: (a, L) => { needArgs('DIV', a, 2, 'DIV(10, 3)', L); return arith('DIV', a[0], a[1], L); },
      MOD: (a, L) => { needArgs('MOD', a, 2, 'MOD(10, 3)', L); return arith('MOD', a[0], a[1], L); },
      SUBSTRING: (a, L) => BUILTINS.MID(a, L),
      ONECHAR: (a, L) => { needArgs('ONECHAR', a, 2, 'ONECHAR("Hello", 2)', L); return BUILTINS.MID([a[0], a[1], 1], L); },
      SETDATE: (a, L) => {
        needArgs('SETDATE', a, 3, 'SETDATE(26, 10, 2003)', L);
        const d = needInt(a[0], 'SETDATE', 'SETDATE(26, 10, 2003)', L); const m = needInt(a[1], 'SETDATE', 'SETDATE(26, 10, 2003)', L); const y = needInt(a[2], 'SETDATE', 'SETDATE(26, 10, 2003)', L);
        const js = new Date(Date.UTC(y, m - 1, d));
        if (m < 1 || m > 12 || js.getUTCDate() !== d) throw new PErr(d + '/' + m + '/' + y + ' is not a real date.', L);
        return new PDate(d, m, y);
      },
      DAY: (a, L) => { needArgs('DAY', a, 1, 'DAY(Today)', L); if (!(a[0] instanceof PDate)) throw new PErr('DAY needs a DATE.', L); return a[0].d; },
      MONTH: (a, L) => { needArgs('MONTH', a, 1, 'MONTH(Today)', L); if (!(a[0] instanceof PDate)) throw new PErr('MONTH needs a DATE.', L); return a[0].m; },
      YEAR: (a, L) => { needArgs('YEAR', a, 1, 'YEAR(Today)', L); if (!(a[0] instanceof PDate)) throw new PErr('YEAR needs a DATE.', L); return a[0].y; },
      DAYINDEX: (a, L) => { needArgs('DAYINDEX', a, 1, 'DAYINDEX(Today)', L); if (!(a[0] instanceof PDate)) throw new PErr('DAYINDEX needs a DATE.', L); return new Date(Date.UTC(a[0].y, a[0].m - 1, a[0].d)).getUTCDay() + 1; },
      NOW: (a, L) => { needArgs('NOW', a, 0, 'NOW()', L); const t = new Date(); return new PDate(t.getDate(), t.getMonth() + 1, t.getFullYear()); },
      TODAY: (a, L) => BUILTINS.NOW(a, L)
    };

    function callFn(e, scope) {
      const key = e.name.toLowerCase();
      const pr = prog.procs.get(key);
      if (pr) {
        if (!pr.isFunc) throw new PErr(pr.name + ' is a PROCEDURE, so it gives back no value. Run it on its own line with CALL ' + pr.name + '(...).', e.line);
        return invoke(pr, e.args, scope, e.line);
      }
      const up = e.name.toUpperCase();
      if (up === 'EOF') {
        if (e.args.length !== 1) throw new PErr('EOF takes the file name, like EOF("data.txt").', e.line);
        const f = fileOf(e.args[0], scope, e.line);
        const h = handles.get(f);
        if (!h) throw new PErr('The file ' + f + ' is not open. Use OPENFILE "' + f + '" FOR READ first.', e.line);
        if (h.mode !== 'READ') throw new PErr('EOF only works on a file opened FOR READ.', e.line);
        return h.pos >= files.get(f).length;
      }
      const fn = BUILTINS[up];
      if (!fn) {
        const b = (scope && scope.get(key)) || globals.get(key);
        if (b && b.v instanceof Arr) throw new PErr(e.name + ' is an array: use square brackets, like ' + e.name + '[1].', e.line);
        throw new PErr('There is no function called ' + e.name + '.', e.line);
      }
      return fn(e.args.map((x) => evaluate(x, scope)), e.line);
    }

    function invoke(pr, argExprs, scope, line) {
      if (argExprs.length !== pr.params.length) {
        throw new PErr(pr.name + ' takes ' + pr.params.length + ' parameter' + (pr.params.length === 1 ? '' : 's') + ' but was given ' + argExprs.length + '.', line);
      }
      const local = new Map();
      pr.params.forEach((pa, i) => {
        const ae = argExprs[i];
        const key = pa.name.toLowerCase();
        if (pa.byref) {
          if (!(ae.k === 'var' || ae.k === 'idx' || ae.k === 'fld')) throw new PErr('Parameter ' + pa.name + ' of ' + pr.name + ' is BYREF, so it must be given a variable, not a value.', line);
          local.set(key, resolveBox(ae, scope, false));
        } else {
          const t = resolveType(pa.type, scope);
          const b = new Box(t, undefined, pa.name);
          assign(b, evaluate(ae, scope), 'Parameter ' + pa.name + ' of ' + pr.name, line);
          local.set(key, b);
        }
      });
      if (++depth > 1000) throw new PErr('More than 1000 calls are waiting to finish, so the program was stopped. Does the recursion reach a base case?', line);
      let r;
      try { r = execBlock(pr.body, local); } finally { depth--; }
      if (pr.isFunc) {
        if (!r || r.v === undefined) throw new PErr('The function ' + pr.name + ' ended without a RETURN value.', line);
        return coerce(r.v, resolveType(pr.returns, local), 'The value returned by ' + pr.name, r.line || line);
      }
      return undefined;
    }

    function inputValue(raw, type, what, line) {
      const s = raw;
      if (!type) {
        if (INTRE.test(s)) return parseInt(s, 10);
        if (NUMRE.test(s)) return new Real(parseFloat(s));
        return s;
      }
      if (type.k !== 'basic') throw new PErr('INPUT reads one value, so it needs a simple variable, not a whole ' + (type.k === 'array' ? 'array' : 'record') + '.', line);
      switch (type.n) {
        case 'INTEGER':
          if (!INTRE.test(s)) throw new PErr(what + ' is an INTEGER, but the input was "' + s + '". Put a whole number on that line of the Input box.', line);
          return parseInt(s, 10);
        case 'REAL':
          if (!NUMRE.test(s)) throw new PErr(what + ' is REAL, but the input was "' + s + '". Put a number on that line of the Input box.', line);
          return new Real(parseFloat(s));
        case 'BOOLEAN':
          if (/^\s*true\s*$/i.test(s)) return true;
          if (/^\s*false\s*$/i.test(s)) return false;
          throw new PErr(what + ' is BOOLEAN, so the input must be TRUE or FALSE, not "' + s + '".', line);
        case 'CHAR':
          if (s.length !== 1) throw new PErr(what + ' is a CHAR, so the input must be one character, not "' + s + '".', line);
          return s;
        case 'DATE': {
          const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(s);
          if (!m) throw new PErr(what + ' is a DATE: type it as dd/mm/yyyy.', line);
          return BUILTINS.SETDATE([+m[1], +m[2], +m[3]], line);
        }
        default: return s;
      }
    }

    function execBlock(stmts, scope) {
      for (let i = 0; i < stmts.length; i++) {
        const r = exec(stmts[i], scope);
        if (r) return r;
      }
      return null;
    }
    function exec(s, scope) {
      stepTick(s.line);
      switch (s.k) {
        case 'decl': {
          const t = resolveType(s.type, scope);
          s.names.forEach((nm) => {
            const b = new Box(t, t.k === 'basic' ? undefined : makeValue(t), nm);
            (scope || globals).set(nm.toLowerCase(), b);
          });
          return null;
        }
        case 'const': {
          const v = evaluate(s.e, scope);
          const b = new Box(null, v, s.name);
          b.isConst = true;
          (scope || globals).set(s.name.toLowerCase(), b);
          return null;
        }
        case 'assign': {
          const v = evaluate(s.e, scope);
          const b = resolveBox(s.target, scope, true);
          assign(b, v, describe(s.target, scope), s.line);
          return null;
        }
        case 'input': {
          const b = resolveBox(s.target, scope, true);
          if (!inputs.length) throw new PErr('INPUT ' + describe(s.target, scope) + ' needs a value, but the Input box has no more lines. Put one value on each line of the Input box.', s.line);
          const raw = String(inputs.shift());
          inputsUsed++;
          transcript.push({ t: raw, k: 'in' });
          b.v = inputValue(raw, b.type, describe(s.target, scope), s.line);
          return null;
        }
        case 'output': {
          const text = s.items.map((x) => fmt(evaluate(x, scope), s.line)).join('');
          out.push(text);
          transcript.push({ t: text, k: 'out' });
          if (out.length > 20000) throw new PErr('The program printed more than 20,000 lines, so it was stopped.', s.line);
          return null;
        }
        case 'if': {
          const c = bool(evaluate(s.cond, scope), 'The IF condition', s.line);
          if (c) return execBlock(s.then, scope);
          if (s.else) return execBlock(s.else, scope);
          return null;
        }
        case 'case': {
          const v = evaluate(s.e, scope);
          for (const cl of s.clauses) {
            for (const lb of cl.labels) {
              let hit;
              if (lb.v) hit = compare('=', v, evaluate(lb.v, scope), cl.line);
              else hit = compare('>=', v, evaluate(lb.lo, scope), cl.line) && compare('<=', v, evaluate(lb.hi, scope), cl.line);
              if (hit) return execBlock(cl.body, scope);
            }
          }
          if (s.other) return execBlock(s.other, scope);
          return null;
        }
        case 'for': {
          const from = evaluate(s.from, scope);
          const to = evaluate(s.to, scope);
          const step = s.step ? evaluate(s.step, scope) : 1;
          [from, to, step].forEach((x) => { if (!isNum(x)) throw new PErr('FOR needs numbers for its start, end and STEP, not ' + describeVal(x) + '.', s.line); });
          const st = nv(step);
          if (st === 0) throw new PErr('A FOR loop cannot have STEP 0.', s.line);
          const ints = typeof from === 'number' && typeof to === 'number' && typeof step === 'number';
          const b = findBox(s.v, scope, s.line, true);
          const end = nv(to);
          let k = nv(from);
          const what = s.v;
          while (st > 0 ? k <= end + 1e-12 : k >= end - 1e-12) {
            assign(b, ints ? k : new Real(k), what, s.line);
            const r = execBlock(s.body, scope);
            if (r) return r;
            stepTick(s.line);
            k = ints ? k + st : parseFloat((k + st).toPrecision(15));
          }
          return null;
        }
        case 'while': {
          for (;;) {
            if (!bool(evaluate(s.cond, scope), 'The WHILE condition', s.line)) return null;
            const r = execBlock(s.body, scope);
            if (r) return r;
            stepTick(s.line);
          }
        }
        // falls through (never reached)
        case 'repeat': {
          for (;;) {
            const r = execBlock(s.body, scope);
            if (r) return r;
            if (bool(evaluate(s.cond, scope), 'The UNTIL condition', s.line)) return null;
            stepTick(s.line);
          }
        }
        // falls through (never reached)
        case 'call': {
          const pr = prog.procs.get(s.name.toLowerCase());
          if (!pr) {
            if (BUILTINS[s.name.toUpperCase()]) throw new PErr(s.name + ' is a function that gives back a value: use it in an expression, like X ← ' + s.name + '(...).', s.line);
            throw new PErr('There is no procedure called ' + s.name + '.', s.line);
          }
          if (pr.isFunc) throw new PErr(pr.name + ' is a FUNCTION: use its value in an expression, like X ← ' + pr.name + '(...), instead of CALL.', s.line);
          invoke(pr, s.args, scope, s.line);
          return null;
        }
        case 'return': {
          if (!scope) throw new PErr('RETURN can only be used inside a FUNCTION or PROCEDURE.', s.line);
          return { ret: true, v: s.e ? evaluate(s.e, scope) : RET.v, line: s.line };
        }
        case 'open': {
          const f = fileOf(s.f, scope, s.line);
          if (handles.has(f)) throw new PErr('The file ' + f + ' is already open. CLOSEFILE it first.', s.line);
          if (s.mode === 'READ') {
            if (!files.has(f)) throw new PErr('There is no file called ' + f + ' yet. Write it first with OPENFILE "' + f + '" FOR WRITE.', s.line);
          } else if (s.mode === 'WRITE' || !files.has(f)) files.set(f, []);
          handles.set(f, new FileHandle(s.mode));
          return null;
        }
        case 'readf': {
          const f = fileOf(s.f, scope, s.line);
          const h = handles.get(f);
          if (!h) throw new PErr('The file ' + f + ' is not open. Use OPENFILE "' + f + '" FOR READ first.', s.line);
          if (h.mode !== 'READ') throw new PErr('The file ' + f + ' was opened FOR ' + h.mode + ', so it cannot be read.', s.line);
          const lines = files.get(f);
          if (h.pos >= lines.length) throw new PErr('READFILE went past the end of ' + f + '. Test EOF("' + f + '") before reading.', s.line);
          const b = resolveBox(s.target, scope, true);
          b.v = inputValue(lines[h.pos++], b.type && b.type.k === 'basic' && b.type.n !== 'STRING' ? b.type : (b.type || { k: 'basic', n: 'STRING' }), describe(s.target, scope), s.line);
          return null;
        }
        case 'writef': {
          const f = fileOf(s.f, scope, s.line);
          const h = handles.get(f);
          if (!h) throw new PErr('The file ' + f + ' is not open. Use OPENFILE "' + f + '" FOR WRITE (or APPEND) first.', s.line);
          if (h.mode === 'READ') throw new PErr('The file ' + f + ' was opened FOR READ, so it cannot be written to.', s.line);
          files.get(f).push(fmt(evaluate(s.e, scope), s.line));
          return null;
        }
        case 'closef': {
          const f = fileOf(s.f, scope, s.line);
          if (!handles.has(f)) throw new PErr('The file ' + f + ' is not open, so it cannot be closed.', s.line);
          handles.delete(f);
          return null;
        }
      }
      throw new PErr('Cannot run this statement.', s.line);
    }

    let error = null;
    try {
      execBlock(prog.main, null);
    } catch (e) {
      if (e instanceof PErr) error = { message: e.message, line: e.line };
      else if (e instanceof RangeError) error = { message: 'Too many calls inside calls, so the program was stopped. Does the recursion reach a base case?', line: null };
      else throw e;
    }
    const fo = {};
    files.forEach((v, k) => { fo[k] = v; });
    return { output: out.join('\n'), lines: out, transcript: transcript, error: error, files: fo, steps: steps, inputsUsed: inputsUsed };
  }

  /* =====================================================================================
     Cambridge assembly language (9618 syllabus 4.2): assembler and machine
     ===================================================================================== */

  const ASM_OPS = {
    LDM: 'imm', LDD: 'addr', LDI: 'addr', LDX: 'addr', LDR: 'imm', MOV: 'reg', STO: 'addr',
    ADD: 'immaddr', SUB: 'immaddr', INC: 'reg2', DEC: 'reg2', JMP: 'addr', CMP: 'immaddr', CMI: 'addr',
    JPE: 'addr', JPN: 'addr', IN: 'none', OUT: 'none', END: 'none',
    AND: 'immaddr', OR: 'immaddr', XOR: 'immaddr', LSL: 'imm', LSR: 'imm'
  };
  const ASM_HELP = {
    imm: 'a number such as #5, #B0101 or #&1F',
    addr: 'an address: a label such as COUNT, or a number such as 200',
    immaddr: 'a number such as #5, or an address such as COUNT',
    reg: 'the register IX',
    reg2: 'a register: ACC or IX',
    none: 'nothing after it'
  };
  // A number written as #n, #Bn, #&n, Bn or &n (or a plain denary number for data).
  function asmNumber(s, allowPlain) {
    let m;
    if ((m = /^#?B([01]+)$/i.exec(s))) return parseInt(m[1], 2);
    if ((m = /^#?&([0-9A-F]+)$/i.exec(s))) return parseInt(m[1], 16);
    if ((m = /^#([+-]?\d+)$/.exec(s))) return parseInt(m[1], 10);
    if (allowPlain && (m = /^[+-]?\d+$/.exec(s))) return parseInt(s, 10);
    return null;
  }

  function assemble(code) {
    const src = String(code).replace(/\r\n?/g, '\n').split('\n');
    const items = [];
    const labels = new Map();
    let pending = [];
    let addr = null;
    const err = (msg, line) => { const e = new PErr(msg, line); throw e; };
    src.forEach((raw, i) => {
      const line = i + 1;
      let s = raw.replace(/(\/\/|;).*$/, '').trim();
      if (!s) return;
      let at = null;
      let m = /^(\d+)\s*:?\s+(\S.*)$/.exec(s);
      if (m && !/^\d+\s*:\s*[-+]?\d+$/.test(s)) { at = parseInt(m[1], 10); s = m[2]; }
      m = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(s);
      if (m) {
        const lb = m[1];
        if (ASM_OPS[lb.toUpperCase()] && !m[2]) err(lb + ' is an instruction, so it cannot be a label.', line);
        if (labels.has(lb.toUpperCase()) || pending.some((p) => p.name.toUpperCase() === lb.toUpperCase())) err('The label ' + lb + ' is used twice.', line);
        pending.push({ name: lb, line: line });
        s = m[2].trim();
        if (!s) { if (at != null) addr = at; return; }
      }
      if (at != null) addr = at;
      if (addr == null) addr = 0;
      const here = addr++;
      const parts = s.split(/\s+/);
      const head = parts[0];
      const val = asmNumber(head, true);
      let item;
      if (val != null && parts.length === 1) {
        item = { kind: 'data', value: val, line: line, addr: here };
      } else {
        const op = head.toUpperCase();
        const form = ASM_OPS[op];
        if (!form) err('"' + head + '" is not an instruction in the Cambridge instruction set.', line);
        if (parts.length > 2) err(op + ' takes ' + ASM_HELP[form] + '.', line);
        const operand = parts[1] || '';
        item = { kind: 'ins', op: op, operand: operand, form: form, line: line, addr: here, text: s };
        if (form === 'none' && operand) err(op + ' takes nothing after it.', line);
        if (form !== 'none' && !operand) err(op + ' needs ' + ASM_HELP[form] + '.', line);
        if (form === 'imm') {
          item.n = asmNumber(operand, false);
          if (item.n == null) err(op + ' needs ' + ASM_HELP.imm + ', not ' + operand + '.', line);
        } else if (form === 'reg') {
          if (operand.toUpperCase() !== 'IX') err('MOV moves the ACC into IX: write MOV IX.', line);
        } else if (form === 'reg2') {
          if (!/^(ACC|IX)$/i.test(operand)) err(op + ' needs ' + ASM_HELP.reg2 + ', not ' + operand + '.', line);
          item.reg = operand.toUpperCase();
        } else if (form === 'immaddr') {
          const n = /^[#&]|^B[01]+$/i.test(operand) ? asmNumber(operand, false) : null;
          if (n != null) item.n = n;
          else if (operand[0] === '#') err(op + ' needs ' + ASM_HELP.immaddr + ', not ' + operand + '.', line);
          else item.ref = operand;
        } else if (form === 'addr') {
          if (operand[0] === '#') err(op + ' needs ' + ASM_HELP.addr + '. A # number is a value, not an address.', line);
          item.ref = operand;
        }
      }
      pending.forEach((p) => labels.set(p.name.toUpperCase(), { name: p.name, addr: here }));
      if (pending.length) item.label = pending.map((p) => p.name).join(', ');
      pending = [];
      if (items.some((o) => o.addr === here)) err('Two lines are at address ' + here + '.', line);
      items.push(item);
    });
    if (pending.length) err('The label ' + pending[0].name + ' has nothing after it.', pending[0].line);
    // Resolve the address operands.
    items.forEach((it) => {
      if (it.kind !== 'ins' || it.ref == null) return;
      const r = it.ref;
      if (/^\d+$/.test(r)) { it.a = parseInt(r, 10); return; }
      const lb = labels.get(r.toUpperCase());
      if (lb) { it.a = lb.addr; return; }
      if (/^B[01]+$/i.test(r)) { it.n = asmNumber(r, false); delete it.ref; return; }
      err('There is no label called ' + r + '.', it.line);
    });
    if (!items.some((it) => it.kind === 'ins')) err('There are no instructions to run.', 1);
    return { items: items, labels: labels };
  }

  function AsmMachine(code, input) {
    const prog = assemble(code);
    const mem = new Map();
    prog.items.forEach((it) => mem.set(it.addr, it.kind === 'ins' ? { ins: it } : { v: it.value, label: it.label, line: it.line }));
    const first = prog.items.find((it) => it.kind === 'ins');
    let chars = Array.isArray(input) ? input.join('') : String(input || '');
    const m = {
      prog: prog, mem: mem, pc: first.addr, acc: 0, ix: 0, flag: null, out: [], steps: 0, halted: false, error: null,
      written: new Set(), lastAddr: null, maxSteps: 100000,
      lineOf(a) { const c = mem.get(a); return c && c.ins ? c.ins.line : null; },
      step() {
        if (m.halted || m.error) return false;
        try { doStep(); } catch (e) {
          if (e instanceof PErr) { m.error = { message: e.message, line: e.line }; return false; }
          throw e;
        }
        return !m.halted;
      },
      run() {
        while (!m.halted && !m.error) {
          if (m.steps >= m.maxSteps) { m.error = { message: 'The program ran ' + m.maxSteps.toLocaleString('en-GB') + ' instructions without reaching END, so it was stopped. Is there a loop that never ends?', line: m.lineOf(m.pc) }; break; }
          m.step();
        }
        return m;
      },
      text() { return m.out.map((o) => o.ch).join(''); },
      data() {
        const rows = [];
        Array.from(mem.keys()).sort((a, b) => a - b).forEach((a) => {
          const c = mem.get(a);
          if (!c.ins) rows.push({ addr: a, label: c.label || '', v: c.v });
        });
        return rows;
      }
    };
    function read(a, line) {
      const c = mem.get(a);
      if (!c) throw new PErr('Address ' + a + ' has nothing stored in it.', line);
      if (c.ins) throw new PErr('Address ' + a + ' holds the instruction "' + c.ins.text + '", not data.', line);
      m.lastAddr = a;
      return c.v;
    }
    function val(ins) { return ins.n != null ? ins.n : read(ins.a, ins.line); }
    function doStep() {
      const c = mem.get(m.pc);
      if (!c) throw new PErr('The program reached address ' + m.pc + ', where there is no instruction. Is END missing?', m.lineOf(m.pc - 1));
      if (!c.ins) throw new PErr('The program reached address ' + m.pc + ', which holds data (' + c.v + '), not an instruction. Is END missing?', c.line);
      const ins = c.ins;
      const L = ins.line;
      m.steps++;
      m.lastAddr = null;
      let next = m.pc + 1;
      switch (ins.op) {
        case 'LDM': m.acc = ins.n; break;
        case 'LDD': m.acc = read(ins.a, L); break;
        case 'LDI': m.acc = read(read(ins.a, L), L); break;
        case 'LDX': m.acc = read(ins.a + m.ix, L); break;
        case 'LDR': m.ix = ins.n; break;
        case 'MOV': m.ix = m.acc; break;
        case 'STO': {
          const t = mem.get(ins.a);
          if (t && t.ins) throw new PErr('STO would overwrite the instruction at address ' + ins.a + '.', L);
          if (t) t.v = m.acc; else mem.set(ins.a, { v: m.acc, label: '', line: L });
          m.written.add(ins.a);
          m.lastAddr = ins.a;
          break;
        }
        case 'ADD': m.acc = m.acc + val(ins); break;
        case 'SUB': m.acc = m.acc - val(ins); break;
        case 'INC': if (ins.reg === 'IX') m.ix++; else m.acc++; break;
        case 'DEC': if (ins.reg === 'IX') m.ix--; else m.acc--; break;
        case 'JMP': next = ins.a; break;
        case 'CMP': m.flag = m.acc === val(ins); break;
        case 'CMI': m.flag = m.acc === read(read(ins.a, L), L); break;
        case 'JPE':
        case 'JPN':
          if (m.flag === null) throw new PErr(ins.op + ' jumps on the result of a compare, but no CMP or CMI has run yet.', L);
          if (m.flag === (ins.op === 'JPE')) next = ins.a;
          break;
        case 'IN':
          if (!chars.length) throw new PErr('IN needs a character, but the Input box has none left. Type the characters to key in there.', L);
          m.acc = chars.charCodeAt(0);
          chars = chars.slice(1);
          break;
        case 'OUT': {
          const code = m.acc;
          m.out.push({ code: code, ch: code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '?' });
          break;
        }
        case 'END': m.halted = true; next = m.pc; break;
        case 'AND': m.acc = m.acc & val(ins); break;
        case 'OR': m.acc = m.acc | val(ins); break;
        case 'XOR': m.acc = m.acc ^ val(ins); break;
        case 'LSL': m.acc = (m.acc << ins.n) & 0xff; break;
        case 'LSR': m.acc = (m.acc & 0xff) >>> ins.n; break;
      }
      m.pc = next;
    }
    return m;
  }

  function runAsm(code, opts) {
    opts = opts || {};
    let m;
    try {
      m = AsmMachine(code, opts.input || '');
    } catch (e) {
      if (e instanceof PErr) return { output: '', codes: [], error: { message: e.message, line: e.line }, acc: null, ix: null, data: [] };
      throw e;
    }
    if (opts.maxSteps) m.maxSteps = opts.maxSteps;
    m.run();
    return { output: m.text(), codes: m.out.map((o) => o.code), error: m.error, acc: m.acc, ix: m.ix, flag: m.flag, data: m.data(), steps: m.steps };
  }

  const api = { runPseudocode: runPseudocode, runAsm: runAsm, AsmMachine: AsmMachine, assemble: assemble };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* =====================================================================================
     The code boxes on the page
     ===================================================================================== */

  const LANGS = {
    pseudocode: { name: 'Pseudocode', file: 'pseudocode.txt', reads: /\bINPUT\b/, inputHint: 'One value per line. Each INPUT takes the next line.' },
    asm: { name: 'Assembly language', file: 'program.asm', reads: /^\s*(?:\d+\s+)?(?:[A-Za-z_]\w*\s*:\s*)?IN\s*(?:;|\/\/|$)/im, inputHint: 'The characters to key in. Each IN takes the next character and puts its ASCII code in the ACC.' },
    python: { name: 'Python', file: 'program.py', reads: /\binput\s*\(/, inputHint: 'One value per line. Each input() takes the next line.' },
    sql: { name: 'SQL', file: 'query.sql', reads: null },
    web: { name: 'Web page', file: 'page.html', reads: null },
    js: { name: 'JavaScript', file: 'script.js', reads: /\bprompt\s*\(/, inputHint: 'One value per line. Each prompt() takes the next line.' }
  };
  const PY_BASE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
  const SQL_BASE = 'https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/';
  const PY_LIMIT = 10000;
  const JS_LIMIT = 5000;
  const OFFLINE = ' could not be downloaded. Check that you are online, then press Run again.';
  let uid = 0;

  function h(tag, attrs, kids) {
    const n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      });
    }
    (kids || []).forEach((c) => { if (c != null) n.append(c); });
    return n;
  }
  const btn = (label, cls, extra) => h('button', Object.assign({ type: 'button', class: 'ctl-btn cr-btn' + (cls ? ' ' + cls : ''), text: label }, extra || {}));

  /* ---- the editor: a textarea that indents with Tab and grows with its text ---- */
  function editor(value, label, hintId, rows) {
    const ta = h('textarea', {
      class: 'cr-code', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off',
      wrap: 'off', rows: String(rows || 3), 'aria-label': label, 'aria-describedby': hintId
    });
    ta.value = value;
    let leave = false;
    const grow = () => {
      ta.style.height = 'auto';
      ta.style.height = (ta.scrollHeight + 2) + 'px';
    };
    const insert = (s) => {
      ta.focus();
      if (!(document.execCommand && document.execCommand('insertText', false, s))) {
        ta.setRangeText(s, ta.selectionStart, ta.selectionEnd, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { leave = true; return; }
      if (e.key === 'Tab' && !leave && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        const v = ta.value;
        const s = ta.selectionStart;
        const lineStart = v.lastIndexOf('\n', s - 1) + 1;
        if (e.shiftKey) {
          const m = /^ {1,4}|^\t/.exec(v.slice(lineStart));
          if (m) {
            ta.setSelectionRange(lineStart, lineStart + m[0].length);
            insert('');
            ta.setSelectionRange(Math.max(lineStart, s - m[0].length), Math.max(lineStart, s - m[0].length));
          }
        } else insert('    '.slice((s - lineStart) % 4));
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
        const v = ta.value;
        const s = ta.selectionStart;
        const lineStart = v.lastIndexOf('\n', s - 1) + 1;
        const ind = /^[ \t]*/.exec(v.slice(lineStart, s))[0];
        if (ind) { e.preventDefault(); insert('\n' + ind); }
      }
      leave = false;
    });
    ta.addEventListener('blur', () => { leave = false; });
    ta.addEventListener('input', grow);
    ta.grow = grow;
    return ta;
  }

  /* ---- output helpers ---- */
  function outLine(text, cls) { return h('span', { class: 'cr-line' + (cls ? ' ' + cls : ''), text: text }); }
  function errorBox(r, err, prefix) {
    const p = h('div', { class: 'cr-error' });
    p.append(h('span', { class: 'cr-error-k', text: 'Error' }));
    if (err.line) {
      const go = h('button', { type: 'button', class: 'cr-goto', text: (prefix || '') + 'Line ' + err.line, title: 'Select line ' + err.line + ' in the code' });
      go.addEventListener('click', () => r.selectLine(err.line, err.inSetup));
      p.append(go, ' ');
    }
    p.append(h('span', { class: 'cr-error-m', text: err.message }));
    if (err.hint) p.append(h('span', { class: 'cr-error-hint', text: err.hint }));
    return p;
  }

  /* ---- Python: Pyodide in a Worker, kept between runs, ended by Stop or the time limit ---- */
  const PY_WORKER = [
    "let py = null;",
    "const PRELUDE = " + JSON.stringify([
      'import builtins, sys',
      '_ial_q = list(_ial_inputs)',
      'def _ial_input(prompt=""):',
      '    sys.stdout.write(str(prompt))',
      '    if not _ial_q:',
      '        sys.stdout.write("\\n")',
      '        raise EOFError("input() wanted a value, but the Input box has no more lines. Put one value on each line of the Input box.")',
      '    v = _ial_q.pop(0)',
      '    print(v)',
      '    return v',
      'builtins.input = _ial_input'
    ].join('\n')) + ";",
    "self.onmessage = async (e) => {",
    "  const m = e.data;",
    "  if (!py) {",
    "    try { importScripts('" + PY_BASE + "pyodide.js'); py = await loadPyodide({ indexURL: '" + PY_BASE + "' }); }",
    "    catch (err) { postMessage({ type: 'loadfail', msg: String(err && err.message || err) }); return; }",
    "  }",
    "  postMessage({ type: 'ready' });",
    "  py.setStdout({ batched: (s) => postMessage({ type: 'out', text: s }) });",
    "  py.setStderr({ batched: (s) => postMessage({ type: 'err', text: s }) });",
    "  try {",
    "    py.globals.set('_ial_inputs', py.toPy(m.input));",
    "    py.runPython(PRELUDE);",
    "    const ns = py.globals.get('dict')();",
    "    ns.set('__name__', '__main__');",
    "    await py.runPythonAsync(m.code, { globals: ns });",
    "    py.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()');",
    "    postMessage({ type: 'done' });",
    "  } catch (err) {",
    "    try { py.runPython('import sys; sys.stdout.flush()'); } catch (x) {}",
    "    postMessage({ type: 'error', msg: String(err && err.message || err) });",
    "  }",
    "};"
  ].join('\n');
  const PY = { worker: null, ready: false, everLoaded: false, owner: null };
  const PY_HINTS = {
    NameError: 'A name is used before it has a value. Check its spelling and capitals.',
    SyntaxError: 'Python could not read this line. Check the brackets, quote marks and the colon at the end of if, for, while and def lines.',
    IndentationError: 'The indents do not line up. Each block inside if, for, while or def is indented by the same amount.',
    TabError: 'Tabs and spaces are mixed in the indents. Use spaces only.',
    TypeError: 'A value of the wrong type was used, for example adding a number to a string. Use str() or int() to convert.',
    ValueError: 'A value could not be converted, for example int("Sam").',
    IndexError: 'The index is past the end of the list. Indexes start at 0 and end at len(list) - 1.',
    KeyError: 'The dictionary has no such key.',
    ZeroDivisionError: 'Division by zero.',
    AttributeError: 'That object has no method or attribute with this name. Check the spelling.',
    FileNotFoundError: 'There is no file with that name yet. Write it first with open(name, "w").',
    RecursionError: 'Too many calls inside calls. Does the recursion reach a base case?',
    ModuleNotFoundError: 'Only the Python standard library is available here.'
  };
  function pyError(msg) {
    const lines = String(msg).replace(/\r/g, '').split('\n').filter((l) => l.trim());
    let line = null;
    lines.forEach((l) => { const m = /File "<exec>", line (\d+)/.exec(l); if (m) line = +m[1]; });
    let last = lines.length ? lines[lines.length - 1].trim() : String(msg);
    if (/^PythonError:/.test(last)) last = last.replace(/^PythonError:\s*/, '');
    const kind = (/^(\w+)(?::|$)/.exec(last) || [])[1];
    return { message: last, line: line, hint: PY_HINTS[kind] || '' };
  }

  /* ---- JavaScript: a Worker per run ---- */
  const JS_WORKER = [
    "self.onmessage = (e) => {",
    "  const q = e.data.input.slice();",
    "  const show = (v) => { if (typeof v === 'string') return v; if (v === undefined) return 'undefined'; if (typeof v === 'function') return String(v);",
    "    try { const s = JSON.stringify(v); return s === undefined ? String(v) : s; } catch (x) { return String(v); } };",
    "  const send = (type, a) => postMessage({ type: type, text: Array.prototype.map.call(a, show).join(' ') });",
    "  const c = { log: function () { send('out', arguments); }, info: function () { send('out', arguments); }, warn: function () { send('err', arguments); }, error: function () { send('err', arguments); } };",
    "  c.table = c.log; c.dir = c.log; self.console = c;",
    "  self.prompt = (msg) => { if (!q.length) throw new Error('prompt() wanted a value, but the Input box has no more lines. Put one value on each line.'); const v = q.shift(); send('out', [(msg == null ? '' : msg) + v]); return v; };",
    "  self.alert = (msg) => send('out', [msg]);",
    "  const where = (err) => { const s = String(err && err.stack || ''); const m = /<anonymous>:(\\d+):\\d+/.exec(s) || /> eval:(\\d+):/.exec(s) || /eval.*?:(\\d+):\\d+\\)?\\s*$/m.exec(s); return m ? +m[1] : null; };",
    "  self.addEventListener('unhandledrejection', (ev) => { const r = ev.reason; postMessage({ type: 'error', name: r && r.name || 'Error', msg: String(r && r.message || r), line: where(r) }); });",
    "  self.addEventListener('error', (ev) => { postMessage({ type: 'error', name: 'Error', msg: ev.message, line: ev.lineno || null }); ev.preventDefault(); });",
    "  try { (0, eval)(e.data.code); postMessage({ type: 'done', async: /setTimeout|setInterval|then\\s*\\(|\\bawait\\b|\\basync\\b/.test(e.data.code) }); }",
    "  catch (err) { postMessage({ type: 'error', name: err && err.name || 'Error', msg: String(err && err.message || err), line: where(err) }); }",
    "};"
  ].join('\n');
  const JS_HINTS = {
    ReferenceError: 'A name is used that does not exist. Check its spelling and capitals, and that it is declared with let, const or var.',
    TypeError: 'A value was used in a way it cannot be, for example calling something that is not a function.',
    SyntaxError: 'JavaScript could not read the code. Check the brackets, braces and quote marks.',
    RangeError: 'A number is out of range, or a function called itself too many times.'
  };

  /* ---- SQL: sql.js, loaded once ---- */
  let sqlP = null;
  function loadSql() {
    if (!sqlP) {
      sqlP = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = SQL_BASE + 'sql-wasm.js';
        s.async = true;
        s.onload = () => {
          if (!window.initSqlJs) { reject(new Error('sql.js did not start')); return; }
          window.initSqlJs({ locateFile: (f) => SQL_BASE + f }).then(resolve, reject);
        };
        s.onerror = () => reject(new Error('offline'));
        document.head.appendChild(s);
      }).catch((e) => { sqlP = null; throw e; });
    }
    return sqlP;
  }
  const SQL_HINTS = [
    [/no such table: (\S+)/i, (m) => 'There is no table called ' + m[1] + '. Check the spelling, and the Tables above.'],
    [/no such column: (\S+)/i, (m) => 'No table in the query has a column called ' + m[1] + '. Check the spelling, and the Tables above.'],
    [/syntax error/i, () => 'SQL could not read this statement. Check the keywords, commas and brackets, and that text values are in quote marks.'],
    [/UNIQUE constraint failed/i, () => 'A primary key (or UNIQUE) value is used twice.'],
    [/FOREIGN KEY constraint failed/i, () => 'A foreign key value does not match any primary key in the other table.'],
    [/NOT NULL constraint failed/i, () => 'A column that must have a value was left empty.'],
    [/ambiguous column name: (\S+)/i, (m) => m[1] + ' is in more than one table: write it as Table.' + m[1] + '.']
  ];
  function lineAt(src, offset) {
    let i = offset;
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src.startsWith('--', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (src.startsWith('/*', i)) { const j = src.indexOf('*/', i + 2); i = j < 0 ? src.length : j + 2; continue; }
      break;
    }
    return src.slice(0, i).split('\n').length;
  }
  // Runs each statement in turn. Returns { results: [...] } or throws { message, line }.
  function sqlScript(db, src, results) {
    const it = db.iterateStatements(src);
    for (;;) {
      const offset = src.length - it.getRemainingSQL().length;
      let r;
      let st = null;
      try {
        r = it.next();
        if (r.done) break;
        st = r.value;
        const cols = st.getColumnNames();
        if (cols.length) {
          const rows = [];
          while (st.step()) {
            rows.push(st.get());
            if (rows.length > 2000) break;
          }
          results.push({ cols: cols, rows: rows, more: rows.length > 2000 });
        } else {
          st.step();
          results.push({ sql: st.getSQL(), changes: db.getRowsModified() });
        }
      } catch (e) {
        const err = new Error(String(e && e.message || e));
        err.line = lineAt(src, offset);
        throw err;
      } finally {
        if (st) st.free();
      }
    }
    return results;
  }
  function sqlTable(cols, rows, more) {
    const wrap = h('div', { class: 'table-wrap cr-table-wrap' });
    const tb = h('table', { class: 'cr-table' });
    tb.append(h('thead', null, [h('tr', null, cols.map((c) => h('th', { scope: 'col', text: c })))]));
    const body = h('tbody');
    rows.forEach((row) => body.append(h('tr', null, row.map((v) => (v === null ? h('td', { class: 'cr-null', text: 'NULL' }) : h('td', { text: v instanceof Uint8Array ? '(binary data)' : String(v) }))))));
    tb.append(body);
    wrap.append(tb);
    const n = rows.length;
    const cap = h('p', { class: 'cr-rows', text: n === 0 ? 'No rows match.' : n + (more ? '+' : '') + ' row' + (n === 1 ? '' : 's') });
    return [cap, wrap];
  }
  function sqlReport(sql, n) {
    const s = sql.trim().replace(/^(--[^\n]*\n|\/\*[\s\S]*?\*\/|\s)+/, '');
    const w = (/^\w+/.exec(s) || [''])[0].toUpperCase();
    const rows = n + ' row' + (n === 1 ? '' : 's');
    if (w === 'INSERT') return rows + ' added.';
    if (w === 'UPDATE') return rows + ' changed.';
    if (w === 'DELETE') return rows + ' deleted.';
    let m = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`[]?(\w+)/i.exec(s);
    if (m) return 'Table ' + m[1] + ' created.';
    m = /^DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?["`[]?(\w+)/i.exec(s);
    if (m) return 'Table ' + m[1] + ' deleted.';
    m = /^ALTER\s+TABLE\s+["`[]?(\w+)/i.exec(s);
    if (m) return 'Table ' + m[1] + ' changed.';
    if (w === 'CREATE') return 'Created.';
    return 'Done.';
  }

  /* ---- web pages: a console and alert() shown under the preview ---- */
  const WEB_SHIM = '<script>(function(){var send=function(k,a){try{parent.postMessage({ialWeb:1,k:k,t:Array.prototype.map.call(a,function(x){if(typeof x==="string")return x;try{return JSON.stringify(x)}catch(e){return String(x)}}).join(" ")},"*")}catch(e){}};' +
    '["log","info","warn","error"].forEach(function(m){var o=console[m];console[m]=function(){send(m==="log"||m==="info"?"out":"err",arguments);if(o)o.apply(console,arguments)}});' +
    'window.alert=function(m){send("alert",[m])};window.confirm=function(m){send("alert",[m]);return true};window.prompt=function(m,d){send("alert",[m]);return d==null?"":String(d)};' +
    'window.addEventListener("error",function(e){send("err",[(e.message||"Error")+(e.lineno?" (line "+e.lineno+")":"")])});' +
    // The frame may not send forms (no allow-forms), and then a browser does not even fire "submit".
    // So a click on a submit button checks the form's own rules and fires "submit" here instead.
    'window.addEventListener("click",function(e){var b=e.target&&e.target.closest&&e.target.closest("button,input[type=submit],input[type=image]");' +
    'if(!b||!b.form||e.defaultPrevented)return;var t=(b.getAttribute("type")||"submit").toLowerCase();if(t!=="submit"&&t!=="image")return;e.preventDefault();var f=b.form;' +
    'if(!f.noValidate&&!b.formNoValidate&&f.reportValidity&&!f.reportValidity())return;var ev;try{ev=new SubmitEvent("submit",{bubbles:true,cancelable:true,submitter:b})}catch(x){ev=new Event("submit",{bubbles:true,cancelable:true})}' +
    'if(f.dispatchEvent(ev))send("alert",["The form passed its checks and would now be sent to the server (forms are not sent from this preview)."])});})();</' + 'script>';
  function webDoc(code) {
    let m = /<head\b[^>]*>/i.exec(code);
    if (!m) m = /<html\b[^>]*>/i.exec(code);
    if (!m) m = /<!doctype[^>]*>/i.exec(code);
    if (m) return code.slice(0, m.index + m[0].length) + WEB_SHIM + code.slice(m.index + m[0].length);
    return WEB_SHIM + code;
  }
  const webFrames = new Map();
  let webListening = false;
  function listenWeb() {
    if (webListening) return;
    webListening = true;
    window.addEventListener('message', (e) => {
      const d = e.data;
      if (!d || d.ialWeb !== 1) return;
      webFrames.forEach((r, frame) => { if (frame.contentWindow === e.source) r.webMessage(d.k, String(d.t)); });
    });
  }

  /* ---- one runner ---- */
  function mount(el) {
    if (!el || el._ialRunner) return el && el._ialRunner;
    const lang = el.getAttribute('data-lang');
    const L = LANGS[lang];
    if (!L) return null;
    const id = 'cr' + (++uid);
    const title = el.getAttribute('data-title') || L.name;
    const setupPre = el.querySelector(':scope > pre.runner-setup');
    const pres = Array.from(el.querySelectorAll(':scope > pre')).filter((p) => !p.classList.contains('runner-setup'));
    const trimEnd = (s) => s.replace(/\s+$/, '');
    // The code is in a <pre>; a runner with none holds the code as its own text.
    let original = trimEnd(pres.length ? pres[pres.length - 1].textContent : (setupPre ? '' : el.textContent.replace(/^\n/, '')));
    let originalSetup = trimEnd(setupPre ? setupPre.textContent : '');
    el.textContent = '';
    el.classList.add('cr', 'cr-' + lang);

    const hintId = id + '-hint';
    const ta = editor(original, 'Code: ' + title, hintId, lang === 'web' ? 8 : 3);
    const print = h('pre', { class: 'cr-print', 'aria-hidden': 'true' });
    const bar = h('div', { class: 'cr-bar' }, [
      h('span', { class: 'cr-title', text: title }),
      h('span', { class: 'cr-lang', text: L.name })
    ]);
    el.append(bar);

    let setupTa = null;
    let setupPrint = null;
    if (lang === 'sql') {
      setupTa = editor(originalSetup, 'Tables for: ' + title, hintId, 3);
      setupPrint = h('pre', { class: 'cr-print', 'aria-hidden': 'true' });
      const det = h('details', { class: 'cr-setup' }, [
        h('summary', null, [h('span', { text: 'Tables' }), h('span', { class: 'cr-muted', text: ' (run first, every time; you can edit them)' })]),
        setupTa
      ]);
      det.addEventListener('toggle', () => setupTa.grow());
      el.append(det, setupPrint);
    }

    const main = h('div', { class: 'cr-main' });
    const edit = h('div', { class: 'cr-edit' }, [ta, print]);
    main.append(edit);
    let frame = null;
    if (lang === 'web') {
      frame = h('iframe', { class: 'cr-frame', sandbox: 'allow-scripts', title: 'Preview of the page: ' + title, loading: 'lazy' });
      main.append(h('div', { class: 'cr-preview' }, [h('p', { class: 'cr-preview-k', text: 'Preview' }), frame]));
    }
    el.append(main);

    // Buttons.
    const runB = btn(lang === 'web' ? 'Run' : 'Run', 'ctl-btn-solid cr-run');
    runB.setAttribute('aria-label', 'Run: ' + title);
    const stepB = lang === 'asm' ? btn('Step', 'cr-step', { 'aria-label': 'Step one instruction: ' + title }) : null;
    const stopB = (lang === 'python' || lang === 'js') ? btn('Stop', 'cr-stop', { disabled: true, 'aria-label': 'Stop: ' + title }) : null;
    const resetB = btn('Reset', 'cr-reset', { 'aria-label': 'Reset the code: ' + title });
    const hint = h('p', { class: 'cr-hint', id: hintId, text: 'Tab indents. To leave the box with the keyboard, press Esc and then Tab.' });
    el.append(h('div', { class: 'cr-actions' }, [runB, stepB, stopB, resetB, hint]));

    // Input box.
    let inBox = null;
    let inWrap = null;
    if (L.reads) {
      const inId = id + '-in';
      inBox = h('textarea', { class: 'cr-in ctl-field', id: inId, rows: '3', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-describedby': inId + '-h' });
      inWrap = h('div', { class: 'cr-input', hidden: true }, [
        h('label', { for: inId, class: 'cr-input-k', text: 'Input' }),
        h('span', { class: 'cr-hint', id: inId + '-h', text: L.inputHint }),
        inBox
      ]);
      el.append(inWrap);
    }
    const inputLines = () => (inBox ? inBox.value.replace(/\r/g, '').split('\n') : []).filter((x, i, a) => !(i === a.length - 1 && x === ''));

    // Assembly: registers, memory and the program with the current line.
    let asmBox = null;
    if (lang === 'asm') {
      asmBox = h('div', { class: 'cr-asm', hidden: true });
      el.append(asmBox);
    }

    const out = h('div', { class: 'cr-out', 'aria-live': 'polite' });
    if (lang === 'web') out.hidden = true;
    else out.append(h('p', { class: 'cr-muted cr-placeholder', text: lang === 'asm' ? 'Press Run to run the program, or Step to run one instruction at a time.' : 'Press Run to see what the code does.' }));
    el.append(out);

    const r = {
      el: el, lang: lang,
      getCode: () => ta.value,
      getSetup: () => (setupTa ? setupTa.value : ''),
      setCode(code, setup, asOriginal) {
        ta.value = code;
        if (setupTa && setup != null) setupTa.value = setup;
        if (asOriginal) { original = code; if (setup != null) originalSetup = setup; }
        changed();
        ta.grow();
        if (setupTa) setupTa.grow();
        clearOut();
      },
      setInput(v) { if (inBox) inBox.value = v; },
      getInput: () => (inBox ? inBox.value : ''),
      onChange(fn) { listeners.push(fn); },
      run: () => run(),
      reset: () => reset(),
      selectLine(n, inSetup) {
        const t = inSetup ? setupTa : ta;
        if (!t) return;
        if (inSetup) t.closest('details').open = true;
        const lines = t.value.split('\n');
        let s = 0;
        for (let i = 0; i < n - 1 && i < lines.length; i++) s += lines[i].length + 1;
        t.focus();
        t.setSelectionRange(s, s + (lines[n - 1] || '').length);
      },
      webMessage(k, t) {
        out.hidden = false;
        if (!out.querySelector('.cr-console-k')) { out.textContent = ''; out.append(h('p', { class: 'cr-console-k', text: 'Messages from the page' }), h('pre', { class: 'cr-text' })); }
        out.querySelector('.cr-text').append(outLine((k === 'alert' ? 'alert: ' : '') + t, k === 'err' ? 'cr-err' : (k === 'alert' ? 'cr-alert' : '')), '\n');
      }
    };
    el._ialRunner = r;
    const listeners = [];

    function changed() {
      print.textContent = ta.value;
      if (setupPrint) setupPrint.textContent = setupTa.value;
      if (inWrap) inWrap.hidden = !L.reads.test(ta.value);
      if (asmM) { asmM = null; }
      listeners.forEach((fn) => { try { fn(r); } catch (e) { /* a listener's own problem */ } });
    }
    let webT = 0;
    ta.addEventListener('input', () => {
      changed();
      if (lang === 'web') { clearTimeout(webT); webT = setTimeout(showWeb, 700); }
    });
    if (setupTa) setupTa.addEventListener('input', changed);

    function clearOut() {
      out.textContent = '';
      if (lang === 'web') out.hidden = true;
      if (asmBox) { asmBox.hidden = true; asmBox.textContent = ''; }
    }
    function status(text) {
      let s = out.querySelector('.cr-status');
      if (!s) { s = h('p', { class: 'cr-status' }); out.prepend(s); }
      s.textContent = text;
      s.hidden = !text;
    }
    function textPre() {
      let pre = out.querySelector('.cr-text');
      if (!pre) { pre = h('pre', { class: 'cr-text' }); out.append(pre); }
      return pre;
    }
    function busy(on) {
      runB.disabled = on;
      if (stepB) stepB.disabled = on;
      if (stopB) stopB.disabled = !on;
      el.classList.toggle('is-running', on);
    }

    /* pseudocode */
    function runPseudo() {
      clearOut();
      const res = runPseudocode(ta.value, { input: inputLines() });
      const pre = textPre();
      res.transcript.forEach((x) => pre.append(outLine(x.t, x.k === 'in' ? 'cr-echo' : ''), '\n'));
      if (!res.transcript.length && !res.error) pre.append(outLine('(The program finished without any OUTPUT.)', 'cr-muted'));
      if (res.error) out.append(errorBox(r, res.error));
      const names = Object.keys(res.files);
      if (names.length) {
        const det = h('details', { class: 'cr-files' }, [h('summary', { text: names.length === 1 ? 'The file ' + names[0] + ' after the run' : 'The ' + names.length + ' files after the run' })]);
        names.forEach((n) => {
          det.append(h('p', { class: 'cr-file-k', text: n + ' (' + res.files[n].length + ' line' + (res.files[n].length === 1 ? '' : 's') + ')' }), h('pre', { class: 'cr-file', text: res.files[n].join('\n') }));
        });
        out.append(det);
      }
    }

    /* assembly */
    let asmM = null;
    function asmStart() {
      try {
        asmM = AsmMachine(ta.value, inputLines().join(''));
      } catch (e) {
        if (!(e instanceof PErr)) throw e;
        asmM = null;
        clearOut();
        out.append(errorBox(r, { message: e.message, line: e.line }));
        return false;
      }
      return true;
    }
    function bin8(v) { return ((v & 0xff) >>> 0).toString(2).padStart(8, '0'); }
    function asmRender(lastLine) {
      const m = asmM;
      asmBox.hidden = false;
      asmBox.textContent = '';
      const nextLine = m.halted || m.error ? null : m.lineOf(m.pc);
      const reg = h('table', { class: 'cr-reg' }, [
        h('caption', { class: 'cr-k', text: 'Registers' }),
        h('tbody', null, [
          h('tr', null, [h('th', { scope: 'row', text: 'PC' }), h('td', { text: String(m.pc) })]),
          h('tr', null, [h('th', { scope: 'row', text: 'ACC' }), h('td', null, [String(m.acc), h('span', { class: 'cr-bin', text: bin8(m.acc) })])]),
          h('tr', null, [h('th', { scope: 'row', text: 'IX' }), h('td', { text: String(m.ix) })]),
          h('tr', null, [h('th', { scope: 'row', text: 'Compare' }), h('td', { text: m.flag === null ? 'not set' : (m.flag ? 'True (equal)' : 'False (not equal)') })])
        ])
      ]);
      const rows = m.data();
      const memT = h('table', { class: 'cr-mem' }, [
        h('caption', { class: 'cr-k', text: 'Memory (data)' }),
        h('thead', null, [h('tr', null, [h('th', { scope: 'col', text: 'Label' }), h('th', { scope: 'col', text: 'Address' }), h('th', { scope: 'col', text: 'Value' })])]),
        h('tbody', null, rows.length ? rows.map((d) => h('tr', { class: d.addr === m.lastAddr ? 'is-hit' : '' }, [
          h('td', { text: d.label || '' }), h('td', { text: String(d.addr) }), h('td', null, [String(d.v), h('span', { class: 'cr-bin', text: bin8(d.v) })])
        ])) : [h('tr', null, [h('td', { colspan: '3', class: 'cr-muted', text: 'No data lines.' })])])
      ]);
      const list = h('ol', { class: 'cr-listing', 'aria-label': 'The program, with the next instruction marked' });
      ta.value.split('\n').forEach((t, i) => {
        const n = i + 1;
        const li = h('li', { class: 'cr-ln' + (n === nextLine ? ' is-next' : '') + (n === lastLine ? ' is-last' : '') }, [h('span', { class: 'cr-ln-n', text: String(n) }), h('span', { class: 'cr-ln-t', text: t || ' ' })]);
        if (n === nextLine) li.setAttribute('aria-current', 'step');
        list.append(li);
      });
      asmBox.append(h('div', { class: 'cr-asm-state' }, [reg, memT]), h('div', { class: 'cr-asm-prog' }, [h('p', { class: 'cr-k', text: m.halted ? 'Program (ended)' : 'Program (next instruction marked)' }), list]));
      const cur = list.querySelector('.is-next');
      if (cur && list.scrollHeight > list.clientHeight) list.scrollTop = Math.max(0, cur.offsetTop - list.clientHeight / 2);
      // Output.
      out.textContent = '';
      const pre = textPre();
      if (m.out.length) {
        m.out.forEach((o) => pre.append(h('span', { class: 'cr-ch', text: o.ch === '\n' ? '↵' : o.ch }), h('span', { class: 'cr-code-n', text: String(o.code) })));
      } else pre.append(outLine(m.halted ? '(Nothing was output.)' : '(No OUT yet.)', 'cr-muted'));
      if (m.error) out.append(errorBox(r, m.error));
      else if (m.halted) status('Ended after ' + m.steps + ' instruction' + (m.steps === 1 ? '' : 's') + '.');
      else status('Ran ' + m.steps + ' instruction' + (m.steps === 1 ? '' : 's') + '. Press Step for the next one.');
    }
    function runAsmUI() {
      if (!asmStart()) return;
      asmM.run();
      asmRender(null);
    }
    function stepAsm() {
      if (!asmM || asmM.halted || asmM.error) { if (!asmStart()) return; }
      const line = asmM.lineOf(asmM.pc);
      asmM.step();
      asmRender(line);
    }

    /* python */
    let pyTimer = 0;
    let pyRun = null;
    function pyStop(msg) {
      clearTimeout(pyTimer);
      if (PY.worker) { PY.worker.terminate(); PY.worker = null; PY.ready = false; }
      if (PY.owner && PY.owner.finish) PY.owner.finish(msg);
      PY.owner = null;
    }
    function runPython() {
      if (PY.owner) pyStop(PY.owner === pyRun ? 'Stopped.' : 'Stopped, because another code box started running.');
      clearOut();
      busy(true);
      const pre = textPre();
      const me = {};
      pyRun = me;
      PY.owner = me;
      me.finish = (msg) => {
        if (pyRun !== me) return;
        pyRun = null;
        busy(false);
        status('');
        if (msg) out.append(h('p', { class: 'cr-stopped', text: msg }));
      };
      if (!PY.worker) {
        PY.worker = new Worker(URL.createObjectURL(new Blob([PY_WORKER], { type: 'text/javascript' })));
        PY.ready = false;
      }
      const w = PY.worker;
      status(PY.everLoaded ? 'Starting Python…' : 'Loading Python (about 10 MB, only the first time)…');
      let any = false;
      w.onmessage = (e) => {
        if (PY.owner !== me) return;
        const d = e.data;
        if (d.type === 'ready') {
          PY.ready = true; PY.everLoaded = true;
          status('Running…');
          clearTimeout(pyTimer);
          pyTimer = setTimeout(() => pyStop('Stopped after ' + PY_LIMIT / 1000 + ' seconds. Is there a loop that never ends?'), PY_LIMIT);
        } else if (d.type === 'out' || d.type === 'err') {
          any = true;
          pre.append(outLine(d.text, d.type === 'err' ? 'cr-err' : ''), '\n');
        } else if (d.type === 'done') {
          clearTimeout(pyTimer);
          if (!any) pre.append(outLine('(The program finished without printing anything.)', 'cr-muted'));
          PY.owner = null;
          me.finish('');
        } else if (d.type === 'error') {
          clearTimeout(pyTimer);
          out.append(errorBox(r, pyError(d.msg)));
          PY.owner = null;
          me.finish('');
        } else if (d.type === 'loadfail') {
          clearTimeout(pyTimer);
          out.append(errorBox(r, { message: 'Python' + OFFLINE }));
          w.terminate(); PY.worker = null; PY.owner = null;
          me.finish('');
        }
      };
      w.onerror = (e) => {
        if (PY.owner !== me) return;
        e.preventDefault();
        out.append(errorBox(r, { message: 'Python' + OFFLINE }));
        w.terminate(); PY.worker = null; PY.owner = null;
        me.finish('');
      };
      w.postMessage({ code: ta.value, input: inputLines() });
    }

    /* javascript */
    let jsW = null;
    let jsTimer = 0;
    function jsStop(msg) {
      clearTimeout(jsTimer);
      if (jsW) { jsW.terminate(); jsW = null; }
      busy(false);
      status('');
      if (msg) out.append(h('p', { class: 'cr-stopped', text: msg }));
    }
    function runJs() {
      if (jsW) jsStop('');
      clearOut();
      busy(true);
      const pre = textPre();
      let any = false;
      const w = new Worker(URL.createObjectURL(new Blob([JS_WORKER], { type: 'text/javascript' })));
      jsW = w;
      status('Running…');
      jsTimer = setTimeout(() => jsStop('Stopped after ' + JS_LIMIT / 1000 + ' seconds. Is there a loop that never ends?'), JS_LIMIT);
      w.onmessage = (e) => {
        if (jsW !== w) return;
        const d = e.data;
        if (d.type === 'out' || d.type === 'err') { any = true; pre.append(outLine(d.text, d.type === 'err' ? 'cr-err' : ''), '\n'); return; }
        if (d.type === 'error') {
          let hint = JS_HINTS[d.name] || '';
          if (/\b(document|window\.document)\b/.test(d.msg)) hint = 'This box runs JavaScript on its own, with no web page. Use a Web page box for document and the DOM.';
          out.append(errorBox(r, { message: d.name + ': ' + d.msg, line: d.line, hint: hint }));
          jsStop('');
          return;
        }
        if (d.type === 'done') {
          if (!any && !d.async) pre.append(outLine('(The program finished without any console.log output.)', 'cr-muted'));
          if (d.async) { status('Waiting for timers (up to ' + JS_LIMIT / 1000 + ' seconds)…'); return; }
          jsStop('');
        }
      };
      w.onerror = (e) => { e.preventDefault(); if (jsW !== w) return; out.append(errorBox(r, { message: e.message || 'The code could not run.', line: e.lineno || null })); jsStop(''); };
      w.postMessage({ code: ta.value, input: inputLines() });
    }

    /* sql */
    let sqlBusy = false;
    function runSql() {
      if (sqlBusy) return;
      sqlBusy = true;
      clearOut();
      busy(true);
      status('Loading SQL (about 1 MB, only the first time)…');
      loadSql().then((SQL) => {
        status('');
        const db = new SQL.Database();
        try {
          const setupRes = [];
          try { sqlScript(db, setupTa.value, setupRes); } catch (e) {
            e.inSetup = true;
            throw e;
          }
          const res = sqlScript(db, ta.value, []);
          let selects = 0;
          res.forEach((x) => {
            if (x.cols) { selects++; sqlTable(x.cols, x.rows, x.more).forEach((n) => out.append(n)); } else out.append(h('p', { class: 'cr-done', text: sqlReport(x.sql, x.changes) }));
          });
          if (!res.length) out.append(h('p', { class: 'cr-muted', text: '(There is no SQL statement to run.)' }));
          if (!selects && res.length) {
            const tables = db.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
            const names = tables.length ? tables[0].values.map((v) => v[0]) : [];
            if (names.length) {
              const show = btn('Show the tables now', 'cr-show-tables');
              const db2 = db;
              show.addEventListener('click', () => {
                show.remove();
                names.forEach((n) => {
                  const q = db2.exec('SELECT * FROM "' + n.replace(/"/g, '""') + '"');
                  out.append(h('p', { class: 'cr-k', text: n }));
                  const cols = q.length ? q[0].columns : db2.exec('PRAGMA table_info("' + n.replace(/"/g, '""') + '")')[0].values.map((v) => v[1]);
                  sqlTable(cols, q.length ? q[0].values : [], false).forEach((x) => out.append(x));
                });
                db2.close();
              });
              out.append(show);
              sqlBusy = false;
              busy(false);
              return;
            }
          }
          db.close();
        } catch (e) {
          const msg = String(e.message || e);
          const hit = SQL_HINTS.find((x) => x[0].test(msg));
          out.append(errorBox(r, { message: msg, line: e.line, inSetup: e.inSetup, hint: hit ? hit[1](hit[0].exec(msg)) : '' }, e.inSetup ? 'Tables, ' : ''));
          try { db.close(); } catch (x) { /* already closed */ }
        }
        sqlBusy = false;
        busy(false);
      }, () => {
        status('');
        out.append(errorBox(r, { message: 'The SQL engine' + OFFLINE }));
        sqlBusy = false;
        busy(false);
      });
    }

    /* web */
    function showWeb() {
      if (!frame) return;
      out.textContent = '';
      out.hidden = true;
      listenWeb();
      webFrames.set(frame, r);
      frame.srcdoc = webDoc(ta.value);
    }

    function run() {
      if (lang === 'pseudocode') runPseudo();
      else if (lang === 'asm') runAsmUI();
      else if (lang === 'python') runPython();
      else if (lang === 'js') runJs();
      else if (lang === 'sql') runSql();
      else if (lang === 'web') showWeb();
    }
    function reset() {
      if (lang === 'python' && pyRun) pyStop('');
      if (lang === 'js' && jsW) jsStop('');
      ta.value = original;
      if (setupTa) setupTa.value = originalSetup;
      asmM = null;
      changed();
      ta.grow();
      if (setupTa) setupTa.grow();
      clearOut();
      if (lang !== 'web') out.append(h('p', { class: 'cr-muted cr-placeholder', text: 'The code is back as it was.' }));
      else showWeb();
    }
    runB.addEventListener('click', run);
    resetB.addEventListener('click', reset);
    if (stepB) stepB.addEventListener('click', stepAsm);
    if (stopB) stopB.addEventListener('click', () => { if (lang === 'python') pyStop('Stopped.'); else jsStop('Stopped.'); });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
    });

    changed();
    // The height can only be measured once the box is on screen.
    requestAnimationFrame(() => { ta.grow(); if (setupTa) setupTa.grow(); });
    if (typeof ResizeObserver !== 'undefined') {
      let lastW = 0;
      new ResizeObserver((ents) => { const w = ents[0].contentRect.width; if (w && w !== lastW) { lastW = w; ta.grow(); } }).observe(edit);
    }
    if (lang === 'web') {
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((ents) => { if (ents.some((x) => x.isIntersecting)) { io.disconnect(); showWeb(); } }, { rootMargin: '200px' });
        io.observe(el);
      } else showWeb();
    }
    return r;
  }

  function mountAll(rootEl) {
    (rootEl || document).querySelectorAll('div.runner[data-lang]').forEach((el) => mount(el));
  }
  const names = {};
  Object.keys(LANGS).forEach((k) => { names[k] = LANGS[k].name; });
  root.IALCode = { mount: mount, mountAll: mountAll, langs: names, files: Object.keys(LANGS).reduce((o, k) => { o[k] = LANGS[k].file; return o; }, {}), runPseudocode: runPseudocode, runAsm: runAsm };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mountAll()); else mountAll();
})(typeof self !== 'undefined' ? self : this);
