"""Run every python and sql runner in the CS and IT notes sources and list the ones that fail.

    python tools/notes/check-runners.py            # all of tools/notes/src
    python tools/notes/check-runners.py it/17      # only the files under src/it/17

Python runners run with this Python (a fresh process each, 10 second limit) in an empty temporary
folder; a runner that reads input gets the lines "5", "3", "Sam", "10", over and over. SQL runners
run in a fresh in-memory SQLite database (Python's sqlite3): the setup block first, then the
query. Pseudocode, asm and js runners are checked by check-runners.mjs. Exit code 1 if any fail.

An SQL runner whose last statement is stopped by a constraint (CHECK, FOREIGN KEY, UNIQUE, NOT NULL)
is listed as REJECTED, not as a failure: the notes use that to show a rule refusing bad data. Check
that the page says so. With --strict these count as failures too.
"""
import glob
import html
import os
import re
import sqlite3
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(HERE, 'src')
CANNED = ['5', '3', 'Sam', '10']
LIMIT = 10

RUNNER = re.compile(r'<div\b[^>]*class="[^"]*\brunner\b[^"]*"[^>]*>')
PRE = re.compile(r'\s*<pre\b([^>]*)>(.*?)</pre>', re.S)
ATTR = re.compile(r'([\w-]+)\s*=\s*"([^"]*)"')


def extract(text):
    """Every runner in a source file: dicts of lang, title, setup, code, line."""
    out = []
    for m in RUNNER.finditer(text):
        attrs = {k: html.unescape(v) for k, v in ATTR.findall(m.group(0))}
        pos = m.end()
        pres = []
        while True:
            pm = PRE.match(text, pos)
            if not pm:
                break
            cls = dict(ATTR.findall(pm.group(1))).get('class', '')
            body = html.unescape(re.sub(r'<[^>]+>', '', pm.group(2)))
            if body.startswith('\r\n'):
                body = body[2:]
            elif body.startswith('\n'):
                body = body[1:]
            pres.append((cls, body))
            pos = pm.end()
        setup = next((b for c, b in pres if 'runner-setup' in c.split()), '')
        mains = [b for c, b in pres if 'runner-setup' not in c.split()]
        bare = False
        if not mains:
            # No <pre>: the code is the runner's own text (the guide asks for a <pre>).
            end = text.find('</div>', m.end())
            inner = text[m.end():end if end >= 0 else len(text)]
            if not PRE.match(inner):
                mains = [html.unescape(re.sub(r'<[^>]+>', '', inner))]
                bare = bool(mains[0].strip())
        out.append({
            'bare': bare,
            'lang': attrs.get('data-lang', ''),
            'title': attrs.get('data-title', '(no title)'),
            'setup': setup,
            'code': mains[-1] if mains else '',
            'line': text.count('\n', 0, m.start()) + 1,
        })
    return out


def last_line(text):
    lines = [l for l in text.replace('\r', '').split('\n') if l.strip()]
    return lines[-1].strip() if lines else ''


def run_python(code):
    feed = '\n'.join(CANNED[i % len(CANNED)] for i in range(400)) + '\n'
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, 'runner.py')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(code)
        env = dict(os.environ, PYTHONIOENCODING='utf-8', PYTHONDONTWRITEBYTECODE='1')
        try:
            p = subprocess.run([sys.executable, '-I', path], input=feed, capture_output=True, text=True,
                               encoding='utf-8', errors='replace', timeout=LIMIT, cwd=tmp, env=env)
        except subprocess.TimeoutExpired:
            return 'did not finish within %d seconds' % LIMIT
    if p.returncode != 0:
        err = p.stderr
        m = re.findall(r'File ".*?runner\.py", line (\d+)', err)
        return ('Line %s: ' % m[-1] if m else '') + (last_line(err) or 'exit code %d' % p.returncode)
    return None


def split_sql(script):
    """The statements of a script, each with the line it starts on."""
    out = []
    buf = ''
    start = 1
    line = 1
    for ch in script:
        if not buf.strip():
            start = line
        buf += ch
        if ch == '\n':
            line += 1
        if ch == ';' and sqlite3.complete_statement(buf):
            out.append((start, buf))
            buf = ''
    if buf.strip() and re.sub(r'--[^\n]*', '', buf).strip():
        out.append((start, buf))
    return out


CONSTRAINT = re.compile(r'(CHECK|FOREIGN KEY|UNIQUE|NOT NULL) constraint failed')


def run_sql(setup, query):
    """None if it runs; else (message, rejected) where rejected means the last statement of the
    query was refused by a constraint."""
    con = sqlite3.connect(':memory:')
    try:
        for where, script in (('Tables', setup), ('Query', query)):
            stmts = split_sql(script)
            for k, (line, stmt) in enumerate(stmts):
                body = re.sub(r'^(\s|--[^\n]*\n)+', '', stmt)
                first = len(stmt[:len(stmt) - len(body)].split('\n')) - 1
                try:
                    con.execute(stmt).fetchall()
                except sqlite3.Error as e:
                    rejected = where == 'Query' and k == len(stmts) - 1 and bool(CONSTRAINT.search(str(e)))
                    return '%s, line %d: %s' % (where, line + first, e), rejected
        if not split_sql(query):
            return 'the query block is empty', False
    finally:
        con.close()
    return None


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    only = os.path.join(SRC, args[0]) if args else SRC
    files = sorted(glob.glob(os.path.join(only, '**', '*.html'), recursive=True)) if os.path.isdir(only) else [only]
    strict = '--strict' in sys.argv
    total = bad = rejected = 0
    counts = {}
    for f in files:
        with open(f, encoding='utf-8') as fh:
            text = fh.read()
        for r in extract(text):
            if r['lang'] not in ('python', 'sql'):
                continue
            total += 1
            counts[r['lang']] = counts.get(r['lang'], 0) + 1
            rel = os.path.relpath(f, REPO).replace(os.sep, '/')
            where = '%s (source line %d) [%s] "%s"' % (rel, r['line'], r['lang'], r['title'])
            if r['bare']:
                print('WARN ' + where)
                print('     the code is not inside a <pre>, as the notes guide asks (it still runs)')
            is_rejected = False
            if not r['code'].strip():
                err = 'the runner has no code'
            elif r['lang'] == 'python':
                err = run_python(r['code'])
            else:
                res = run_sql(r['setup'], r['code'])
                err, is_rejected = res if res else (None, False)
            if err and is_rejected and not strict:
                rejected += 1
                print('REJECTED ' + where)
                print('     ' + err + ' (the last statement is refused by a constraint: meant to show the rule?)')
            elif err:
                bad += 1
                print('FAIL ' + where)
                print('     ' + err)
    by = ', '.join('%d %s' % (counts[k], k) for k in sorted(counts))
    print('%s%d runners %s%s.' % ('%d of ' % bad if bad else 'All ', total,
                                  'failed' if bad else 'ran without an error', ' (%s)' % by if by else '')
          + (' %d SQL runner%s end on a statement refused by a constraint (see REJECTED).' % (rejected, '' if rejected == 1 else 's') if rejected else ''))
    return 1 if bad else 0


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.exit(main())
