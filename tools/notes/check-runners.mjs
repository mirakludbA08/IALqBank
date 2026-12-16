// Runs every pseudocode, asm and js runner in the CS and IT notes sources with the site's own
// interpreters (js/coderun.js) and lists the ones that fail.
//
//     node tools/notes/check-runners.mjs            # all of tools/notes/src
//     node tools/notes/check-runners.mjs cs/10      # only the files under src/cs/10
//
// A runner that reads input gets the lines "5", "3", "Sam", "10", over and over. JavaScript runs
// in a fresh Node vm context with a 5 second limit. Python and SQL runners are checked by
// check-runners.py. Exit code 1 if any runner fails.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const require = createRequire(import.meta.url);
const { runPseudocode, runAsm } = require(path.join(repo, 'js', 'coderun.js'));

const SRC = path.join(here, 'src');
const CANNED = ['5', '3', 'Sam', '10'];
const LANGS = new Set(['pseudocode', 'asm', 'js']);

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out.sort();
}

function unescape(s) {
  return s
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ').replace(/&larr;/g, '←').replace(/&amp;/g, '&');
}

function attrs(tag) {
  const a = {};
  tag.replace(/([\w-]+)\s*=\s*"([^"]*)"/g, (m, k, v) => { a[k] = unescape(v); return m; });
  return a;
}

// Every runner: { lang, title, setup, code, line }.
export function extractRunners(html) {
  const found = [];
  const re = /<div\b[^>]*class="[^"]*\brunner\b[^"]*"[^>]*>/g;
  let m;
  while ((m = re.exec(html))) {
    const a = attrs(m[0]);
    const rest = html.slice(re.lastIndex);
    const pres = [];
    const pr = /^\s*<pre\b([^>]*)>([\s\S]*?)<\/pre>/;
    let off = 0;
    let pm;
    while ((pm = pr.exec(rest.slice(off)))) {
      pres.push({ cls: (attrs('<x ' + pm[1] + '>').class || ''), text: unescape(pm[2].replace(/<[^>]+>/g, '')).replace(/^\r?\n/, '') });
      off += pm[0].length;
    }
    const setup = pres.find((p) => /\brunner-setup\b/.test(p.cls));
    let main = pres.filter((p) => !/\brunner-setup\b/.test(p.cls)).pop();
    if (!main && !pres.length) {
      // No <pre>: the code is the runner's own text (the notes guide asks for a <pre>).
      const end = rest.indexOf('</div>');
      const text = unescape(rest.slice(0, end < 0 ? rest.length : end).replace(/<[^>]+>/g, ''));
      if (text.trim()) main = { text: text, bare: true };
    }
    found.push({
      lang: a['data-lang'] || '', title: a['data-title'] || '(no title)',
      setup: setup ? setup.text : '', code: main ? main.text : '', bare: !!(main && main.bare),
      line: html.slice(0, m.index).split('\n').length
    });
  }
  return found;
}

function canned(n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(CANNED[i % CANNED.length]);
  return out;
}

function runJs(code) {
  const lines = [];
  const q = canned(200);
  const show = (v) => (typeof v === 'string' ? v : (() => { try { return JSON.stringify(v); } catch (e) { return String(v); } })());
  const con = { log: (...a) => lines.push(a.map(show).join(' ')) };
  con.info = con.log; con.warn = con.log; con.error = con.log; con.table = con.log;
  const ctx = vm.createContext({
    console: con,
    prompt: () => q.shift(),
    alert: (m) => lines.push(String(m)),
    setTimeout: () => 0, setInterval: () => 0, clearTimeout: () => {}, clearInterval: () => {}
  });
  try {
    vm.runInContext(code, ctx, { timeout: 5000, filename: 'runner.js' });
    return { error: null, output: lines.join('\n') };
  } catch (e) {
    const ln = /runner\.js:(\d+)/.exec(String(e && e.stack));
    return { error: { message: (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e)), line: ln ? +ln[1] : null }, output: lines.join('\n') };
  }
}

function main() {
  const only = process.argv[2] ? path.join(SRC, process.argv[2]) : SRC;
  const files = fs.statSync(only).isDirectory() ? walk(only) : [only];
  let total = 0;
  let bad = 0;
  const counts = {};
  for (const f of files) {
    const html = fs.readFileSync(f, 'utf8');
    for (const r of extractRunners(html)) {
      if (!LANGS.has(r.lang)) continue;
      total++;
      counts[r.lang] = (counts[r.lang] || 0) + 1;
      const rel = path.relative(repo, f).split(path.sep).join('/');
      if (r.bare) {
        console.log('WARN ' + rel + ' (source line ' + r.line + ') [' + r.lang + '] "' + r.title + '"');
        console.log('     the code is not inside a <pre>, as the notes guide asks (it still runs)');
      }
      let res;
      if (r.lang === 'pseudocode') res = runPseudocode(r.code, { input: canned(500) });
      else if (r.lang === 'asm') res = runAsm(r.code, { input: canned(500).join('') });
      else res = runJs(r.code);
      if (!r.code.trim()) res = { error: { message: 'The runner has no code.', line: null } };
      if (res.error) {
        bad++;
        console.log('FAIL ' + rel + ' (source line ' + r.line + ') [' + r.lang + '] "' + r.title + '"');
        console.log('     ' + (res.error.line ? 'Line ' + res.error.line + ': ' : '') + res.error.message);
      }
    }
  }
  const by = Object.keys(counts).sort().map((k) => counts[k] + ' ' + k).join(', ');
  console.log((bad ? bad + ' of ' : 'All ') + total + ' runners ' + (bad ? 'failed' : 'ran without an error') + (by ? ' (' + by + ').' : '.'));
  process.exitCode = bad ? 1 : 0;
}

main();
