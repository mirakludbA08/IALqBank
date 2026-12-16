"""Tidies the question bank's pictures so a question reads as printed text, not as a cut from a paper.

tools/clean-question-images.py already took away the page frame. What is still left in many
pictures, and goes here:

  * the grey "DO NOT WRITE IN THIS MARGIN" strip down one side, and the barcode (Cambridge papers);
  * lines that belong to the paper, not the question: "SECTION B", "Answer ALL questions", the
    multiple choice instructions, "TOTAL FOR SECTION", "Turn over", the copyright footer, "BLANK
    PAGE", "Question 5 continued";
  * "(Total for Question 6 = 11 marks)" under a picture that is only one part of question 6 (it is
    kept under a whole question, and the marks beside each part are always kept);
  * a line of text cut in half by the bottom edge, a rule left from the line between two questions,
    stray specks;
  * tall empty gaps (the rest of a page before the question carries on overleaf);
  * uneven edges: every picture ends up 760 wide with the question number 20 pixels from the left
    and the same white above and below.

It also finds the photographs in each picture (data/qphotos-<subject>.json: id -> boxes as
fractions of the picture), so the site can turn a picture light-on-dark in dark mode and leave
its photographs alone.

The text is read with RapidOCR (pip install rapidocr_onnxruntime), only to find those lines.

    python -I tools/tidy-question-images.py physics                     every Physics picture, in place
    python -I tools/tidy-question-images.py cs --only CS9618_13_Jun2025  only ids starting with this
    python -I tools/tidy-question-images.py maths --part 0/4            every fourth picture
    python -I tools/tidy-question-images.py biology --out D:/tmp/x      write there instead (a trial)
    python -I tools/tidy-question-images.py physics --photos-only       only rebuild data/qphotos-physics.json
    python -I tools/tidy-question-images.py it --no-read                 no text reading (below)

--no-read is for pictures cut from a paper's own text (Cambridge IT: tools/pipeline/process_papers.py
leaves out the footers, margin strips and barcodes as it cuts). Nothing is read, so no line is
taken out for what it says and no band at an edge is taken for a cut line: only gaps, specks, rules
and the edges are done. It is quick: no text reader runs.

Afterwards: python -I tools/find-answer-lines.py <subject>, and rebuild the prebuilt topic PDFs.
"""
import json
import os
import re
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTRA = os.environ.get('IALQ_EXTRA') or os.path.join(os.path.dirname(ROOT), 'ialprep-bank')
EXTRA_ONLY = ('it', 'cs')
WIDTH = 760
PAD_X = 20
PAD_Y = 14
MAX_GAP = 56        # an empty gap taller than this ...
GAP = 36            # ... is closed up to this
QUALITY = 72

# Lines that are the paper's, never the question's. Matched on the text with its spaces taken out.
PAPER_LINES = re.compile('|'.join([
    r'^section[a-e]$', r'answerall(the)?questions', r'^forquestions\d', r'selectoneanswerfromatod',
    r'changeyourmind', r'markyournewanswerwithacross', r'mustbeansweredwithacross',
    r'youshouldaimtospend', r'totalforsection', r'totalforpaper', r'^endof(section|paper|questions)',
    r'turnover', r'ucles\d{4}', r'^blankpage$', r'^question\d+continued', r'^\(?question\d+continued',
    r'^leaveblank$', r'donotwrite', r'writeinthis', r'thismarg', r'^\d{4}/\d{2}/[a-z]/[a-z]/\d{2}',
    r'^\*?p\d{5}[a-z]?a?\d{3,}', r'writeyouranswersinthespaces', r'^pmt$',
]))
# (The reader sometimes returns only the end of the line, "11 marks)": the whole row goes.)
TOTAL_LINE = re.compile(r'totalforquestion|^\(?totalfor|forquestion\d+=|^\(?total\d+marks?\)?$|^=?\d+marks?\)$')


def subject_root(s):
    return EXTRA if s in EXTRA_ONLY else ROOT


_ocr = None
THREADS = 0      # --threads N: threads the text reader uses in this process (0 = its own choice)
DET_MIN = 0      # --det-min N: the reader enlarges a picture until its shorter side is N (0 = its own 736)
NO_READ = False  # --no-read: the text is not read


def read_lines(rgb):
    """[(x0, y0, x1, y1, text without spaces in lower case, how sure 0-1)] for each line of text."""
    global _ocr
    if NO_READ:
        return []
    if _ocr is None:
        from rapidocr_onnxruntime import RapidOCR
        # Several processes side by side each want one thread: the reader's own choice (every core)
        # makes them fight, and is slower than one thread even on its own.
        kw = {}
        if THREADS:
            kw.update(intra_op_num_threads=THREADS, inter_op_num_threads=1)
        if DET_MIN:
            kw.update(det_limit_side_len=DET_MIN)
        _ocr = RapidOCR(**kw)
    res, _ = _ocr(rgb)
    out = []
    for box, text, score in res or []:
        xs = [p[0] for p in box]
        ys = [p[1] for p in box]
        out.append((int(min(xs)), int(min(ys)), int(max(xs)) + 1, int(max(ys)) + 1,
                    re.sub(r'\s+', '', text).lower(), float(score)))
    return out


def bands(ink_rows):
    """Runs of rows that have ink: [(top, bottom)] with bottom exclusive."""
    out, start = [], None
    for y, v in enumerate(ink_rows):
        if v and start is None:
            start = y
        elif not v and start is not None:
            out.append((start, y))
            start = None
    if start is not None:
        out.append((start, len(ink_rows)))
    return out


def tidy(im, whole_question):
    """The tidied picture (RGB, 760 wide) and what was done, as a list of words."""
    rgb = np.asarray(im.convert('RGB')).copy()
    did = []
    h, w = rgb.shape[:2]
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.int16)

    # 1. A grey strip down either edge (Cambridge's "DO NOT WRITE IN THIS MARGIN").
    edge = max(12, int(w * 0.065))
    cov = (g < 246).mean(axis=0)
    for side in ('left', 'right'):
        cols = range(0, edge) if side == 'left' else range(w - 1, w - 1 - edge, -1)
        run = [x for x in cols if cov[x] > 0.3]
        if len(run) >= 8:
            inner = max(run) + 3 if side == 'left' else min(run) - 3
            if side == 'left':
                rgb[:, :max(0, inner)] = 255
            else:
                rgb[:, max(0, inner):] = 255
            did.append('strip-' + side)
    if did:
        g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.int16)

    # 2. The paper's own lines, found by reading the text.
    lines = read_lines(rgb)
    drop, keep = [], []
    for ln in lines:
        t = ln[4]
        if PAPER_LINES.search(t) or (TOTAL_LINE.search(t) and not whole_question):
            drop.append(ln)
        else:
            keep.append(ln)
    for (x0, y0, x1, y1, t, _s) in drop:
        tall = (y1 - y0) > 2.5 * (x1 - x0)          # text running up the page: only its own box
        shared = any(min(y1, k[3]) - max(y0, k[1]) > 0.4 * (y1 - y0) for k in keep)
        if tall or shared:
            rgb[max(0, y0 - 2):y1 + 2, max(0, x0 - 6):x1 + 6] = 255
        else:
            rgb[max(0, y0 - 3):y1 + 3, :] = 255
        did.append('line:' + t[:18])
    if drop:
        g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.int16)

    # 3. Row by row: barcodes, rules between questions, specks, lines cut by an edge.
    ink = g < 215

    def readable(a, b):
        """True if a line of text that was read with confidence lies in rows a..b: it is whole."""
        return any(k[5] >= 0.85 and len(k[4]) >= 2 and min(b, k[3]) - max(a, k[1]) > 0.5 * (b - a) for k in keep)

    def sliced(a, b, bottom):
        """True if the edge cuts through the band: the row at the edge is as full of ink as the middle."""
        per_row = ink[a:b].sum(axis=1)
        return (per_row[-1] if bottom else per_row[0]) > 0.35 * per_row.max()
    for _ in range(3):
        rows = ink.sum(axis=1) >= 1
        bs = bands(rows)
        changed = False
        for i, (a, b) in enumerate(bs):
            part = ink[a:b]
            xs = np.where(part.any(axis=0))[0]
            if not len(xs):
                continue
            span, height = xs[-1] - xs[0] + 1, b - a
            # A barcode: many thin bars, each one dark from the top of the band to the bottom
            # (a dotted answer line has as many dots but is only a pixel or two tall). A fifth of
            # its columns or more are solid bars; a short line of text has as many flips between
            # its letters but next to no column that is dark all the way down, and must stay.
            dark = (g[a:b, xs[0]:xs[-1] + 1] < 110).mean(axis=0)
            bars = ((dark > 0.8) | (dark < 0.2)).mean()
            flips = (np.diff((dark > 0.5).astype(np.int8)) != 0).sum()
            first, last = i == 0, i == len(bs) - 1
            why = None
            if 7 <= height <= 34 and flips > 40 and bars > 0.85 and (dark > 0.8).mean() > 0.1:
                why = 'barcode'
            elif height <= 4 and span <= 5:
                why = 'speck'
            elif height <= 4 and (first or last) and span > 0.5 * w and (g[a:b, xs[0]:xs[-1] + 1] < 150).any(axis=0).mean() > 0.9:
                why = 'rule'
            elif NO_READ:
                pass          # with nothing read, a band at the edge cannot be told from a cut line
            elif last and b >= h - 1 and height < 30 and len(bs) > 1 and sliced(a, b, True) and not readable(a, b):
                why = 'cut-bottom'
            elif first and a <= 0 and height < 11 and len(bs) > 1 and sliced(a, b, False) and not readable(a, b):
                why = 'cut-top'
            if why:
                rgb[a:b] = 255
                ink[a:b] = False
                did.append(why)
                changed = True
        if not changed:
            break

    # 4. Close up tall empty gaps and trim the white round the edge.
    rows = ink.sum(axis=1) >= 1
    bs = bands(rows)
    if not bs:
        return None, did
    cols = np.where(ink.sum(axis=0) >= 2)[0]
    if not len(cols):
        cols = np.where(ink.any(axis=0))[0]
    x0, x1 = int(cols[0]), int(cols[-1]) + 1
    pieces, prev = [], None
    for (a, b) in bs:
        if prev is not None:
            gap = a - prev
            if gap > MAX_GAP:
                did.append('gap')
                gap = GAP
            pieces.append(np.full((gap, x1 - x0, 3), 255, np.uint8))
        pieces.append(rgb[a:b, x0:x1])
        prev = b
    body = np.concatenate(pieces, axis=0)
    room = WIDTH - PAD_X - 8
    if body.shape[1] > room:                       # wider than the page: shrink it a little
        nh = max(1, round(body.shape[0] * room / body.shape[1]))
        body = cv2.resize(body, (room, nh), interpolation=cv2.INTER_AREA)
    out = np.full((body.shape[0] + 2 * PAD_Y, WIDTH, 3), 255, np.uint8)
    out[PAD_Y:PAD_Y + body.shape[0], PAD_X:PAD_X + body.shape[1]] = body
    return Image.fromarray(out), did


def photo_boxes(im):
    """Photographs (continuous tone, not line drawings) as [x, y, w, h] fractions of the picture."""
    g = np.asarray(im.convert('L')).astype(np.float32)
    h, w = g.shape
    bs = 8
    hh, ww = h // bs, w // bs
    if hh < 6 or ww < 6:
        return []
    blocks = (g[:hh * bs, :ww * bs] < 205).reshape(hh, bs, ww, bs).mean(axis=(1, 3))
    mask = (blocks > 0.85).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, _lab, stats, _c = cv2.connectedComponentsWithStats(mask, connectivity=8)
    out = []
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        if bw * bs < 48 or bh * bs < 48 or area < 0.5 * bw * bh:
            continue
        patch = g[y * bs:(y + bh) * bs, x * bs:(x + bw) * bs]
        # A photograph is a filled rectangle with many shades in it. A shaded region under a curve
        # is not a rectangle, and an even grey fill (a bar, a block in a diagram) has one shade.
        shades = (np.histogram(patch, bins=8, range=(0, 256))[0] / patch.size > 0.04).sum()
        if area < 0.85 * bw * bh or patch.std() < 22 or shades < 5:
            continue
        out.append([round(float(max(0, x * bs - 2)) / w, 4), round(float(max(0, y * bs - 2)) / h, 4),
                    round(float(min(w, bw * bs + 4)) / w, 4), round(float(min(h, bh * bs + 4)) / h, 4)])
    return out


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    subject = args[0]
    opt = lambda name: args[args.index(name) + 1] if name in args else None
    only, part, out_dir = opt('--only'), opt('--part'), opt('--out')
    photos_only = '--photos-only' in args
    global THREADS, DET_MIN, NO_READ
    NO_READ = '--no-read' in args
    THREADS = int(opt('--threads') or 0)
    DET_MIN = int(opt('--det-min') or 0)
    if THREADS:
        cv2.setNumThreads(THREADS)
    state_dir = opt('--state')
    # (the folder its picture is under, the question): the site's own bank and, for the Edexcel
    # subjects, the newer papers kept in the extra bank as well.
    items = []
    for base in ([EXTRA] if subject in EXTRA_ONLY else [ROOT, EXTRA]):
        p = os.path.join(base, 'data', subject + '.json')
        if os.path.exists(p):
            items += [(base, it) for it in json.load(open(p, encoding='utf-8')).get('items', [])
                      if it.get('img') and not it.get('pred')]
    if only:
        items = [x for x in items if any(x[1]['id'].startswith(p) for p in only.split(','))]
    if part:
        i, n = (int(v) for v in part.split('/'))
        items = [x for k, x in enumerate(items) if k % n == i]
    # --state <folder>: the ids already tidied are kept there, so a run that was stopped carries on.
    done, state_file = set(), None
    if state_dir and not photos_only:
        os.makedirs(state_dir, exist_ok=True)
        for f in os.listdir(state_dir):
            if f.startswith(subject + '.') and f.endswith('.done'):
                done.update(open(os.path.join(state_dir, f), encoding='utf-8').read().split())
        state_file = open(os.path.join(state_dir, '%s.%s.done' % (subject, (part or 'all').replace('/', 'of'))), 'a', encoding='utf-8')
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    photos, changed = {}, 0
    for k, (base, it) in enumerate(items):
        src = os.path.join(base, it['img'].replace('/', os.sep))
        if not os.path.exists(src) or it['id'] in done:
            continue
        im = Image.open(src)
        im.load()
        if not photos_only:
            new, did = tidy(im, it.get('part') in (None, ''))
            if new is None:
                print('  %s: nothing left, kept as it was' % it['id'])
            else:
                dst = os.path.join(out_dir, os.path.basename(src)) if out_dir else src
                if did or new.size != im.size or out_dir:
                    # Written beside it and swapped in, so a run that is stopped leaves no half file.
                    new.save(dst + '.part', 'WEBP', quality=QUALITY, method=6)
                    os.replace(dst + '.part', dst)
                    changed += 1
                im = new
            if did and (out_dir or '--verbose' in args):
                print('  %s: %s' % (it['id'], ', '.join(sorted(set(did)))))
        if state_file:
            state_file.write(it['id'] + '\n')
            state_file.flush()
        boxes = photo_boxes(im)
        if boxes:
            photos[it['id']] = boxes
        if (k + 1) % 200 == 0:
            print('%s: %d of %d' % (subject, k + 1, len(items)), flush=True)
    name = 'qphotos-%s%s.json' % (subject, '.part%s' % part.replace('/', 'of') if part else '')
    dest = os.path.join(out_dir or os.path.join(ROOT, 'data'), name)
    # The list of photographs is written by a --photos-only run over the whole subject (or a trial).
    wrote = photos_only and not only and not part or bool(out_dir)
    if wrote:
        json.dump(photos, open(dest, 'w', encoding='utf-8'), separators=(',', ':'))
    print('%s: %d pictures, %d written, %d with photographs%s' % (
        subject, len(items), changed, len(photos), ' -> ' + dest if wrote else ''))


if __name__ == '__main__':
    main()
