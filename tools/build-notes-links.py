"""Writes data/notes-links-<subject>.json: how many bank questions each spec point has, for the
"41 questions" links beside the spec point headings on the notes pages (js/script.js).

The bank itself (data/<subject>.json, data/ai-<subject>.json) is several MB, so a notes page reads
this small file instead. Run it after the bank or the AI practice questions change:

    python tools/build-notes-links.py            every subject with notes
    python tools/build-notes-links.py physics    one subject

The file holds
    codes: {"S7": [past-paper questions, AI practice questions], ...}, keyed by the bank's own
           spec code (it.topic), the code questions?s=<subject>&code=<code> opens;
    cp:    {"CP1": "S11", ...}, the spec point each core practical is (from the spec text), so the
           practical-skills pages' "CP1" headings link to it too.
A notes heading's badge becomes a bank code in js/script.js: physics "7" -> "S7", chemistry
"3.5" -> "C3.5", biology "1.4" -> "B1.4", "CP1" through cp; a maths heading carries its code
(data-code="P1.1.1", tools/build-maths-notes.py).
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
SUBJECTS = ['physics', 'chemistry', 'biology', 'maths']


def items(path):
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding='utf-8')).get('items', [])


def counted(it):
    # The bank leaves out physics questions on the old specification (js/topicbank.js init).
    return it.get('topic') and (it.get('path') or [''])[0] != 'Off current spec'


def build(subject):
    bank = json.loads((DATA / f'{subject}.json').read_text(encoding='utf-8'))
    past = Counter(it['topic'] for it in bank.get('items', []) if counted(it))
    ai = Counter(it['topic'] for it in items(DATA / f'ai-{subject}.json') if counted(it))
    codes = {}
    for code in sorted(set(past) | set(ai), key=lambda c: [int(n) if n.isdigit() else n for n in re.split(r'(\d+)', c)]):
        codes[code] = [past.get(code, 0), ai.get(code, 0)]

    # Core practicals: the spec text of the point opens "CORE PRACTICAL 1 ..." (one says "PRACTIAL",
    # two say "CORE PRACTICALS 9a and 9b"). Physics taxonomy codes are U<unit>.<n>; the bank's are S<n>.
    cp = {}
    for t in bank.get('taxonomy', []):
        m = re.match(r'\s*CORE\s+PRACTI\w*\s+(\d+)', t.get('text', ''), re.I)
        if not m:
            continue
        code = t['code']
        if subject == 'physics':
            code = 'S' + code.split('.')[-1]
        cp.setdefault('CP' + m.group(1), code)

    out = DATA / f'notes-links-{subject}.json'
    out.write_text(json.dumps({'codes': codes, 'cp': cp}, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{out.relative_to(ROOT)}: {len(codes)} spec codes, {len(cp)} core practicals, '
          f'{sum(past.values())} past-paper + {sum(ai.values())} AI questions')


if __name__ == '__main__':
    for s in (sys.argv[1:] or SUBJECTS):
        build(s)
