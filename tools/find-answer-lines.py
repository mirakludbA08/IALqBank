"""Find the question pictures that already have Pearson's own answer lines.

Many past-paper questions are printed with dotted lines to write the answer on. The question bank
(js/topicbank.js) lets a student write straight onto those pictures (js/ink.js IALQB_INK.paper)
instead of under them, so it needs to know which pictures have them. This scans
img/<subject>/<id>.webp and writes data/answerlines-<subject>.json, a JSON array of item ids.

It is cautious: a picture counts only if it has at least two long dotted lines (each at least
MIN_SPAN of the picture's width), thin (white just above and below), made of small dots. Solid
lines (tables, graph grids, axes) and dashed diagram lines are left out, and so is a picture whose
only line is a short one such as "Answer ........".

Run it with an interpreter that has Pillow and numpy, isolated:
    python -I tools/find-answer-lines.py physics [chemistry ...]
    python -I tools/find-answer-lines.py physics --sheet D:/tmp/spot   (also draws spot-check sheets)
"""
import json
import os
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SUBJECTS = ('physics', 'chemistry', 'biology', 'maths', 'it', 'cs')
# IT and Computer Science are kept in the extra bank: their data and pictures are read from that
# folder (IALQ_EXTRA, or "ialprep-bank" beside the repo); the list is still written to data/ here.
EXTRA_ONLY = ('it', 'cs')
EXTRA = Path(os.environ.get('IALQ_EXTRA') or ROOT.parent / 'ialprep-bank')


def src(subject):
    return EXTRA if subject in EXTRA_ONLY else ROOT

INK = 226          # a pixel darker than this is ink (the dots are light grey, about 130-220)
MAX_GAP = 6        # the widest gap between two dots of one line, in pixels
MIN_SPAN = 0.55    # a long line spans at least this much of the picture's width
MIN_LINES = 2      # long lines a picture needs to count
FILL = (0.2, 0.8)  # the part of a dotted line's length that is ink (solid lines are above this)
MAX_DOT = 4        # the median length of a dot, in pixels (dashes in diagrams are longer)
CLEAR = 0.06       # the most ink allowed 3 px above and below the line, over its length


def runs(mask, min_span):
    """Stretches of a row at least min_span long, joined across gaps of up to MAX_GAP:
    (start, end, ink pixels, median dot length)."""
    xs = np.flatnonzero(mask)
    if len(xs) < 2:
        return []
    gaps = np.diff(xs)
    cuts = np.flatnonzero(gaps > MAX_GAP + 1)
    starts = np.concatenate(([0], cuts + 1))
    ends = np.concatenate((cuts, [len(xs) - 1]))
    out = []
    for s, e in zip(starts, ends):
        if xs[e] - xs[s] + 1 < min_span:
            continue
        # Dots: unbroken stretches of ink inside the run.
        part = xs[s:e + 1]
        breaks = np.flatnonzero(np.diff(part) != 1)
        lengths = np.diff(np.concatenate(([-1], breaks, [len(part) - 1])))
        out.append((int(xs[s]), int(xs[e]), int(e - s + 1), float(np.median(lengths))))
    return out


def find_lines(gray):
    """The long dotted lines of a picture: a list of (y, x0, x1)."""
    h, w = gray.shape
    ink = gray < INK
    found = []
    for y in range(3, h - 4):
        # A line can be anti-aliased over two rows: look at this row and the next together.
        row = ink[y] | ink[y + 1]
        if row.sum() < MIN_SPAN * w * FILL[0]:
            continue
        for x0, x1, count, dot in runs(row, MIN_SPAN * w):
            fill = count / (x1 - x0 + 1)
            if not FILL[0] <= fill <= FILL[1]:
                continue
            if dot > MAX_DOT:
                continue
            above = ink[y - 3, x0:x1 + 1].mean()
            below = ink[y + 4, x0:x1 + 1].mean()
            if above > CLEAR or below > CLEAR:
                continue
            found.append((y, int(x0), int(x1)))
    # One line can show in two neighbouring rows: keep the first.
    lines = []
    for ln in found:
        if lines and ln[0] - lines[-1][0] <= 2:
            continue
        lines.append(ln)
    return lines


def scan(subject):
    data = json.loads((src(subject) / 'data' / (subject + '.json')).read_text(encoding='utf-8'))
    hits = {}
    for it in data['items']:
        rel = it.get('img')
        if not rel:
            continue
        path = src(subject) / rel
        if not path.exists():
            continue
        gray = np.asarray(Image.open(path).convert('L'))
        lines = find_lines(gray)
        if len(lines) >= MIN_LINES:
            hits[it['id']] = lines
    return data, hits


def sheet(subject, data, hits, out_dir, n=20):
    """Two spot-check sheets: n pictures said to have lines (lines marked red), n said not to."""
    out_dir.mkdir(parents=True, exist_ok=True)
    rnd = random.Random(7)
    with_img = [it for it in data['items'] if it.get('img') and (src(subject) / it['img']).exists()]
    yes = rnd.sample([it for it in with_img if it['id'] in hits], min(n, len(hits)))
    no = rnd.sample([it for it in with_img if it['id'] not in hits], min(n, len(with_img) - len(hits)))
    for name, group in (('yes', yes), ('no', no)):
        tiles = []
        for it in group:
            im = Image.open(src(subject) / it['img']).convert('RGB')
            d = ImageDraw.Draw(im)
            for y, x0, x1 in hits.get(it['id'], []):
                d.line([(x0, y + 1), (x1, y + 1)], fill=(230, 0, 0), width=3)
            d.text((4, 4), it['id'], fill=(0, 120, 0))
            im.thumbnail((380, 520))
            tiles.append(im)
        if not tiles:
            continue
        cols = 5
        rows = (len(tiles) + cols - 1) // cols
        page = Image.new('RGB', (cols * 384, rows * 524), (90, 90, 90))
        for i, t in enumerate(tiles):
            page.paste(t, ((i % cols) * 384 + 2, (i // cols) * 524 + 2))
        page.save(out_dir / ('%s-%s.png' % (subject, name)))


def main(argv):
    subjects = [a for a in argv if a in SUBJECTS]
    sheet_dir = None
    if '--sheet' in argv:
        sheet_dir = Path(argv[argv.index('--sheet') + 1])
    if not subjects:
        print(__doc__)
        return 1
    for subject in subjects:
        data, hits = scan(subject)
        ids = sorted(hits)
        out = ROOT / 'data' / ('answerlines-%s.json' % subject)
        out.write_text(json.dumps(ids, separators=(',', ':')) + '\n', encoding='utf-8')
        total = sum(1 for it in data['items'] if it.get('img'))
        print('%s: %d of %d pictures have answer lines -> %s' % (subject, len(ids), total, out.relative_to(ROOT)))
        if sheet_dir:
            sheet(subject, data, hits, sheet_dir)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
