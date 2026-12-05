"""Cleans the question bank's past-paper screenshots, so a question looks printed on the page
instead of pasted in: only what is inside the paper's answer frame is kept.

Each screenshot (made by tools/pipeline/process_papers.py) is one or more full-width strips of the
exam pages, one under the other. Around the question each page has its frame (a thin grey rounded
box), the "DO NOT WRITE IN THIS AREA" strips, crop marks, and a footer with the page number, the
barcode and the paper's code; older papers have a "Leave blank" column inside the frame instead of
the strips. This keeps, from each strip, just the inside of the frame (the question, its figures
and tables, its marks and the dotted lines to write on), drops everything else, and puts the
pieces back one under the other. A full-width rule left at the very top or bottom (the line between
two questions) goes too.

The frame is found by its colour: a mid grey (about 160 of 255) line a few pixels wide, running
down the page, with white either side of it, while the question's own text, tables and figures
are black. A screenshot where no frame is found (some papers have none, such as Decision
Mathematics with an answer book) is left as it is.

    python tools/clean-question-images.py physics                  every Physics question
    python tools/clean-question-images.py maths --only WMA11_Jan2019-Q1,WST01_Jun2014-Q2-b
    python tools/clean-question-images.py chemistry --dry          only count what would change
    python tools/clean-question-images.py maths --part 0/4         every fourth question (run 0/4 to 3/4 at once)
    python tools/clean-question-images.py physics --out <folder>   write the pictures there instead

It reads the full-size screenshots in the pipeline's bank (D:/IAL-drive-papers/bank/<subject>/
bank.json), so nothing is cut from an already-shrunk picture, and writes img/<subject>/<id>.webp
(at most 760 pixels wide, as tools/pipeline/export_site.py does). A question whose picture on the
site no longer matches its bank screenshot (changed by hand since) is cleaned from the site's own
picture instead. Rebuild the prebuilt topic PDFs afterwards (tools/notes/build-bank-pdfs.mjs).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BANK = r"D:\IAL-drive-papers\bank"
WIDTH = 760
QUALITY = 60


def frame_lines(g):
    """Thin grey vertical lines: a boolean array, True where a pixel is part of one."""
    h, w = g.shape
    grey = (g >= 105) & (g <= 195)
    core = grey.copy()
    core[:, :-1] |= grey[:, 1:]                     # the line is 2 to 4 pixels wide
    light = g > 212
    side = np.zeros_like(grey)
    side[:, 3:-5] = light[:, :-8] & light[:, 8:]    # white 3 pixels left and 5 right of x
    return core & side


def runs(col, min_len, gap=3):
    """(start, end) of the runs of True in a column at least min_len long, bridging small gaps."""
    idx = np.flatnonzero(col)
    if not len(idx):
        return []
    breaks = np.flatnonzero(np.diff(idx) > gap + 1)
    starts = idx[np.concatenate(([0], breaks + 1))]
    ends = idx[np.concatenate((breaks, [len(idx) - 1]))] + 1
    keep = ends - starts >= min_len
    return list(zip(starts[keep].tolist(), ends[keep].tolist()))


def zone_runs(lines, x0, x1, min_len):
    """Every long vertical run of line pixels between columns x0 and x1: [(x, top, bottom)]."""
    out = []
    for x in range(x0, x1):
        out.extend((x, a, b) for a, b in runs(lines[:, x], min_len))
    return out


def pick(h, found, leftmost):
    """For every row, the x of the line taken as the frame there (or -1) and its length. Of the
    lines at a row, only those nearly as long as the longest count (a table's or a figure's grey
    line is shorter than the frame, which runs down the whole page), and of those the outermost
    is the frame."""
    longest = np.zeros(h, dtype=int)
    for x, a, b in found:
        longest[a:b] = np.maximum(longest[a:b], b - a)
    pos = np.full(h, -1)
    size = np.zeros(h, dtype=int)
    # Painted so that the outermost line comes last and wins.
    for x, a, b in sorted(found, key=lambda r: -r[0] if leftmost else r[0]):
        ok = (b - a) >= 0.6 * longest[a:b]
        v = pos[a:b]
        v[ok] = x
        v = size[a:b]
        v[ok] = b - a
    return pos, size


def find_frame(g):
    """For every row, the x of the frame's left and right lines (or -1)."""
    h, w = g.shape
    lines = frame_lines(g)
    min_len = max(40, int(0.05 * w))
    left, _ = pick(h, zone_runs(lines, int(0.02 * w), int(0.3 * w), min_len), True)
    found = zone_runs(lines, int(0.6 * w), int(0.97 * w), min_len)
    right, size = pick(h, found, False)
    # Older papers have a "Leave blank" column inside the frame on the right: a second line as
    # long as the frame, a little way in from it. The question ends there.
    inner = right.copy()
    for x, a, b in sorted(found, key=lambda r: r[0]):
        gap = right[a:b] - x
        ok = (gap > 0.025 * w) & (gap < 0.08 * w) & ((b - a) >= 0.85 * size[a:b])
        v = inner[a:b]
        v[ok] = x
    return bridge(left, inner, w), bridge(inner, left, w)


def bridge(side, other, w):
    """One frame line with its short breaks filled in. Pearson's papers from 2025 print the frame's
    left line with a break about 3 mm long near the top of every page (140 to 149 pt down). The
    rows beside a break were taken as outside the frame and cut out of the picture, with whatever
    line of the question was there (an option, a table's heading row). A break is filled when the
    line carries on at the same place under it and the other side's line runs on beside it; between
    two pages both lines stop, so the pages are still cut apart. (In the break the line can also
    be missing or be another grey line further in, such as the edge of a table.)"""
    out = side.copy()
    h = len(side)
    longest = max(8, int(0.05 * w))
    for y in range(1, h):
        x = int(out[y - 1])
        if x < 0 or abs(int(side[y]) - x) <= 3:
            continue
        for e in range(y + 1, min(h, y + longest + 1)):
            if side[e] >= 0 and abs(int(side[e]) - x) <= 3:
                if (other[y:e] >= 0).all():
                    out[y:e] = x
                break
    return out


def segments(left, right, min_h=12, gap=8):
    """Runs of rows inside the frame, with the frame's lines there: [(y0, y1, x0, x1)]."""
    inside = (left >= 0) & (right >= 0) & (right - left > 200)
    # Bridge a few rows where a line was not seen.
    idx = np.flatnonzero(inside)
    out = []
    if not len(idx):
        return out
    start = prev = idx[0]
    for i in list(idx[1:]) + [None]:
        if i is not None and i - prev <= gap:
            prev = i
            continue
        if prev - start + 1 >= min_h:
            l = int(np.median(left[start:prev + 1][left[start:prev + 1] >= 0]))
            r = int(np.median(right[start:prev + 1][right[start:prev + 1] >= 0]))
            out.append((start, prev + 1, l, r))
        if i is not None:
            start = prev = i
    return out


def longest_run(row):
    """The longest stretch of True in a row of pixels."""
    if not row.any():
        return 0
    d = np.diff(np.concatenate(([0], row.astype(np.int8), [0])))
    starts, ends = np.flatnonzero(d == 1), np.flatnonzero(d == -1)
    return int((ends - starts).max())


def trim_rules(a):
    """The rows to keep: from the first mark to the last, less a full-width rule at the very top
    or bottom (the line between two questions). Lines to write on are kept: dotted ones are not
    full rules, and a ruled solid line is kept when it is one of a set."""
    h, w = a.shape
    mark = a < 215          # the marks for a part, "(3)", are printed in a light grey
    ink = mark.sum(axis=1) >= 2
    rows = np.flatnonzero(ink)
    if not len(rows):
        return None
    full = np.zeros(h, dtype=bool)
    for y in rows:
        full[y] = longest_run(mark[y]) >= 0.8 * w
    top, bottom = rows[0], rows[-1] + 1
    # A rule first (the end of the question before): skip it.
    if full[top]:
        while top < bottom and (full[top] or not ink[top]):
            top += 1
    # A rule last, just under the question's last line: leave it off, unless the line before it
    # is a rule too (lines to write on).
    if full[bottom - 1]:
        y = bottom - 1
        while y > top and full[y]:
            y -= 1
        rule_top = y + 1
        while y > top and not ink[y]:
            y -= 1
        if not full[y] and rule_top - y <= 45:
            bottom = y + 1
    if bottom <= top:
        return None
    # A little white above and below, but only white: not a faint rule or the frame's edge.
    clear = a.min(axis=1) > 228
    y0 = top
    while y0 > 0 and top - y0 < 12 and clear[y0 - 1]:
        y0 -= 1
    y1 = bottom
    while y1 < h and y1 - bottom < 24 and clear[y1]:
        y1 += 1
    return y0, y1


SIDE = 14     # white beside the question, left and right


GAP = 10      # white between the pieces of a picture


def analyse(img):
    """How the picture is cleaned, or None when no frame is found: the pieces kept, each as
    (top, bottom, left, right) in the picture's pixels with its top in the joined picture, the
    joined picture's width, and the rows of it kept (top, bottom). tools/pipeline/
    remap_mock_cleaned.py uses this to find a row of the old picture in the cleaned one."""
    rgb = img.convert("RGB")
    g = np.asarray(rgb.convert("L")).astype(np.int16)
    h = g.shape[0]
    left, right = find_frame(g)
    w = g.shape[1]
    # A frame spans most of the page's width and runs down most of the picture. Without one (a
    # paper printed without the frame), the longest grey lines are graph paper or a table's: then
    # the picture is left as it is.
    segs = [sg for sg in segments(left, right) if sg[3] - sg[2] >= 0.6 * w]
    if not segs or sum(y1 - y0 for y0, y1, _, _ in segs) < 0.6 * h:
        return None
    pieces = []
    y = 0
    for y0, y1, l, r in segs:
        # Where a piece ends at the frame's top or bottom, leave its rounded corners out.
        if y0 > 0:
            y0 += 4
        if y1 < h:
            y1 -= 4
        pieces.append((y0, y1, l + 7, r - 6, y))
        y += (y1 - y0) + GAP
    width = max(x1 - x0 for _, _, x0, x1, _ in pieces) + 2 * SIDE
    height = y - GAP
    out = Image.new("RGB", (width, height), "white")
    for y0, y1, x0, x1, top in pieces:
        out.paste(rgb.crop((x0, y0, x1, y1)), (SIDE, top))
    span = trim_rules(np.asarray(out.convert("L")).astype(np.int16))
    if not span:
        return None
    return {"pieces": pieces, "width": width, "span": span, "out": out}


def clean(img):
    """The cleaned picture, or None when no frame is found."""
    a = analyse(img)
    if not a:
        return None
    return a["out"].crop((0, a["span"][0], a["width"], a["span"][1]))


def save(img, dest):
    if img.width > WIDTH:
        img = img.resize((WIDTH, int(img.height * WIDTH / img.width)), Image.LANCZOS)
    img.save(dest, "WEBP", quality=QUALITY, method=6)


def main():
    subject = sys.argv[1]
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    dry = "--dry" in sys.argv
    out_dir = None
    if "--out" in sys.argv:
        out_dir = sys.argv[sys.argv.index("--out") + 1]
        os.makedirs(out_dir, exist_ok=True)
    bank = json.load(open(os.path.join(BANK, subject, "bank.json"), encoding="utf-8"))
    src_of = {r["id"]: r.get("screenshot") for r in bank["todo"]}
    data = json.load(open(os.path.join(ROOT, "data", subject + ".json"), encoding="utf-8"))
    part = (0, 1)
    if "--part" in sys.argv:   # "--part 2/5": every fifth question, from the third (to run several at once)
        k, n = sys.argv[sys.argv.index("--part") + 1].split("/")
        part = (int(k), int(n))
    done = kept = 0
    missing = []
    for i, it in enumerate(data["items"]):
        if it.get("ai") or not it.get("img") or i % part[1] != part[0]:
            continue
        if only and it["id"] not in only:
            continue
        site = os.path.join(ROOT, it["img"])
        src = src_of.get(it["id"])
        img = None
        if src and os.path.exists(src):
            img = Image.open(src)
            # Changed by hand on the site since: clean the site's own picture.
            if os.path.exists(site):
                s = Image.open(site)
                if abs(s.height / s.width - img.height / img.width) > 0.02:
                    img = s
        elif os.path.exists(site):
            img = Image.open(site)
        if img is None:
            continue
        out = clean(img)
        if out is None:
            kept += 1
            missing.append(it["id"])
            continue
        done += 1
        if dry:
            continue
        save(out, os.path.join(out_dir, os.path.basename(site)) if out_dir else site)
    print("%s: cleaned %d, left as they were (no frame found) %d" % (subject, done, kept))
    if missing:
        print("  no frame:", ", ".join(missing[:40]) + (" ..." if len(missing) > 40 else ""))


if __name__ == "__main__":
    main()
