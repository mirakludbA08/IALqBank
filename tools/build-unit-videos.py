"""Write data/unit-videos.json: the long unit videos (every spec point of a unit as a chapter).

    python tools/build-unit-videos.py <explainers folder>            # only units whose files are on R2
    python tools/build-unit-videos.py <explainers folder> --local    # every unit made (local preview)

<explainers folder> is the video maker's folder. Its split_unit.py leaves, for each finished unit,
units/<key>/site.json (the files and the chapters) and the files themselves in out/: unit-chem4-1.mp4 ...
(a topic each, at most 280 MiB, as wrangler cannot upload more than 300 MiB), each file's cover
unit-chem4-1.jpg and every chapter's cover unit-chem4-11.1.jpg (its chapter card). A unit counts as live
once every one of its files is in out/.r2-uploaded.tsv (tools/upload-explainers-r2.sh writes it; the
chapter covers go up with tools/upload-unit-covers-r2.sh); --local takes every unit whose files exist.

The page videos.html (js/videos.js) plays a unit and lists its chapters; js/script.js shows each chapter
under its spec point heading on the notes pages, starting at that chapter. Each file carries a version,
its size in base 36, which goes on its address and its covers' as ?v=, so a remade file is a new address
Cloudflare has not cached.

    {"base": "explainer/", "units": [{"key": "chem-4", "subject": "chemistry", "unit": "Unit 4",
      "name": "Rates, Equilibria and Further Organic Chemistry",
      "files": [["unit-chem4-1", 3419.95, "3lkx3r"], ...],          name, seconds, version
      "chapters": [["11.1", "Key terms in kinetics", "Topic 11: Kinetics",
                    "notes/chemistry/11-kinetics", "sp-11-1", 0, 27.98, 374.6, 27.98, "unit-chem4-11.1"], ...]}]}
                    code, title, topic, page, heading id, file, start, end (in the file), at (in the unit), cover
"""
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDER = {'physics': 0, 'chemistry': 1, 'biology': 2, 'maths': 3}
# Maths units in the site's own order (maths/index.html), not alphabetical.
MATHS = ['P1', 'P2', 'P3', 'P4', 'FP1', 'FP2', 'M1', 'M2', 'S1', 'S2', 'D1']


def unit_rank(unit):
    code = unit.split()[-1]
    return (MATHS.index(code) if code in MATHS else len(MATHS), unit)


def base36(n):
    digits = '0123456789abcdefghijklmnopqrstuvwxyz'
    s = ''
    while True:
        n, r = divmod(n, 36)
        s = digits[r] + s
        if not n:
            return s


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    local = '--local' in sys.argv
    if not args:
        sys.exit(__doc__)
    src = args[0]
    out = os.path.join(src, 'out')
    uploaded = {}
    log = os.path.join(out, '.r2-uploaded.tsv')
    if os.path.exists(log):
        for line in open(log, encoding='utf-8'):
            if line.strip():
                pid, size = line.rstrip('\n').split('\t')[:2]
                uploaded[pid] = int(size)

    units = []
    for path in sorted(glob.glob(os.path.join(src, 'units', '*', 'site.json'))):
        u = json.load(open(path, encoding='utf-8'))
        files = []
        for f in u['files']:
            mp4 = os.path.join(out, f['name'] + '.mp4')
            size = os.path.getsize(mp4) if os.path.exists(mp4) else 0
            if not (size and (local or uploaded.get(f['name']) == size)):
                files = None
                break
            files.append([f['name'], f['secs'], base36(size)])
        if not files:
            print(f"{u['key']}: not every file is {'made' if local else 'uploaded'}, left out")
            continue
        units.append({'key': u['key'], 'subject': u['subject'], 'unit': u['unit'], 'name': u['name'], 'files': files,
                      'chapters': [[c['code'], c['title'], c['topic'], c.get('page', ''), c.get('anchor', ''),
                                    c['file'], c['start'], c['end'], c['at'], c['cover']] for c in u['chapters']]})
    units.sort(key=lambda u: (ORDER.get(u['subject'], 9), unit_rank(u['unit'])))

    data = {'_': 'Built by tools/build-unit-videos.py. files: [name, seconds, version]; chapters: [code, title, topic, '
                 'page, heading id, file, start, end, at (in the whole unit), cover].',
            'base': 'explainer/', 'units': units}
    dest = os.path.join(ROOT, 'data', 'unit-videos.json')
    with open(dest, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{dest}: {len(units)} units ({", ".join(u["key"] for u in units) or "none"})'
          + (' (local preview)' if local else ' (uploaded to R2)'))


if __name__ == '__main__':
    main()
