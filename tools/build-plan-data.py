"""Write data/plan-<subject>.json: what the study planner (planner.html, js/plan.js) needs to know
about each unit, small enough to fetch on any page.

For each unit: its exam code, its key in the question bank (?unit=), its page, how many of its own
past papers the bank holds, and its topics and spec points in specification order. For each spec
point: its code, readable name and notes section (data/specnames-<subject>.json), how many past-
paper questions and marks are filed under it, in how many of the unit's own papers it was examined,
how many AI practice questions it has, and the ids of its past-paper questions (so the planner can
count which are marked done) and of its AI practice questions ("ai", to count how many are
left, as the question bank shows both). The past-paper ids drop the unit's own "<code>_" prefix to save space; js/plan.js
puts it back on any id that does not start with "W".

    { "s": "physics", "units": [ { "key": "1", "code": "WPH11", "name": "Mechanics and Materials",
        "page": "physics/unit-1", "papers": 22, "topics": [ { "n": "Mechanics", "pts": [
          { "c": "S4", "n": "Scalars and vectors", "notes": "pages/Motion#sp-4", "q": 25, "mk": 32,
            "y": 9, "a": 3, "ids": "Jan2019-Q1 Jan2019-Q6 ..." } ] } ] } ] }

"papers" and "y" count the unit's main papers only (not Pearson's regional "A" papers, which often
repeat the main paper). Run from the repository root after the question bank changes:

    python tools/build-plan-data.py
"""
import collections
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

PREFIX = {'physics': 'WPH1', 'chemistry': 'WCH1', 'biology': 'WBI1', 'it': '9626/', 'it-edexcel': 'WIT1', 'cs': '9618/'}
# IT and Computer Science: their questions are in the extra bank (IALQ_EXTRA, or ialprep-bank beside
# the repository), they have no AI practice questions or unit pages, and the planner is told how
# long each paper is ("dur", minutes) because a student may give the exam date themselves.
# Both are Cambridge's: the units are Papers 1 to 4 (9618 and 9626), and a paper's questions come
# from every variant (11, 12, 13; for Computer Science the old syllabus 9608 too), so ids are kept whole.
# The times are the current syllabuses': IT's theory papers are 1 h 45 min, its practicals 2 h 30 min.
EXTRA = os.environ.get('IALQ_EXTRA') or os.path.join(os.path.dirname(ROOT), 'ialprep-bank')
EXTRA_SUBJECTS = {
    'it': {'dur': {'1': 105, '2': 150, '3': 105, '4': 150}, 'word': 'Paper', 'pp': 'P'},
    'cs': {'dur': {'1': 90, '2': 120, '3': 90, '4': 150}, 'word': 'Paper', 'pp': 'P'},
    # Edexcel IT (WIT11 to WIT14): units, in the extra bank; 2 h written papers, 3 h onscreen ones.
    'it-edexcel': {'dur': {'1': 120, '2': 180, '3': 120, '4': 180}},
}
MATHS_CODES = {
    'P1': 'WMA11', 'P2': 'WMA12', 'P3': 'WMA13', 'P4': 'WMA14', 'FP1': 'WFM01', 'FP2': 'WFM02', 'FP3': 'WFM03',
    'M1': 'WME01', 'M2': 'WME02', 'M3': 'WME03', 'S1': 'WST01', 'S2': 'WST02', 'S3': 'WST03', 'D1': 'WDM11',
}
MATHS_ORDER = list(MATHS_CODES)
REGIONAL = re.compile(r'^W[A-Z]{2}\d{2}A_')


def natural(text):
    return [int(t) if t.isdigit() else t for t in re.split(r'(\d+)', text)]


def unit_of(subject, top):
    """'Unit 1 Mechanics and Materials' -> ('1', 'WPH11', 'Mechanics and Materials'); None for other rows."""
    m = re.match(r'^Unit (\w+) (.*)$', top)
    if not m:
        return None
    key, name = m.group(1), m.group(2)
    if subject == 'maths':
        if key not in MATHS_CODES:
            return None
        return key, MATHS_CODES[key], name
    return key, PREFIX[subject] + key, name


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def build(subject):
    extra = EXTRA_SUBJECTS.get(subject)
    if extra is not None:
        bank = load(os.path.join(EXTRA, 'data', '%s.json' % subject))['items']
        ai = []
    else:
        bank = load('data/%s.json' % subject)['items']
        ai = load('data/ai-%s.json' % subject)
        ai = ai['items'] if isinstance(ai, dict) else ai
    names = load('data/specnames-%s.json' % subject)
    # The unit pages' full names (the bank cuts some at 70 characters).
    sitemap = open('js/sitemap.js', encoding='utf-8').read()
    marks = {s: sitemap.find('\n  %s: {' % (s if s.isalpha() else "'%s'" % s))
             for s in ('physics', 'chemistry', 'biology', 'maths', 'it', 'it-edexcel', 'cs')}
    start = marks[subject]
    end = min([i for i in marks.values() if i > start] or [len(sitemap)])
    sitemap = sitemap[start:end]

    units = collections.OrderedDict()
    for it in bank:
        u = unit_of(subject, it['path'][0])
        if not u:
            continue
        key, code, name = u
        unit = units.setdefault(key, {'key': key, 'code': code, 'name': name, 'papers': set(), 'pts': collections.OrderedDict()})
        if subject == 'it':
            # A unit's own papers are the ones of its number (IT9626_11 is Paper 1, IT9626_02 Paper 2):
            # a theory paper's questions on spreadsheets are filed under Paper 2's topics.
            comp = it.get('unit', '').split('_')[-1]
            own = (comp[1] if comp[:1] == '0' else comp[:1]) == key
        else:
            own = subject == 'cs' or (it.get('unit') == code and not REGIONAL.match(it.get('paper', '')))
        if own:
            unit['papers'].add(it['paper'])
        c = it.get('topic') or it['path'][2].split(' - ')[0]
        pt = unit['pts'].setdefault(c, {'c': c, 'topic': it['path'][1], 'path': ' > '.join(it['path']), 'q': 0, 'mk': 0,
                                        'papers': set(), 'a': 0, 'ids': [], 'ai': []})
        pt['q'] += 1
        pt['mk'] += int(it.get('marks') or 0)
        pt['ids'].append(it['id'])
        if own:
            pt['papers'].add(it['paper'])
    for it in ai:
        u = unit_of(subject, it['path'][0])
        if not u or u[0] not in units:
            continue
        pt = units[u[0]]['pts'].get(it.get('topic'))
        if pt:
            pt['a'] += 1
            pt['ai'].append(it['id'])

    out = []
    keys = list(units)
    keys.sort(key=lambda k: MATHS_ORDER.index(k) if subject == 'maths' else int(k))
    for key in keys:
        u = units[key]
        # Full unit names from js/sitemap.js where the bank's are cut short.
        m = re.search(r"\['" + re.escape(key) + r"', '([^']+)'", sitemap)
        name = m.group(1) if m else u['name']
        topics = collections.OrderedDict()
        for c in sorted(u['pts'], key=natural):
            p = u['pts'][c]
            info = names.get(p['path'])
            nice = info[1] if info and info[1] and info[1] != c else re.sub(r'^\S+\s+-\s+', '', p['path'].split(' > ')[-1])
            notes = info[2] if info else None
            prefix = u['code'] + '_'
            ids = ' '.join(i[len(prefix):] if i.startswith(prefix) else i for i in p['ids'])
            topics.setdefault(p['topic'], []).append({
                'c': c, 'n': nice, 'notes': notes, 'q': p['q'], 'mk': p['mk'],
                'y': len(p['papers']), 'a': p['a'], 'ids': ids, 'ai': ' '.join(p['ai']),
            })
        page = '%s/%s' % (subject, ('unit-' + key) if subject != 'maths' else key.lower())
        row = {
            'key': key, 'code': u['code'], 'name': name, 'page': page, 'papers': len(u['papers']),
            'topics': [{'n': re.sub(r'^(?:Topic|Section) \d+\s+', '', t), 'pts': pts} for t, pts in topics.items()],
        }
        if extra is not None:
            row['page'] = None           # no unit page: the planner links to the notes and the bank
            row['dur'] = extra['dur'].get(key, 90)
            if extra.get('word'):
                row['word'] = extra['word']
            if extra.get('pp'):
                row['pp'] = extra['pp'] + key   # its code on the past papers page
        out.append(row)
    return {'s': subject, 'units': out}


def main():
    for subject in (sys.argv[1:] or ['physics', 'chemistry', 'biology', 'maths', 'it', 'it-edexcel', 'cs']):
        data = build(subject)
        text = json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n'
        path = 'data/plan-%s.json' % subject
        old = open(path, encoding='utf-8').read() if os.path.exists(path) else None
        if old != text:
            with open(path, 'w', encoding='utf-8', newline='\n') as f:
                f.write(text)
        n = sum(len(t['pts']) for u in data['units'] for t in u['topics'])
        print('%s: %d units, %d spec points, %d KB%s' % (path, len(data['units']), n, len(text) // 1024, '' if old != text else ' (unchanged)'))


if __name__ == '__main__':
    main()
