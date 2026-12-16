"""Builds the maths notes pages, notes/maths/<unit>-<topic>-<slug>.html, from the spec-point notes
in D:/IALqBank_D/md/notes/maths-*/ (meta.json + topic*.md, format in MATHS_NOTES_FORMAT.md), and
writes the page list into the maths `notes` of js/sitemap.js (and data/maths-notes-pages.json).
Then build the PDFs with `SUBJECT=maths node build-pdfs.mjs` and `--units` in tools/notes.

    python tools/build-maths-notes.py [path to md/notes]

Markup is the same as the other subjects' notes (md/notes/SITE_PLAYBOOK.md): one
h2.section-title with a span.spec-badge per spec point, callouts spec / example / ms / warn / tip
/ key. Maths numbers repeat across units (every unit has a 1.1), so each heading also carries its
question-bank code, data-code="P1.1.1", which tools/build-unit-pages.py and js/script.js read.
LaTeX is left for MathJax: $..$ becomes \\(..\\) and $$..$$ becomes \\[..\\].
Run tools/build-spec-names.py, tools/build-unit-pages.py and tools/build-notes-links.py after it.
"""
import html
import io
import json
import os
import re
import sys

import markdown
from bs4 import BeautifulSoup, NavigableString

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from adsense_head import TAG as AD_TAG  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else 'D:/IALqBank_D/md/notes'
OUT = os.path.join(ROOT, 'notes', 'maths')
UNITS = ['p1', 'p2', 'p3', 'p4', 'fp1', 'fp2', 'fp3', 'm1', 'm2', 'm3', 's1', 's2', 's3', 'd1']
# IAL Maths: P1, P2, FP1, M1, S1 and D1 can count towards the AS; the rest are A2 units.
LEVEL = {'p1': 'AS', 'p2': 'AS', 'fp1': 'AS', 'm1': 'AS', 's1': 'AS', 'd1': 'AS'}
V = '20261116-r1'
SMALL = {'a', 'an', 'and', 'the', 'of', 'in', 'on', 'or', 'to', 'for', 'with', 'by', 'at'}
BOX = {'spec': 'spec', 'example': 'example', 'ms': 'ms', 'mistake': 'warn', 'tip': 'tip', 'key': 'key'}

MD = markdown.Markdown(
    extensions=['admonition', 'tables', 'attr_list', 'md_in_html', 'sane_lists', 'def_list', 'nl2br',
                'pymdownx.arithmatex'],
    extension_configs={'pymdownx.arithmatex': {'generic': True}})


def render(text):
    MD.reset()
    return MD.convert(text)


def inline_math(s):
    """$..$ in a box title (admonition titles skip arithmatex) as escaped HTML with \\(..\\)."""
    parts = re.split(r'(\$[^$\s][^$]*?\$)', s)
    return ''.join('\\(' + html.escape(p[1:-1], quote=False) + '\\)' if p.startswith('$') and len(p) > 2
                   else html.escape(p, quote=False) for p in parts)


def slugify(title, words=4):
    w = [x for x in re.findall(r'[a-z0-9]+', title.lower()) if x not in SMALL]
    return '-'.join(w[:words])


def split_breaks(soup, p):
    """A box paragraph of several lines (nl2br) becomes one <p> per line."""
    if not p.find('br'):
        return
    groups, cur = [], []
    for c in list(p.contents):
        if getattr(c, 'name', None) == 'br':
            groups.append(cur)
            cur = []
        else:
            cur.append(c.extract())
    groups.append(cur)
    new = []
    for g in groups:
        while g and isinstance(g[0], NavigableString) and not g[0].strip():
            g.pop(0)
        if not g:
            continue
        if isinstance(g[0], NavigableString):
            g[0] = NavigableString(str(g[0]).lstrip())
        q = soup.new_tag('p')
        for c in g:
            q.append(c)
        new.append(q)
    for q in new:
        p.insert_before(q)
    p.decompose()


def convert(body_html, code_prefix):
    soup = BeautifulSoup(body_html, 'html.parser')
    # Maths: unwrap arithmatex spans/divs (the other pages write \( \) and \[ \] straight in the text).
    for s in soup.select('span.arithmatex'):
        s.unwrap()
    for d in soup.select('div.arithmatex'):
        p = soup.new_tag('p', attrs={'class': 'eq-display'})
        p.string = d.get_text()
        d.replace_with(p)
    for h in soup.find_all('h1'):
        h.decompose()
    for h in soup.find_all('h2'):
        m = re.match(r'(\d+(?:\.\d+)?[a-z]?)\s+(.*)$', h.get_text().strip(), re.S)
        num, title = m.group(1), m.group(2)
        inner = h.decode_contents()
        inner = re.sub(r'^\s*' + re.escape(num) + r'\s+', '', inner)
        new = BeautifulSoup('<h2 class="section-title" data-code="%s%s" id="sp-%s"><span class="spec-badge">'
                            '<small>Spec</small>%s</span>%s</h2>' % (code_prefix, num, num.replace('.', '-'), num, inner),
                            'html.parser').h2
        h.replace_with(new)
    for h in soup.find_all('h3'):
        h['class'] = 'sub-title'
    for box in soup.select('div.admonition'):
        kinds = [c for c in box['class'] if c != 'admonition']
        kind = kinds[0] if kinds else 'key'
        title_el = box.find('p', class_='admonition-title', recursive=False)
        title = title_el.get_text() if title_el else ''
        raw_title = None
        if title_el:
            raw_title = title_el
        box.attrs = {'class': ['callout', BOX.get(kind, kind)]}
        for p in box.find_all('p', recursive=False):
            if p is raw_title:
                continue
            split_breaks(soup, p)
        if raw_title:
            raw_title.decompose()
        if kind == 'example':
            t = re.sub(r'^Worked example:\s*', '', title).strip()
            if t and t.lower() != 'example':
                h4 = BeautifulSoup('<h4>%s</h4>' % inline_math(t), 'html.parser').h4
                box.insert(0, h4)
        elif kind == 'ms':
            box['data-badge'] = title if title and title.lower() not in ('ms',) else 'How the marks go'
        elif kind == 'key' and title and title.lower() != 'key':
            box.insert(0, BeautifulSoup('<h4>%s</h4>' % inline_math(title), 'html.parser').h4)
        elif kind == 'tip' and title and title.lower() not in ('tip',):
            box.insert(0, BeautifulSoup('<h4>%s</h4>' % inline_math(title), 'html.parser').h4)
        elif kind == 'mistake' and title and title.lower() not in ('mistake',):
            box.insert(0, BeautifulSoup('<h4>%s</h4>' % inline_math(title), 'html.parser').h4)
    # Top-level blocks outside boxes.
    for el in soup.find_all(recursive=False):
        if el.name == 'p' and not el.get('class'):
            el['class'] = 'explanation'
        elif el.name in ('ul', 'ol'):
            el['class'] = 'key-concepts'
        elif el.name == 'table':
            wrap = soup.new_tag('div', attrs={'class': 'table-wrap'})
            el.wrap(wrap)
    for t in soup.find_all('table'):
        if t.parent.name != 'div' or 'table-wrap' not in (t.parent.get('class') or []):
            t.wrap(soup.new_tag('div', attrs={'class': 'table-wrap'}))
    for t in soup.find_all(['strong', 'em']):
        t.name = 'b' if t.name == 'strong' else 'i'
    out = str(soup)
    # Display maths: \[..\] in its own block (MathJax centres it).
    out = re.sub(r'<p class="eq-display">(.*?)</p>', lambda m: '<p class="eq-display">' + m.group(1) + '</p>', out, flags=re.S)
    out = re.sub(r'\n{3,}', '\n\n', out)
    return out.strip()


def head(title, desc, canonical):
    e = lambda s: html.escape(s, quote=True)
    return '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{t} · IAL Prep</title>
<link rel="canonical" href="https://ialprep.com/{c}">
<meta name="description" content="{d}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="IAL Prep">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:url" content="https://ialprep.com/{c}">
<meta property="og:image" content="https://ialprep.com/assets/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="IAL Prep: Edexcel International AS and A Level revision">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../../assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../../css/control.css?v=20261216-ui1">
<link rel="stylesheet" href="../../css/styles.css?v=20261205-w1">
<link rel="stylesheet" href="../../css/nav.css?v=20261216-ui1">
<script src="../../js/sitemap.js?v=20261216-ite1"></script>
<script src="../../js/notes-maths.js?v={v}"></script>
<script src="../../js/script.js?v=20261216-ui1" defer></script>
<script id="MathJax-script" async src="https://cdn.jsdelivr.net/npm/mathjax@4/tex-mml-chtml.js"></script>
    <script src="../../js/theme.js?v=20261216-ui1"></script>
    <script src="../../js/motion.js?v=20261114-d5"></script>
    <script src="../../js/nav.js?v=20261216-ui1" defer></script>
<script src="../../js/control.js?v=20261216-ite1" defer></script>
{ad}
</head>
<body>
<nav class="sidebar"></nav>
<main class="content">
<div class="page">
'''.format(t=e(title), d=e(desc), c=canonical, v=V, ad=AD_TAG)


FOOT = '''    </div>
</main>
</body>
</html>
'''


def plain(s):
    """A heading's text without its LaTeX, for blurbs and descriptions."""
    s = re.sub(r'\$([^$]*)\$', lambda m: re.sub(r'\\[a-zA-Z]+|[{}^_\\]', '', m.group(1)), s)
    return re.sub(r'\s+', ' ', s).strip()


SUP = str.maketrans('0123456789kxn', '⁰¹²³⁴⁵⁶⁷⁸⁹ᵏˣⁿ')


def sup_powers(line):
    """'e^kx' in a heading (outside $..$) as 'eᵏˣ': the sidebar and blurbs show headings as text."""
    parts = re.split(r'(\$[^$]*\$)', line)
    return ''.join(p if p.startswith('$') else
                   re.sub(r'\^([0-9kxn]+)', lambda m: m.group(1).translate(SUP), p) for p in parts)


def main():
    os.makedirs(OUT, exist_ok=True)
    groups = []
    written = set()
    for u in UNITS:
        d = os.path.join(SRC, 'maths-' + u)
        meta = json.load(io.open(os.path.join(d, 'meta.json'), encoding='utf-8'))
        unit = meta['unit']
        files = sorted((f for f in os.listdir(d) if re.match(r'topic\d+\.md$', f)), key=lambda f: int(re.findall(r'\d+', f)[0]))
        pages = []
        for i, f in enumerate(files):
            text = io.open(os.path.join(d, f), encoding='utf-8').read()
            text = re.sub(r'^(#+ .*)$', lambda h: sup_powers(h.group(1)), text, flags=re.M)
            m = re.search(r'^#\s+Topic\s+(\d+)\s*[–-]\s*(.+)$', text, re.M)
            tnum, ttitle = m.group(1), m.group(2).strip()
            heads = re.findall(r'^##\s+(\d+(?:\.\d+)?[a-z]?)\s+(.+)$', text, re.M)
            name = '%s-%s-%s.html' % (u, tnum, slugify(ttitle))
            canonical = 'notes/maths/' + name[:-5]
            titles = [plain(h[1]) for h in heads]
            blurb = ', '.join(titles[:3]) + (', …' if len(titles) > 3 else '')
            if len(blurb) > 110:
                blurb = blurb[:107].rsplit(' ', 1)[0].rstrip(',') + '…'
            desc = 'Edexcel IAL Maths %s (%s) Topic %s, %s, spec point by spec point: %s.' % (
                unit, meta['code'], tnum, ttitle, '; '.join(titles))
            if len(desc) > 300:
                desc = desc[:297].rsplit(' ', 1)[0].rstrip(';,') + '…'
            body = convert(render(text), meta['bank_prefix'])
            intro = ('%s Topic %s, spec point by spec point (%s). Each spec point has the method, worked examples written the '
                     'way the mark scheme wants them, how the marks go and the mistakes that cost the most marks.'
                     % (unit, tnum, plain(ttitle)))
            b = [head('%s Topic %s: %s · Edexcel IAL Maths notes' % (unit, tnum, ttitle), desc, canonical)]
            b.append('<h1 class="main-title">%s</h1>\n' % html.escape(ttitle))
            b.append('<p class="IntroductionText">%s</p>\n' % html.escape(intro, quote=False))
            if i == 0 and meta.get('intro'):
                b.append(convert(render(meta['intro']), meta['bank_prefix']) + '\n')
            b.append('<nav class="toc"></nav>\n\n')
            b.append(body + '\n')
            b.append(FOOT)
            io.open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n').write(''.join(b))
            written.add(name)
            pages.append([name, 'Topic %s: %s' % (tnum, ttitle), blurb])
        groups.append({'level': LEVEL.get(u, 'A2'), 'unit': 'Unit ' + unit, 'code': meta['code'],
                       'name': meta['title'].split(': ', 1)[1], 'pages': pages})
        print('%s: %d pages, %d spec points' % (unit, len(pages), sum(len(re.findall(r'^## ', io.open(os.path.join(d, f), encoding='utf-8').read(), re.M)) for f in files)))
    for f in os.listdir(OUT):
        if f.endswith('.html') and f != 'index.html' and f not in written:
            os.remove(os.path.join(OUT, f))
    io.open(os.path.join(ROOT, 'data', 'maths-notes-pages.json'), 'w', encoding='utf-8', newline='\n').write(
        json.dumps(groups, ensure_ascii=False, indent=1))
    write_sitemap(groups)


def write_sitemap(groups):
    """Replaces the maths `notes: [...]` in js/sitemap.js with these pages."""
    q = lambda s: json.dumps(s, ensure_ascii=False)
    blocks = []
    for g in groups:
        pages = ',\n'.join('          [%s, %s, %s]' % (q(p[0]), q(p[1]), q(p[2])) for p in g['pages'])
        blocks.append('      {\n        level: %s, unit: %s, code: %s, name: %s,\n        pages: [\n%s\n        ]\n      }'
                      % (q(g['level']), q(g['unit']), q(g['code']), q(g['name']), pages))
    notes = 'notes: [\n' + ',\n'.join(blocks) + '\n    ]'
    path = os.path.join(ROOT, 'js', 'sitemap.js')
    s = io.open(path, encoding='utf-8').read()
    i = s.index('  maths: {')
    m = s[i:]
    j = m.index('    notes: [')
    k = m.index('\n    ]', j) + len('\n    ]')
    io.open(path, 'w', encoding='utf-8', newline='\n').write(s[:i] + m[:j + 4] + notes + m[k:])


if __name__ == '__main__':
    main()
