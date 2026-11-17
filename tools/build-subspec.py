"""Sub concepts under the Maths spec points, for the question bank's tree.

    python tools/build-subspec.py

Each Maths spec point covers several techniques (one integration point can hold substitution, by
parts and areas between curves). tools/subspec/maths-<unit>.json splits the spec points of one unit
into sub concepts and files every question of that unit under one or more of them:

    {"unit": "P1",
     "points": {"P1.4.3": [["a", "Gradient of a curve at a point", "<what it covers>"], ...]},
     "items": {"WMA11_Jan2020-Q3-a": ["a"], ...}}

A sub concept's code is its spec point's code and its letter (P1.4.3b), so ?code=P1.4.3b in the
bank's address opens it. The items were filed by reading each question picture and its mark scheme.
This writes data/subspec-maths.json, read by js/topicbank.js:

    {"P1.4.3": [["a", "Gradient of a curve at a point", "<item id> <item id> ..."], ...], ...}

and lists the bank's questions (data/maths.json, data/ai-maths.json) under a split spec point that no
source files yet: they show under "Other questions" in the bank until they are filed. Run it after
editing a source file, and after new questions are added to the bank.
"""
import glob
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
ORDER = ['P1', 'P2', 'P3', 'P4', 'FP1', 'FP2', 'FP3', 'M1', 'M2', 'M3', 'S1', 'S2', 'S3', 'D1']


def code_key(code):
    m = re.match(r'([A-Z]+\d)\.(\d+)\.(\d+)$', code)
    return (ORDER.index(m.group(1)) if m and m.group(1) in ORDER else 99,
            int(m.group(2)) if m else 0, int(m.group(3)) if m else 0, code)


def main():
    bank = json.load(io.open('data/maths.json', encoding='utf-8'))['items']
    bank += json.load(io.open('data/ai-maths.json', encoding='utf-8'))['items']
    topic = {it['id']: it.get('topic') for it in bank}
    points = {}
    filed = {}
    problems = 0
    for path in sorted(glob.glob('tools/subspec/maths-*.json')):
        src = json.load(io.open(path, encoding='utf-8'))
        for code, subs in src['points'].items():
            letters = [s[0] for s in subs]
            if len(set(letters)) != len(letters):
                print('%s: %s repeats a letter' % (path, code)); problems += 1
            points[code] = subs
        for iid, letters in src.get('items', {}).items():
            code = topic.get(iid)
            if code is None:
                print('%s: %s is not in the bank' % (path, iid)); problems += 1
                continue
            known = [s[0] for s in points.get(code, [])]
            bad = [x for x in letters if x not in known]
            if bad or not letters:
                print('%s: %s (%s) has %s' % (path, iid, code, 'no sub concept' if not letters else 'unknown ' + ','.join(bad)))
                problems += 1
            filed[iid] = [x for x in letters if x in known]
    out = {}
    for code in sorted(points, key=code_key):
        rows = []
        for letter, name, *_ in points[code]:
            ids = [it['id'] for it in bank if it.get('topic') == code and letter in filed.get(it['id'], [])]
            rows.append([letter, name, ' '.join(ids)])
        out[code] = rows
    loose = [it['id'] for it in bank if it.get('topic') in points and not filed.get(it['id'])]
    for iid in loose:
        print('not filed yet: %s (%s)' % (iid, topic[iid]))
    dest = 'data/subspec-maths.json'
    io.open(dest, 'w', encoding='utf-8', newline='\n').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print('%d spec points split into %d sub concepts, %d questions filed, %d not filed, %d problems -> %s' % (
        len(out), sum(len(v) for v in out.values()), len(filed), len(loose), problems, dest))
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
