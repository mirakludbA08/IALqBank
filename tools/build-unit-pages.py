"""Build the subject and unit pages: /physics/, /physics/unit-1 ... /maths/, /maths/p1 ...

These are plain HTML pages, so search engines can read them without running the question bank's
JavaScript. Each unit page names the unit the way students search for it (its paper code, such as
WPH11, and its number and title), lists its topics and spec points with how many past-paper
questions each has, lists the latest sessions' past papers and mark schemes for the unit (with a
link to all of them on the papers page), and links into the question bank, notes and papers pages.
Each subject page lists its units. The home page's "Browse by unit" list is written here too.

A student's own progress is not in these pages: js/units.js reads it from this browser. For the
unit pages it needs to know which questions are under each spec point, so this also writes
data/specids-<subject>.json: {"<page slug>": ["<item id> <item id> ...", ...]}, one string per
spec point row in the order the page lists them (each row carries data-pt="<its index>"). It is
fetched only by a browser that has questions marked done.

Everything comes from data/<subject>.json, data/ai-<subject>.json, data/papers-<subject>.json and
js/sitemap.js (units and notes pages). Run from the repository root after the question bank or
past papers change, then rebuild the sitemap:

    python tools/build-unit-pages.py
    python tools/build-sitemap.py
"""
import collections
import datetime
import html
import io
import json
import os
import re
import subprocess
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seo_head import tags as preview_tags  # noqa: E402
from adsense_head import TAG as AD_TAG  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
SITE = 'https://ialprep.com/'
# Google Drive copies of the papers ("<release>/<file>" -> Drive id, tools/build-drive-pdfs.py).
try:
    with open(os.path.join(ROOT, 'data', 'drive-pdfs.json'), encoding='utf-8') as _f:
        DRIVE = json.load(_f)
except (OSError, ValueError):
    DRIVE = {}

SUBJECTS = {
    'physics': {'label': 'Physics', 'prefix': 'WPH1', 'quals': 'International AS (XPH11) and International A Level (YPH11)'},
    'chemistry': {'label': 'Chemistry', 'prefix': 'WCH1', 'quals': 'International AS (XCH11) and International A Level (YCH11)'},
    'biology': {'label': 'Biology', 'prefix': 'WBI1', 'quals': 'International AS (XBI11) and International A Level (YBI11)'},
    'maths': {'label': 'Maths', 'prefix': None, 'quals': 'International A Level Mathematics (YMA01) and Further Mathematics (YFM01)'},
}
MATHS_CODES = {
    'P1': 'WMA11', 'P2': 'WMA12', 'P3': 'WMA13', 'P4': 'WMA14', 'FP1': 'WFM01', 'FP2': 'WFM02', 'FP3': 'WFM03',
    'M1': 'WME01', 'M2': 'WME02', 'M3': 'WME03', 'S1': 'WST01', 'S2': 'WST02', 'S3': 'WST03', 'D1': 'WDM11',
}
# Maths spec points whose wording in the bank's taxonomy (data/maths.json) is cut at 140 characters,
# has a line of the guidance column mixed in, or lost its symbols (θ, ², ±): the whole wording, from the
# specification (Issue 3, April 2019). Shown on the unit pages in place of the taxonomy's.
MATHS_SPEC = {
    'P1.1.11': "Graphs of functions; sketching curves defined by simple equations. Geometrical interpretation of algebraic solution of equations. Use of intersection points of graphs of functions to solve equations.",
    'P1.1.12': "Knowledge of the effect of simple transformations on the graph of y = f(x) as represented by y = af(x), y = f(x) + a, y = f(x + a), y = f(ax).",
    'P1.2.1': "Equation of a straight line, including the forms y − y₁ = m(x − x₁) and ax + by + c = 0.",
    'P1.3.1': "The sine and cosine rules, and the area of a triangle in the form ½ ab sin C.",
    'P1.4.1': "The derivative of f(x) as the gradient of the tangent to the graph of y = f(x) at a point; the gradient of the tangent as a limit; interpretation as a rate of change; second order derivatives.",
    'P1.5.1': "Indefinite integration as the reverse of differentiation.",
    'P2.1.1': "Understand and use the structure of mathematical proof, proceeding from given assumptions through a series of logical steps to a conclusion.",
    'P2.3.1': "Coordinate geometry of the circle using the equation of a circle in the form (x − a)² + (y − b)² = r² and including use of the following circle properties: (i) the angle in a semicircle is a right angle; (ii) the perpendicular from the centre to a chord bisects the chord; (iii) the perpendicularity of radius and tangent.",
    'P2.4.2': "Understand and work with arithmetic sequences and series, including the formula for the nth term and the sum of a finite arithmetic series; the sum of the first n natural numbers.",
    'P2.4.4': "Understand and work with geometric sequences and series, including the formulae for the nth term and the sum of a finite geometric series; the sum to infinity of a convergent geometric series, including the use of |r| < 1.",
    'P2.5.1': "y = a^x and its graph.",
    'P2.6.1': "Knowledge and use of tan θ = sin θ / cos θ and sin² θ + cos² θ = 1.",
    'P3.2.1': "Knowledge of secant, cosecant and cotangent and of arcsin, arccos and arctan. Their relationships to sine, cosine and tangent. Understanding of their graphs and appropriate restricted domains.",
    'P3.2.3': "Knowledge and use of double angle formulae; use of formulae for sin (A ± B), cos (A ± B) and tan (A ± B) and of expressions for a cos θ + b sin θ in the equivalent forms of r cos (θ ± α) or r sin (θ ± α).",
    'P3.3.1': "The function e^x and its graph.",
    'P3.3.2': "The function ln x and its graph; ln x as the inverse function of e^x.",
    'P3.4.1': "Differentiation of e^kx, ln kx, sin kx, cos kx, tan kx and their sums and differences.",
    'P3.4.2': "Differentiation using the product rule, the quotient rule and the chain rule.",
    'P3.4.3': "The use of dy/dx = 1 ÷ (dx/dy).",
    'P3.5.1': "Integration of e^kx, 1/x, sin kx, cos kx and their sums and differences.",
    'P3.5.2': "Integration by recognition of known derivatives to include integrals of the form ∫ f′(x)/f(x) dx = ln f(x) + c and ∫ f′(x)[f(x)]^n dx = [f(x)]^(n + 1) / (n + 1) + c.",
    'P4.5.1': "Differentiation of simple functions defined implicitly or parametrically.",
    'P4.6.2': "Simple cases of integration by substitution and integration by parts. Understand these methods as the reverse processes of the chain and product rules respectively.",
    'P4.6.4': "Analytical solution of simple first order differential equations with separable variables.",
    'FP1.1.1': "Definition of complex numbers in the form a + ib and r cos θ + i r sin θ.",
    'FP1.1.3': "Geometrical representation of complex numbers in the Argand diagram. Geometrical representation of sums, products and quotients of complex numbers.",
    'FP1.3.1': "Equations of the form f(x) = 0 solved numerically by: (i) interval bisection, (ii) linear interpolation, (iii) the Newton-Raphson process.",
    'FP1.4.3': "The focus-directrix property of the parabola.",
    'FP1.5.4': "Evaluation of 2 × 2 determinants.",
    'FP1.5.5': "Inverse of 2 × 2 matrices.",
    'FP1.6.1': "Linear transformations of column vectors in two dimensions and their matrix representation.",
    'FP1.6.2': "Applications of 2 × 2 matrices to represent geometrical transformations.",
    'FP2.3.1': "Euler's relation e^iθ = cos θ + i sin θ.",
    'FP2.5.1': "The linear second order differential equation a d²y/dx² + b dy/dx + cy = f(x) where a, b and c are real constants and the particular integral can be found by inspection or trial.",
    'FP2.6.3': "Derivation and use of Taylor series.",
    'FP2.7.1': "Polar coordinates (r, θ), r ≥ 0.",
    'FP3.1.2': "Inverse hyperbolic functions, their graphs, properties and logarithmic equivalents.",
    'FP3.2.2': "The focus-directrix properties of the ellipse and hyperbola, including the eccentricity.",
    'FP3.6.4': "Evaluation of 3 × 3 determinants.",
    'FP3.6.5': "Inverse of 3 × 3 matrices.",
    'FP3.6.7': "Eigenvalues and eigenvectors of 2 × 2 and 3 × 3 matrices.",
    'M1.2.2': "Application of vectors to displacements, velocities, accelerations and forces in a plane.",
    'M1.4.3': "Momentum and impulse. The impulse-momentum principle. The principle of conservation of momentum applied to two particles colliding directly.",
    'M2.1.4': "Differentiation and integration of a vector with respect to time.",
    'M2.4.2': "Direct impact of elastic particles. Newton's law of restitution. Loss of mechanical energy due to impact.",
    'M3.2.2': "Energy stored in an elastic string or spring.",
    'M3.3.3': "Oscillations of a particle attached to the end of an elastic string or spring.",
    'M3.5.2': "Simple cases of equilibrium of rigid bodies.",
    'S1.4.1': "Scatter diagrams. Linear regression.",
    'S2.3.2': "Use of the Normal distribution as an approximation to the binomial distribution and the Poisson distribution, with the application of the continuity correction.",
    'S2.4.6': "Hypothesis tests for the parameter p of a binomial distribution and for the mean of a Poisson distribution.",
    'S3.1.1': "Distribution of linear combinations of independent Normal random variables.",
    'S3.3.6': "Use of Central Limit theorem to extend hypothesis tests and confidence intervals to samples from non-Normal distributions. Use of large sample results to extend to the case in which the variance is unknown.",
    'S3.4.1': "The null and alternative hypotheses. The use of Σ (Oᵢ − Eᵢ)² / Eᵢ as an approximate χ² statistic.",
    'S3.5.1': "Spearman's rank correlation coefficient, its use, interpretation and limitations.",
    'D1.1.1': "The general ideas of algorithms and the implementation of an algorithm given by a flow chart or text.",
    'D1.3.1': "Algorithm for finding the shortest route around a network, travelling along every edge at least once and ending at the start vertex. The network will have up to four odd nodes.",
}
UNITS_JS_V = '20261116-s1'    # js/units.js's ?v= on the first build that loads it
LATEST_SESSIONS = 4           # sessions of past papers listed on a unit page; the papers page has all
MONTH_ORDER = {'Jan': 1, 'Jun': 6, 'Oct': 10}
MONTH_NAME = {'Jan': 'January', 'Jun': 'June', 'Oct': 'October'}
SESSION_NAME = {'Jan': 'January', 'Jun': 'May/June', 'Oct': 'October'}
# Units 3 and 6 are sorted by the stage of a practical rather than by spec point.
PRACTICAL = {
    'planning': 'Planning an experiment',
    'implementation': 'Carrying out experiments and recording results',
    'results': 'Processing and analysing results',
    'analysis': 'Analysing results, drawing conclusions and evaluating',
}

e = lambda s: html.escape(str(s), quote=True)  # noqa: E731


def load(path):
    with io.open(path, encoding='utf-8') as f:
        return json.load(f)


def site_map():
    """js/sitemap.js, read by Node: the units and notes pages of every subject."""
    js = "global.window={};require('./js/sitemap.js');process.stdout.write(JSON.stringify(window.IALQB_SITE))"
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True, encoding='utf-8').stdout)


def versions():
    """The ?v= strings the other pages load the shared files with, so all pages share one copy."""
    s = io.open('index.html', encoding='utf-8').read()
    out = {}
    for name in ('css/control.css', 'css/styles.css', 'css/bank.css', 'css/nav.css', 'css/units.css', 'css/planner.css',
                 'js/theme.js', 'js/motion.js', 'js/sitemap.js', 'js/nav.js', 'js/control.js', 'js/plan.js'):
        m = re.search(re.escape(name) + r'\?v=([^"]+)"', s)
        out[name] = name + ('?v=' + m.group(1) if m else '')
    # js/units.js is loaded by these pages alone: its version is kept from the pages already written.
    old = io.open('physics/index.html', encoding='utf-8').read() if os.path.exists('physics/index.html') else ''
    m = re.search(r'js/units\.js\?v=([^"]+)"', old)
    out['js/units.js'] = 'js/units.js?v=' + (m.group(1) if m else UNITS_JS_V)
    return out


def natural(code):
    return [int(p) if p.isdigit() else p for p in re.split(r'(\d+)', code or '')]


def spec_order(code):
    """Spec points in specification order; a practical unit's stages in the order they are done."""
    stage = (code or '').split('.')[-1]
    if stage in PRACTICAL:
        return [code.split('.')[0], list(PRACTICAL).index(stage)]
    return natural(code)


def session_key(p):
    return (p['year'], MONTH_ORDER.get(p['month'], 0))


def clean_spec(text, full=False):
    """A spec point's wording, shortened to one readable line (or kept whole: full). The wording
    was read from the specification PDF, so page footers and sub-point letters ("a", "(i)") are
    taken out, and so is a full stop at the end."""
    t = re.sub(r'\s+', ' ', text or '').strip()
    t = re.sub(r'\s*Specification Issue.*$', '', t)
    t = re.sub(r'^(?:\((?:[a-z]|[ivx]+)\)|[a-zA-Z])\s+(?=[a-z])', '', t)
    if not full:
        colon = t.find(':')
        if 25 < colon < len(t) - 1:
            t = t[:colon]
        if len(t) > 120:
            t = t[:117].rsplit(' ', 1)[0].rstrip(',;:') + '…'
    t = re.sub(r'(?<!\.)\.$', '', t.strip())
    return t[:1].upper() + t[1:]


def plural(n, word, many=None):
    return '%s %s' % ('{:,}'.format(n), word if n == 1 else (many or word + 's'))


def qs(path, **params):
    return path + '?' + urllib.parse.urlencode(params, quote_via=urllib.parse.quote)


class Subject:
    def __init__(self, key, site):
        self.key = key
        self.cfg = SUBJECTS[key]
        self.label = self.cfg['label']
        self.site = site[key]
        bank = load('data/%s.json' % key)
        self.items = [it for it in bank['items'] if it.get('path')]
        self.ai = [it for it in load('data/ai-%s.json' % key)['items'] if it.get('path')]
        papers = load('data/papers-%s.json' % key)
        self.release = papers['tag']
        self.papers = papers['papers']
        self.spec = {t['code']: t['text'] for t in bank['taxonomy']}
        if key == 'physics':   # the bank files physics questions under S<n>, the taxonomy under U<unit>.<n>
            for t in bank['taxonomy']:
                self.spec.setdefault('S' + t['code'].split('.')[-1], t['text'])
        self.notes_spec = self.read_notes()
        self.units = []
        for group in self.site['bank']:
            for u in group['units']:
                ukey, name = u[0], u[1]
                level = u[2] if len(u) > 2 else None
                code = MATHS_CODES[ukey] if key == 'maths' else self.cfg['prefix'] + ukey
                self.units.append(Unit(self, ukey, name, level, group['name'], code))

    def read_notes(self):
        """{spec number: (heading, link)} from the notes pages, whose sections are headed by spec
        point ('<h2 ... id="sp-17"><span class="spec-badge"><small>Spec</small>17</span>Work done')."""
        out = {}
        for g in self.site.get('notes') or []:
            for p in g['pages']:
                path = (self.site.get('notesDir') or '') + p[0]
                if not os.path.exists(path):
                    continue
                page = re.sub(r'\.html$', '', path)
                for m in re.finditer(r'<h2([^>]*)\sid="([^"]+)"><span class="spec-badge"><small>Spec</small>([^<]+)</span>(.*?)</h2>',
                                     io.open(path, encoding='utf-8').read(), re.S):
                    title = html.unescape(re.sub(r'<[^>]+>', '', m.group(4))).strip()
                    # Maths numbers repeat in every unit (each has a 1.1), so its headings carry
                    # the bank code itself: data-code="P1.1.1" (tools/build-maths-notes.py).
                    code = re.search(r'data-code="([^"]+)"', m.group(1))
                    out.setdefault(code.group(1) if code else m.group(3).strip(), (title, page + '#' + m.group(2)))
        return out

    def spec_label(self, topic, path2):
        """(code to show, wording, notes link or None) for one spec point."""
        if topic and '.' in topic and topic.split('.')[-1] in PRACTICAL and topic.startswith('P'):
            return None, PRACTICAL[topic.split('.')[-1]], None
        # Physics S17, Chemistry C2.4 and Biology B1.20 are Spec 17, 2.4 and 1.20 in the notes.
        notes = (self.notes_spec.get(topic) if self.key == 'maths' else self.notes_spec.get(topic[1:])) if topic else None
        if notes:
            return topic, notes[0], notes[1]
        text = self.spec.get(topic) or (path2.split(' - ', 1)[1] if ' - ' in path2 else path2)
        # Maths spec points are short sentences from the specification: shown whole.
        if self.key == 'maths':
            return topic, clean_spec(MATHS_SPEC.get(topic) or text, full=True), None
        return topic, clean_spec(text), None

    def sessions(self):
        return sorted(self.papers, key=session_key)


class Unit:
    def __init__(self, subject, key, name, level, group, code):
        self.s, self.key, self.name, self.level, self.group, self.code = subject, key, name, level, group, code
        maths = subject.key == 'maths'
        self.slug = key.lower() if maths else 'unit-' + key
        self.short = key if maths else 'Unit ' + key           # "Unit 1", "P1"
        self.title = '%s: %s' % (self.short, name)                # "Unit 1: Mechanics and Materials"
        match = re.compile(r'^Unit ' + re.escape(key) + r'\b')
        self.items = [it for it in subject.items if match.match(it['path'][0])]
        self.ai = [it for it in subject.ai if match.match(it['path'][0])]
        roots = collections.Counter(it['path'][0] for it in self.items)
        self.root = roots.most_common(1)[0][0] if roots else 'Unit %s %s' % (key, name)
        self.papers = sorted([p for p in subject.papers if p['code'] == code],
                             key=lambda p: (session_key(p), p.get('variant') or ''), reverse=True)
        self.url = '%s%s/%s' % (SITE, subject.key, self.slug)

    @property
    def qual(self):
        if self.s.key == 'maths':
            return 'International A Level'
        return 'International AS' if self.level == 'AS' else 'International A Level'

    def span(self):
        if not self.papers:
            return None
        first, last = self.papers[-1], self.papers[0]
        return '%s %d' % (MONTH_NAME[first['month']], first['year']), '%s %d' % (MONTH_NAME[last['month']], last['year'])

    def topics(self):
        """[(topic name, [(path key, code, label, count, spec code, notes link, items)], items)] in
        specification order."""
        by_topic = collections.OrderedDict()
        for it in self.items:
            by_topic.setdefault(it['path'][1], []).append(it)
        out = []
        for name, its in by_topic.items():
            points = collections.OrderedDict()
            for it in its:
                points.setdefault(it['path'][2], []).append(it)
            rows = []
            for p2, pits in points.items():
                code, label, notes = self.s.spec_label(pits[0]['topic'], p2)
                rows.append((' > '.join([self.root, name, p2]), code, label, len(pits), pits[0]['topic'], notes, pits))
            rows.sort(key=lambda r: spec_order(r[4]))
            out.append((name, rows, its))
        out.sort(key=lambda t: spec_order(t[1][0][4]) if t[1] else [])
        return out


# ---------------------------------------------------------------- page shell

def page(depth, title, desc, canonical, crumbs, subject_key, body, v, slug=None):
    up = '../' * depth
    trail = [{'@type': 'ListItem', 'position': i + 1, 'name': name, 'item': url} for i, (name, url) in enumerate(crumbs)]
    ld = json.dumps({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': trail}, ensure_ascii=False)
    head = [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '    <meta charset="UTF-8">',
        '    <meta name="viewport" content="width=device-width, initial-scale=1.0">',
        '    <title>%s</title>' % e(title),
        '    <link rel="canonical" href="%s">' % canonical,
        '    <meta name="description" content="%s">' % e(desc),
    ]
    out = '\n'.join(head) + '\n' + preview_tags(e(title), e(desc), canonical)
    out += '    <script type="application/ld+json">%s</script>\n' % ld.replace('</', '<\\/')
    out += '\n'.join([
        '    <link rel="icon" href="%sassets/favicon.svg" type="image/svg+xml">' % up,
        '    <link rel="stylesheet" href="%s%s">' % (up, v['css/control.css']),
        '    <link rel="stylesheet" href="%s%s">' % (up, v['css/styles.css']),
        '    <link rel="stylesheet" href="%s%s">' % (up, v['css/bank.css']),
        '    <link rel="stylesheet" href="%s%s">' % (up, v['css/nav.css']),
        '    <link rel="stylesheet" href="%s%s">' % (up, v['css/units.css']),
        '    <link rel="stylesheet" href="%s%s">' % (up, v['css/planner.css']),
        '    <script src="%s%s"></script>' % (up, v['js/theme.js']),
        '    <script src="%s%s"></script>' % (up, v['js/motion.js']),
        '    <script src="%s%s" defer></script>' % (up, v['js/sitemap.js']),
        '    <script src="%s%s" defer></script>' % (up, v['js/nav.js']),
        '    <script src="%s%s" defer></script>' % (up, v['js/control.js']),
        '    <script src="%s%s" defer></script>' % (up, v['js/units.js']),
        '    <script src="%s%s" defer></script>' % (up, v['js/plan.js']),
        '    ' + AD_TAG,
        '</head>',
        '<!-- Written by tools/build-unit-pages.py from the question bank data. Edit that script, not this file. -->',
        '<body class="bank unit-page" data-subject="%s">' % subject_key,
        '    <main class="up"%s>' % (' data-unit="%s"' % slug if slug else ''),
    ]) + '\n'
    # The bar under the site's navigation: a back arrow to the page above, then the trail.
    links = []
    for i, (name, url) in enumerate(crumbs):
        rel = url.replace(SITE, up) or './'
        links.append('<span aria-current="page">%s</span>' % e(name) if i == len(crumbs) - 1 else '<a href="%s">%s</a>' % (e(rel), e(name)))
    back_name, back_url = crumbs[-2]
    out += '        <div class="up-bar ctl-in">\n'
    out += '            <a class="up-back" href="%s" aria-label="Back to %s"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 10H4.5m0 0 5-5m-5 5 5 5"/></svg></a>\n' % (
        e(back_url.replace(SITE, up) or './'), e('the IAL Prep home page' if back_url == SITE else back_name))
    out += '            <nav class="up-crumbs" aria-label="Breadcrumb">%s</nav>\n' % '<span class="up-sep" aria-hidden="true">/</span>'.join(links)
    out += '        </div>\n'
    out += body
    out += '    </main>\n</body>\n</html>\n'
    return out


def stat(n, label):
    """One figure in the row under a page's title: the number large, what it counts under it."""
    return '<div class="up-stat"><dt>%s</dt><dd>%s</dd></div>' % (e(label), '{:,}'.format(n))


def counted(n, word, many=None):
    """The word for n of something, without the number: "question" or "questions"."""
    return word if n == 1 else (many or word + 's')


ARROW = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11.5m0 0-5-5m5 5-5 5"/></svg>'


def button(href, text, solid=False, arrow=False):
    return '<a class="ctl-btn%s" href="%s"><span>%s</span>%s</a>' % (' ctl-btn-solid' if solid else '', e(href), e(text), ARROW if arrow else '')


# ---------------------------------------------------------------- unit page

def unit_page(u, v):
    s = u.s
    up = '../'
    topics = u.topics()
    n_points = sum(len(rows) for _, rows, _ in topics)
    span = u.span()
    title = 'IAL %s %s (%s): past papers and topic questions · IAL Prep' % (s.label, u.short, u.code)
    short_span = tuple(x[:3] + x[x.index(' '):] for x in span) if span else None
    desc = 'Edexcel IAL %s %s (%s) %s: %s by topic with real mark schemes, and every past paper%s.' % (
        s.label, u.short, u.code, u.name, plural(len(u.items), 'past-paper question'),
        (' from %s to %s' % short_span) if short_span else '')
    papers_href = qs(up + 'papers', s=s.key, unit=u.code)

    b = []
    b.append('        <header class="up-hero ctl-in">\n')
    # "Unit 1" in the subject's colour, then the name, which types in as the page comes up.
    b.append('            <h1><span class="up-h1-key">%s</span><span class="up-sr">:</span> <span data-type-in>%s</span></h1>\n' % (e(u.short), e(u.name)))
    b.append('            <p class="up-facts"><span>Edexcel %s %s</span><span class="up-code">%s</span></p>\n' % (e(u.qual), e(s.label), e(u.code)))
    lede = ('%s sorted into %s and %s, each with its real Pearson mark scheme.' % (
        plural(len(u.items), 'past-paper question'), plural(len(topics), 'topic'), plural(n_points, 'spec point')))
    if u.ai:
        lede += ' Also %s written for the site.' % plural(len(u.ai), 'AI practice question')
    b.append('            <p class="up-lede">%s</p>\n' % e(lede))
    # How much of the unit this browser has done (js/units.js); empty and hidden until then.
    b.append('            <div class="up-mine" hidden></div>\n')
    b.append('            <div class="up-actions">\n')
    b.append('                %s\n' % button(qs(up + 'questions', s=s.key, unit=u.key), 'Practise %s questions' % u.short, solid=True, arrow=True))
    b.append('                %s\n' % button(papers_href, '%s past papers' % u.short))
    notes = unit_notes(u)
    if notes:
        b.append('                %s\n' % button('#notes', '%s notes' % u.short))
    sheet = formula_sheet(u)
    if sheet:
        b.append('                %s\n' % button('#formulae', sheet['label']))
    b.append('            </div>\n')
    b.append(exam_line(u, up))
    b.append('            <dl class="up-stats">%s%s%s</dl>\n' % (
        stat(len(u.items), counted(len(u.items), 'past-paper question')),
        stat(n_points, counted(n_points, 'spec point')), stat(len(u.papers), counted(len(u.papers), 'past paper'))))
    b.append('        </header>\n\n')

    # Two columns on a wide screen: the topics, and beside them the notes, papers and other units.
    b.append('        <div class="up-layout">\n')
    b.append('        <div class="up-col">\n')
    # Topics and spec points. Each spec point's number is the way in: it opens its questions.
    has_notes = any(r[5] for _, rows, _ in topics for r in rows)
    b.append('        <section class="up-section ctl-in" aria-labelledby="topics">\n')
    b.append('            <h2 id="topics" class="ctl-label">Topics and spec points</h2>\n')
    b.append('            <p class="up-note">Each spec point opens its past-paper questions in the question bank, with their mark schemes; the number is how many there are%s. Questions you mark done there are counted here.</p>\n' % (
        ', and Notes opens the spec point in the notes' if has_notes else ''))
    n = 0
    for name, rows, its in topics:
        tkey = ' > '.join([u.root, name])
        b.append('            <article class="up-topic">\n')
        b.append('                <h3><a href="%s">%s</a> <span class="up-count" data-n="%d">%s</span></h3>\n' % (
            e(qs(up + 'questions', s=s.key, t=tkey)), e(name), len(its), e(plural(len(its), 'question'))))
        b.append('                <ul class="up-points">\n')
        for key, code, label, count, _, notes_href, _ in rows:
            href = qs(up + 'questions', s=s.key, t=key)
            code_html = '<span class="up-pt-code">%s</span> ' % e(code) if code else ''
            notes_html = ('<a class="up-pt-notes" href="%s" aria-label="Notes: %s">Notes</a>' % (e(up + notes_href), e(label))) if notes_href else ''
            # The count is a second way to the same questions, for the mouse and the finger; the
            # row's own link is the one screen readers and the keyboard use.
            tag = '<a class="up-pt-n" href="%s" tabindex="-1" aria-hidden="true" title="%s"><span class="up-pt-num" data-n="%d">%d</span>%s</a>' % (
                e(href), e('Practise ' + plural(count, 'question')), count, count, ARROW)
            b.append('                    <li data-pt="%d"><a class="up-pt" href="%s">%s<span class="up-pt-text">%s</span></a>%s%s</li>\n' % (
                n, e(href), code_html, e(label), notes_html, tag))
            n += 1
        b.append('                </ul>\n')
        b.append('            </article>\n')
    b.append('        </section>\n')
    b.append('        </div>\n\n')

    b.append('        <div class="up-col up-side">\n')
    if notes:
        b.append('        <section class="up-section ctl-in" aria-labelledby="notes">\n')
        b.append('            <h2 id="notes" class="ctl-label">%s notes</h2>\n' % e(u.short))
        b.append('            <ul class="up-notes">\n')
        for href, name, blurb in notes:
            b.append('                <li><a href="%s"><span class="up-notes-t">%s</span><span class="up-notes-b">%s</span>%s</a></li>\n' % (e(up + href), e(name), e(blurb), ARROW))
        b.append('            </ul>\n')
        b.append('        </section>\n\n')

    # The formula sheet given in the exam, with the other course materials (notes, past papers).
    if sheet:
        word = sheet['label'][0].lower() + sheet['label'][1:]
        b.append('        <section class="up-section ctl-in" aria-labelledby="formulae">\n')
        b.append('            <h2 id="formulae" class="ctl-label">%s %s</h2>\n' % (e(u.short), e(word)))
        b.append('            <p class="up-note">%s In the <a href="%s">question bank</a>, the %s button at the foot of the screen opens it beside the questions.</p>\n' % (
            e(sheet['about']), e(qs(up + 'questions', s=s.key, unit=u.key)), e(sheet['label'])))
        b.append('            <ul class="up-notes">\n')
        n = sheet.get('pdfPages') or len(sheet.get('pages') or [])
        blurb = 'PDF, %s, %s' % (plural(n, 'page'), kb(sheet['bytes']))
        if sheet.get('alsoUnits'):
            blurb = 'The %s pages, then the %s formulae it also uses. %s' % (u.short, sheet['alsoUnits'], blurb)
        b.append('                <li><a href="%s" target="_blank" rel="noopener"><span class="up-notes-t">%s</span><span class="up-notes-b">%s</span>%s</a></li>\n' % (
            e(up + sheet['pdf']), e(sheet['title']), e(blurb), ARROW))
        if sheet.get('whole'):
            b.append('                <li><a href="%s" target="_blank" rel="noopener"><span class="up-notes-t">The whole booklet</span><span class="up-notes-b">Every unit, as given in the exam. PDF, %s, %s</span>%s</a></li>\n' % (
                e(up + sheet['whole']), plural(sheet.get('wholePages') or 34, 'page'), kb(sheet['wholeBytes']), ARROW))
        b.append('            </ul>\n')
        b.append('        </section>\n\n')

    # Past papers: the latest sessions; the papers page lists them all.
    b.append('        <section class="up-section ctl-in" aria-labelledby="papers">\n')
    b.append('            <h2 id="papers" class="ctl-label">%s %s past papers and mark schemes</h2>\n' % (e(u.code), e(u.short)))
    if u.papers:
        sessions = []
        for p in u.papers:
            if session_key(p) not in sessions:
                sessions.append(session_key(p))
        latest = [p for p in u.papers if session_key(p) in sessions[:LATEST_SESSIONS]]
        b.append('            <p class="up-note">The latest %s, as PDFs to read or save. The <a href="%s">past papers page</a> has every %s paper%s, keeps a list of the ones you have done, and its <a href="%s#mock">mock paper maker</a> builds a new %s paper from past questions.</p>\n' % (
            'session' if len(sessions[:LATEST_SESSIONS]) == 1 else '%s sessions' % ['one', 'two', 'three', 'four', 'five', 'six'][min(len(sessions), LATEST_SESSIONS) - 1],
            e(papers_href), e(u.short), (' from %s to %s' % span) if span else '', e(papers_href), e(u.short)))
        b.append('            <table class="up-papers">\n')
        b.append('                <thead><tr><th scope="col">Session</th><th scope="col">Question paper</th><th scope="col">Mark scheme</th></tr></thead>\n')
        b.append('                <tbody>\n')
        for p in latest:
            label = '%s %d' % (SESSION_NAME.get(p['month'], p['month']), p['year'])
            if p.get('variant'):
                label += ' (paper %s)' % p['variant']
            cells = []
            for kind, word in (('qp', 'Question paper'), ('ms', 'Mark scheme')):
                f = p.get(kind)
                if f and f.get('file'):
                    size = (' <small class="up-size">%.1f MB</small>' % (f['bytes'] / 1048576)) if f.get('bytes') else ''
                    # The Google Drive copy when there is one (data/drive-pdfs.json): an address without
                    # ".pdf", so download managers leave it to the browser; else functions/paper-pdf.
                    drive_id = DRIVE.get(s.release + '/' + f['file'])
                    href = ('https://drive.google.com/file/d/%s/view' % drive_id) if drive_id else \
                        '/paper-pdf/%s/%s' % (s.release, urllib.parse.quote(f['file']))
                    cells.append('<td><a class="ctl-btn up-pdf" href="%s" rel="nofollow" target="_blank">PDF<span class="up-sr"> of the %s %s</span>%s</a></td>' % (
                        e(href), e(label), e(word.lower()), size))
                else:
                    cells.append('<td class="up-none">Not available</td>')
            b.append('                    <tr><th scope="row">%s</th>%s</tr>\n' % (e(label), ''.join(cells)))
        b.append('                </tbody>\n')
        b.append('            </table>\n')
        b.append('            <p class="up-more"><a href="%s"><span>All %s %s papers</span>%s</a></p>\n' % (
            e(papers_href), '{:,}'.format(len(u.papers)), e(u.short), ARROW))
    else:
        b.append('            <p class="up-note">No papers for this unit yet.</p>\n')
    b.append('        </section>\n\n')

    # The subject's other units
    b.append('        <section class="up-section ctl-in" aria-labelledby="units">\n')
    b.append('            <h2 id="units" class="ctl-label">Other %s units</h2>\n' % e(s.label))
    b.append('            <ul class="up-units">\n')
    for o in s.units:
        if o is u:
            continue
        b.append('                <li><a href="%s"><span class="up-code">%s</span> <span class="up-units-t">%s</span></a></li>\n' % (e(o.slug), e(o.code), e(o.title)))
    b.append('            </ul>\n')
    b.append('            <p class="up-note">See the <a href="./">%s overview</a>, or the <a href="%s">%s study report</a> for what the exam tests most.</p>\n' % (
        e(s.label), e(qs(up + 'report', s=s.key)), e(s.label)))
    b.append('        </section>\n')
    b.append('        </div>\n')
    b.append('        </div>\n')

    crumbs = [('IAL Prep', SITE), (s.label, SITE + s.key + '/'), (u.short, u.url)]
    return page(1, title, desc, u.url, crumbs, s.key, ''.join(b), v, slug=u.slug)


def spec_ids(u):
    """The question ids under each spec point row of the unit page, in the page's order."""
    return [' '.join(it['id'] for it in r[6]) for _, rows, _ in u.topics() for r in rows]


_FORMULAE = None


def formula_sheet(u):
    """The sheet given in this unit's exam (data/formulae.json, tools/build-formula-sheets.py), or None."""
    global _FORMULAE
    if _FORMULAE is None:
        _FORMULAE = load('data/formulae.json') if os.path.exists('data/formulae.json') else {}
    return ((_FORMULAE.get(u.s.key) or {}).get('units') or {}).get(u.key)


_EXAMS = None


def exam_dates(u):
    """This unit's exams still to come, from Pearson's timetables (data/exams.json,
    tools/build-exams.py): [(series label, 'YYYY-MM-DD', 'AM'/'PM', minutes)], soonest first."""
    global _EXAMS
    if _EXAMS is None:
        _EXAMS = load('data/exams.json') if os.path.exists('data/exams.json') else {}
    today = datetime.date.today().isoformat()
    series = _EXAMS.get('series') or {}
    mine = (_EXAMS.get('units') or {}).get(u.code) or {}
    out = [((series.get(k) or {}).get('label', k), t[0], t[1], t[2]) for k, t in mine.items() if t[0] >= today]
    return sorted(out, key=lambda x: x[1])


def exam_line(u, up):
    """Under the unit's buttons: its next exam dates and a way into the study planner. js/plan.js
    turns it into the days left once the unit is in the student's plan, and hides a date once it
    has passed."""
    dates = exam_dates(u)
    out = '            <div id="up-plan" class="up-plan" data-code="%s">\n' % e(u.code)
    if dates:
        parts = []
        for label, day, sess, mins in dates:
            d = datetime.date.fromisoformat(day)
            when = '%s %d %s' % (d.strftime('%A'), d.day, d.strftime('%B'))
            parts.append('<span data-date="%s"><b>%s</b> %s, %s, %s</span>' % (
                e(day), e(label), e(when), 'morning' if sess == 'AM' else 'afternoon', e(duration(mins))))
        out += '                <p class="up-plan-dates"><span class="up-plan-k">%s exam:</span>%s</p>\n' % (e(u.code), ''.join(parts))
    out += '                <a class="ctl-btn up-plan-go" href="%s"><span>Plan for it</span>%s</a>\n' % (
        e(up + 'planner?add=' + u.code + '#setup'), ARROW)
    out += '            </div>\n'
    return out


def duration(mins):
    h, m = divmod(int(mins), 60)
    return ('%dh' % h if h else '') + (' ' if h and m else '') + ('%dm' % m if m else '')


def kb(n):
    return '%.1f MB' % (n / 1048576) if n >= 1048576 else '%d KB' % max(1, round(n / 1024))


def unit_notes(u):
    """[(href, title, blurb)] of the notes pages for this unit, from js/sitemap.js."""
    s = u.s.site
    out = []
    for g in s.get('notes') or []:
        codes = [c.strip() for c in g.get('code', '').split('/')]
        if u.code in codes:
            for f, name, blurb in g['pages']:
                href = (s.get('notesDir') or '') + f
                href = re.sub(r'(^|/)index\.html$', r'\1', href)
                out.append((re.sub(r'\.html$', '', href), name, blurb))
    return out


# ---------------------------------------------------------------- subject page

def subject_page(s, v):
    up = '../'
    years = [p['year'] for p in s.papers]
    n_items = sum(len(u.items) for u in s.units)
    n_ai = sum(len(u.ai) for u in s.units)
    title = 'Edexcel IAL %s: past papers, topic questions and notes · IAL Prep' % s.label
    if s.key == 'maths':
        title = 'Edexcel IAL Maths: past papers and topic questions by unit · IAL Prep'
    course = 'Maths and Further Maths' if s.key == 'maths' else s.label
    desc = ('Pearson Edexcel International AS and A Level %s: %s sorted by unit, topic and spec point '
            'with real mark schemes, and every past paper from %d to %d.') % (
        course, plural(n_items, 'past-paper question'), min(years), max(years))

    b = []
    b.append('        <header class="up-hero ctl-in">\n')
    b.append('            <h1 data-type-in>Edexcel IAL %s</h1>\n' % e(s.label))
    b.append('            <p class="up-facts"><span>Pearson Edexcel %s</span></p>\n' % e(s.cfg['quals']))
    lede = '%s sorted by unit, topic and spec point, each with its real Pearson mark scheme, and every past paper and mark scheme from %d to %d.' % (
        plural(n_items, 'past-paper question'), min(years), max(years))
    if n_ai:
        lede += ' Also %s written for the site.' % plural(n_ai, 'AI practice question')
    b.append('            <p class="up-lede">%s</p>\n' % e(lede))
    b.append('            <div class="up-actions">\n')
    b.append('                %s\n' % button(qs(up + 'questions', s=s.key), 'Question bank', solid=True, arrow=True))
    if s.site.get('notesHome'):
        b.append('                %s\n' % button(up + re.sub(r'index\.html$', '', s.site['notesHome']), 'Notes'))
    b.append('                %s\n' % button(qs(up + 'papers', s=s.key), 'Past papers'))
    b.append('                %s\n' % button(qs(up + 'report', s=s.key), 'Study report'))
    b.append('            </div>\n')
    b.append('        </header>\n\n')

    groups = collections.OrderedDict()
    for u in s.units:
        groups.setdefault(u.group, []).append(u)
    for gname, units in groups.items():
        heading = 'Units' if gname == 'Question bank' else gname
        gid = 'units' if gname == 'Question bank' else 'units-' + re.sub(r'\W+', '-', gname.lower())
        b.append('        <section class="up-section ctl-in" aria-labelledby="%s">\n' % gid)
        b.append('            <h2 id="%s" class="ctl-label">%s</h2>\n' % (gid, e(heading)))
        b.append('            <div class="up-unit-grid">\n')
        for u in units:
            n_points = sum(len(r) for _, r, _ in u.topics())
            # The panel names the Unit, "Unit 1" (with AS or A2 beside it) or "P1" in Maths, with its
            # name under that. How much of it is done fills in under the figures (js/units.js).
            b.append('                <article class="up-unit ctl-panel">\n')
            b.append('                    <span class="ctl-frame" aria-hidden="true"></span>\n')
            b.append('                    <h3><a href="%s">%s<span class="up-sr">:</span></a>%s</h3>\n' % (
                e(u.slug), e(u.short), (' <span class="up-level">%s</span>' % e(u.level)) if u.level else ''))
            b.append('                    <p class="up-unit-name">%s</p>\n' % e(u.name))
            b.append('                    <dl class="up-unit-facts">%s%s%s</dl>\n' % (
                stat(len(u.items), counted(len(u.items), 'question')), stat(n_points, counted(n_points, 'spec point')),
                stat(len(u.papers), counted(len(u.papers), 'paper'))))
            b.append('                    <div class="up-unit-prog" data-unit-key="%s" hidden></div>\n' % e(u.key))
            b.append('                    <div class="up-unit-links">\n')
            b.append('                        %s\n' % button(u.slug, '%s topics and papers' % u.short, solid=True, arrow=True))
            b.append('                        %s\n' % button(qs(up + 'questions', s=s.key, unit=u.key), 'Practise questions', arrow=True))
            b.append('                    </div>\n')
            b.append('                </article>\n')
        b.append('            </div>\n')
        b.append('        </section>\n\n')

    url = SITE + s.key + '/'
    crumbs = [('IAL Prep', SITE), (s.label, url)]
    return page(1, title, desc, url, crumbs, s.key, ''.join(b), v)


# ---------------------------------------------------------------- home page list

# IT and Computer Science have no unit pages: on the home page each of their units opens its
# questions in the bank, and the subject's name its notes.
HOME_EXTRA = [
    ('it', 'Cambridge IT', 'notes/it/', [
        ('9626/1', '1', 'Paper 1: Theory, topics 1 to 7'),
        ('9626/2', '2', 'Paper 2: Practical, topics 8 to 11'),
        ('9626/3', '3', 'Paper 3: Advanced Theory, topics 12 to 16'),
        ('9626/4', '4', 'Paper 4: Advanced Practical, topics 17 to 21')]),
    ('it-edexcel', 'Edexcel IT', 'notes/it-edexcel/', [
        ('WIT11', '1', 'Unit 1: IT systems, networks and data'),
        ('WIT12', '2', 'Unit 2: Web development (HTML, CSS, JavaScript)'),
        ('WIT13', '3', 'Unit 3: Data, enabling and emerging technologies'),
        ('WIT14', '4', 'Unit 4: Relational database development')]),
    ('cs', 'Computer Science', 'notes/cs/', [
        ('9618/1', '1', 'Paper 1: Theory Fundamentals'),
        ('9618/2', '2', 'Paper 2: Fundamental Problem-solving and Programming Skills'),
        ('9618/3', '3', 'Paper 3: Advanced Theory'),
        ('9618/4', '4', 'Paper 4: Practical')]),
]


def home_extra():
    out = []
    for key, label, notes, units in HOME_EXTRA:
        out.append('                <div class="lu-col" data-subject="%s">' % key)
        out.append('                    <h3><a href="%s">%s</a></h3>' % (notes, e(label)))
        out.append('                    <ul>')
        for code, n, title in units:
            out.append('                        <li><a href="questions?s=%s&amp;unit=%s"><span class="up-code">%s</span> <span class="lu-name">%s</span></a></li>' % (key, n, e(code), e(title)))
        out.append('                    </ul>')
        out.append('                </div>')
    return out


def home_units(subjects):
    out = ['        <!-- units:start (written by tools/build-unit-pages.py) -->',
           '        <section class="landing-units ctl-in" aria-labelledby="units-title">',
           '            <h2 id="units-title" class="ctl-label">Browse by unit</h2>',
           '            <div class="lu-grid">']
    for s in subjects:
        out.append('                <div class="lu-col" data-subject="%s">' % s.key)
        out.append('                    <h3><a href="%s/">%s</a></h3>' % (s.key, e(s.label)))
        out.append('                    <ul>')
        for u in s.units:
            out.append('                        <li><a href="%s/%s"><span class="up-code">%s</span> <span class="lu-name">%s</span></a></li>' % (s.key, u.slug, e(u.code), e(u.title)))
        out.append('                    </ul>')
        out.append('                </div>')
    out += home_extra()
    out += ['            </div>', '        </section>', '        <!-- units:end -->']
    return out


def write(path, text):
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    old = io.open(path, encoding='utf-8').read() if os.path.exists(path) else None
    if old != text:
        io.open(path, 'w', encoding='utf-8', newline='\n').write(text)
        return 1
    return 0


def main():
    v = versions()
    site = site_map()
    subjects = [Subject(k, site) for k in SUBJECTS]
    changed, total = 0, 0
    for s in subjects:
        changed += write('%s/index.html' % s.key, subject_page(s, v))
        total += 1
        ids = collections.OrderedDict()
        for u in s.units:
            if not u.items:
                print('  skipped %s %s: no questions' % (s.key, u.short))
                continue
            changed += write('%s/%s.html' % (s.key, u.slug), unit_page(u, v))
            ids[u.slug] = spec_ids(u)
            total += 1
        changed += write('data/specids-%s.json' % s.key, json.dumps(ids, ensure_ascii=False, separators=(',', ':')) + '\n')

    home = io.open('index.html', encoding='utf-8', newline='').read()
    nl = '\r\n' if '\r\n' in home else '\n'
    block = nl.join(home_units(subjects))
    new = re.sub(r'[ \t]*<!-- units:start.*?<!-- units:end -->', lambda m: block, home, flags=re.S)
    if new != home:
        io.open('index.html', 'w', encoding='utf-8', newline='').write(new)
        changed += 1
    print('%d subject and unit pages, %d files changed' % (total, changed))


if __name__ == '__main__':
    main()
