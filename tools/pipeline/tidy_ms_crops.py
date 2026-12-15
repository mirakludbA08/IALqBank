"""Tidies the mark scheme crops that build_ms_crops.py writes to data/ms-<subject>.json, by looking
at the mark scheme pictures themselves (img/ms/<subject>/<paper>-<k>.webp). Two faults, found
2026-11-17 in the downloaded PDFs and on the site:

1. A doubled header. A crop row is [top, height, width, header top, header height, whole, picture];
   the header row ("Question Number | Answer | Mark") is drawn over the crop unless the crop starts
   at the top of the page's table. Many schemes (most of Chemistry and Biology) give every part a
   table of its own, so the crop already starts with its own header and showed two. Where the crop
   starts with a header like the one named (or a thin cut-off sliver of the row before and then the
   header), the crop now starts at its own header and the separate one is dropped.
2. Text under the table (Physics, Chemistry, Biology): "TOTAL FOR SECTION A = 20 MARKS", "Section
   B", "(Total for Question 3 = 9 marks)", Pearson's address, a leak site's watermark. Anything under
   the crop's last full-width rule that no column line runs down into is outside the table and is
   cut off. Maths keeps everything: its schemes put Notes under the table, which belong to the
   question.
3. The next part's header row at the foot of the crop, alone or over the next question's stem (the
   2026 "A" Physics schemes print the question in the table): cut off.
4. Coloured (lavender) rows at the foot: in those 2026 schemes each part's question sits in coloured
   rows over its answers, so at the foot they are the next part's question: cut off.

data/mock-<subject>.json copies these rows (build_mock_data.py), so the same changes are made there.
Running it again changes nothing. build_ms_crops.py runs it after writing a subject's crops.

    python -E tidy_ms_crops.py                 every subject
    python -E tidy_ms_crops.py chemistry       one subject (or several)
    python -E tidy_ms_crops.py --dry chemistry count what would change, write nothing
"""
import json
import os
import sys

import numpy as np
from PIL import Image

# The repository this script is in, unless IALQ_SITE names another folder laid out the same way (as
# build_ms_crops.py reads it): the extra bank's folder, when its mark schemes are being cut.
SITE = os.environ.get("IALQ_SITE") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
SUBJECTS = ["physics", "chemistry", "biology", "maths"]
INK = 150          # darker than this (in every channel) is writing
LINE = 205         # a drawn line is darker than this in every channel; a fill is lighter in one
SLIVER = 30        # rows of the row before that a crop can start with, above its own header


def lines_of(rgb):
    return rgb.max(axis=2) < LINE


def rule_rows(rgb):
    """Rows that are a rule across the table (80% of the width or more)."""
    return np.where(lines_of(rgb).mean(axis=1) >= 0.8)[0]


def upright(rgb):
    """Is there a column line running down through every row of this band (give or take a pixel)?"""
    if rgb.shape[0] < 3:
        return False
    dk = lines_of(rgb)
    dk = dk | np.roll(dk, 1, axis=1) | np.roll(dk, -1, axis=1)
    return bool(dk[:, 2:-2].all(axis=0).any())


def fill_rows(rgb):
    """Per row: the share of pixels in a coloured or grey fill (a header row's background)."""
    mn = rgb.min(axis=2).astype(np.int16)
    mx = rgb.max(axis=2).astype(np.int16)
    fill = ((mn >= 160) & (mn <= 240)) | (((mx - mn) > 25) & (mn > 150))
    return fill.mean(axis=1)


def filled(rgb):
    return int((fill_rows(rgb) > 0.45).sum()) >= 5


def inky(gray):
    return int((gray < INK).sum()) > 30


def ncc(a, b):
    a = a.astype(np.float32)
    b = b.astype(np.float32)
    x = a - a.mean()
    y = b - b.mean()
    den = np.sqrt((x * x).sum() * (y * y).sum())
    return float((x * y).sum() / den) if den else 0.0


def header_at(gray, rgb, top, h, w, ht, hh):
    """Where (rows below top) the crop starts with a header row like the one at ht, or None.
    Only at the very top, or under a sliver of the row before (rows with no rule across them)."""
    look = min(hh + SLIVER + 6, h)
    if look < hh:
        return None
    hrgb = rgb[ht:ht + hh, :w]
    crgb = rgb[top:top + look, :w]
    cg = gray[top:top + look, :w]
    at = None
    if fill_rows(hrgb).mean() > 0.45:
        # A filled header: the first run of filled rows about as tall as the header's own fill.
        hfill = int((fill_rows(hrgb) > 0.45).sum())
        tr = fill_rows(crgb) > 0.45
        r = 0
        while r < look and at is None:
            if tr[r]:
                s = r
                while r < look and tr[r]:
                    r += 1
                if 0.6 * hfill <= r - s <= 1.5 * hfill + 4:
                    o = s                       # back up over the white and the rule over the fill
                    while o > 0 and s - o < 6 and lines_of(crgb[o - 1:o]).mean() < 0.8:
                        o -= 1
                    while o > 0 and s - o < 9 and lines_of(crgb[o - 1:o]).mean() >= 0.8:
                        o -= 1
                    at = o
            r += 1
    else:
        # A white header: its first column ("Question Number") found in the crop's first rows.
        lw = max(40, int(w * 0.13))
        tmpl = gray[ht:ht + hh, 8:lw]
        best = 0.0
        for o in range(0, look - hh + 1):
            for dx in (-6, -3, 0, 3, 6):
                cb = cg[o:o + hh, 8 + dx:lw + dx]
                if cb.shape == tmpl.shape:
                    v = ncc(tmpl, cb)
                    if v > best:
                        best, at = v, o
        if best <= 0.75:
            at = None
    if at is None or at > SLIVER:
        return None
    # Above it there may only be a sliver of the row before: a whole row would start with a rule.
    if at > 3 and len(rule_rows(crgb[:at - 3])):
        return None
    return at


def text_ink(gray, rgb):
    """Ink in a band that is not a column line running down through it."""
    if rgb.shape[0] == 0:
        return 0
    col = lines_of(rgb).all(axis=0)
    col = col | np.roll(col, 1) | np.roll(col, -1) | np.roll(col, 2) | np.roll(col, -2)
    return int(((gray < INK) & ~col).sum())


def rules_in(rgb):
    """The rules across the table in a band, as (first row, last row) pairs."""
    R = rule_rows(rgb)
    if not len(R):
        return []
    return [(int(g[0]), int(g[-1])) for g in np.split(R, np.where(np.diff(R) > 1)[0] + 1)]


THIN = 16          # a strip between two rules this thin or thinner holds no whole line of text


def header_sliver(gray, rgb, ht, w):
    """For a header row starting at ht: (top of its bottom rule, row under that rule, top of the next
    rule) when between the two rules is a strip too thin for a line of text but with writing in it:
    the top of the row under the header on the scheme's first page, which make_sheet took with the
    header and so put over every later question of the paper. Else None."""
    crgb = rgb[ht:ht + 150, :w]
    rr = rules_in(crgb)
    if not rr or rr[0][0] > 6:
        return None
    nxt = [r for r in rr if r[0] > rr[0][1] + 18]
    if len(nxt) < 2 or nxt[0][0] > 95:
        return None
    hb, nx = nxt[0], nxt[1]
    gap = nx[0] - hb[1] - 1
    if 2 <= gap <= THIN and text_ink(gray[ht + hb[1] + 1:ht + nx[0], :w], crgb[hb[1] + 1:nx[0]]) > 30:
        return ht + hb[0], ht + hb[1] + 1, ht + nx[0]
    return None


def own_header(rgb, top, w):
    """The header row a crop starts with, as (top, height), when it is a filled one."""
    crgb = rgb[top:top + 90, :w]
    R = rule_rows(crgb)
    if len(R) and R[0] <= 6:
        r0 = int(R[0])
        nxt = [int(r) for r in R if r > r0 + 18]
        if nxt and nxt[0] - r0 <= 75 and fill_rows(crgb[r0 + 2:nxt[0] - 1]).mean() > 0.45:
            return top + r0, nxt[0] - r0 + 1
    return None


def cut_under(gray, rgb, top, h, w):
    """The height that leaves out text under the table, or None."""
    crgb = rgb[top:top + h, :w]
    R = rule_rows(crgb)
    if not len(R):
        return None
    last = int(R[-1])
    below = crgb[last + 1:]
    if (below.shape[0] > 2 and inky(gray[top + last + 1:top + h, :w]) and not filled(below)
            and not upright(below[:max(3, min(below.shape[0], 40))])):
        return last + 2
    return None


def cut_stray_header(gray, rgb, top, h, w, ref):
    """The height that leaves out the next part's header row at the foot of the crop (with only the
    next question's filled stem rows, or nothing, under it), or None. ref: a header row of this
    scheme, (top, height)."""
    ht, hh = ref
    lw = max(40, int(w * 0.13))
    tmpl = gray[ht:ht + hh, 8:lw]
    look = min(h - hh - 20, 140)
    best, at = 0.0, None
    for o in range(h - hh + 10, h - hh - look, -1):     # (the crop can end part way into it)
        for dx in (-6, -3, 0, 3, 6):
            cb = gray[top + o:top + o + hh, 8 + dx:lw + dx]
            if cb.shape == tmpl.shape:
                v = ncc(tmpl, cb)
                if v > best:
                    best, at = v, o
    if best <= 0.75:
        return None
    below = rgb[top + at + hh:top + h, :w]
    bg = gray[top + at + hh:top + h, :w]
    fr = fill_rows(below)
    ln = lines_of(below).mean(axis=1)
    for r in range(below.shape[0]):
        if (bg[r] < INK).sum() > 3 and fr[r] <= 0.45 and ln[r] < 0.8:
            return None                     # an answer row under it: the header is the crop's own
    # End at the white over it; or, where that header's top rule was also the bottom of the table
    # over it, keep the rule.
    nh = at
    crgb = rgb[top:top + h, :w]
    while nh > 0 and (gray[top + nh - 1, :w] < INK).sum() <= 3 and lines_of(crgb[nh - 1:nh]).mean() < 0.8:
        nh -= 1
    if nh == at:
        nh = at + 2
    return nh if 20 < nh < h else None


def tinted_rows(rgb):
    """Per row: the share of pixels in a coloured fill (lavender, not grey)."""
    mn = rgb.min(axis=2).astype(np.int16)
    mx = rgb.max(axis=2).astype(np.int16)
    return (((mx - mn) > 25) & (mn > 150)).mean(axis=1)


def cut_tinted_foot(gray, rgb, top, h, w):
    """The height that leaves out coloured rows at the foot of the crop, or None. The 2026 "A"
    schemes print each part's question in coloured rows over its answers, so coloured rows at the
    very foot are the next part's question (with or without its header)."""
    crgb = rgb[top:top + h, :w]
    tint = tinted_rows(crgb)
    ln = lines_of(crgb).mean(axis=1)
    ink = (gray[top:top + h, :w] < INK).sum(axis=1)
    r = h
    while r > 0 and ink[r - 1] <= 3 and ln[r - 1] < 0.8 and tint[r - 1] <= 0.45:
        r -= 1                              # white under it
    coloured = 0
    while r > 0 and (tint[r - 1] > 0.2 or ln[r - 1] >= 0.8 or ink[r - 1] <= 3):
        coloured += tint[r - 1] > 0.45      # (a figure or big type in the coloured rows leaves less colour)
        r -= 1
    if coloured < 12:
        return None
    # r is now just under the last writing on white. Keep the rule under it when it closes that
    # writing's table (its column lines run down to it); a rule further off, across white, is the top
    # of the next table, and text outside the table is left for cut_under.
    nh = r
    while nh < h and ln[nh] < 0.8 and tint[nh] <= 0.2:
        nh += 1
    if nh < h and ln[nh] >= 0.8 and (nh - r < 3 or upright(crgb[r:nh])):
        while nh < h and ln[nh] >= 0.8:
            nh += 1
    else:
        nh = r
    if r < 20 or not (tint[:r] <= 0.2).any():
        return None
    return nh if nh < h else None


def tidy_row(c, sheet, maths, strip_tops=()):
    """The row as it should be ([top, height, header top, header height]) and what was changed.
    strip_tops: the header tops in this picture whose strip under the header (header_sliver) is the
    same as under another of the paper's headers, so a piece of one row copied with the header and not
    a short row of the question's own ("18(b)(ii) An explanation ...", a "1(c)" over a table)."""
    top, h, w, ht, hh = c[0], c[1], c[2], c[3], c[4]
    gray, rgb = sheet
    what = []
    ref = (ht, hh) if hh else own_header(rgb, top, w)
    if hh:
        o = header_at(gray, rgb, top, h, w, ht, hh)
        if o is not None and o < h - hh:
            top, h, ht, hh = top + o, h - o, 0, 0
            what.append("header")
    # A strip of another row under the header: end the header at its bottom rule (or just over it
    # when the crop starts with a rule of its own), or, for a crop that starts with its header, show
    # the header on its own and start the crop at the rule over its first row.
    if hh:
        s = header_sliver(gray, rgb, ht, w) if ht in strip_tops else None
        if s and ht + hh > s[1] + 1:
            hh = (s[0] if len(rule_rows(rgb[top:top + 3, :w])) else s[1]) - ht
            what.append("header strip")
    else:
        s = header_sliver(gray, rgb, top, w) if top in strip_tops else None
        if s and h - (s[2] - top) > 12:
            ht, hh = top, s[0] - top
            h -= s[2] - top
            top = s[2]
            what.append("header strip")
    if not maths:
        for _ in range(3):
            changed = False
            nh = cut_under(gray, rgb, top, h, w)
            if nh:
                h = nh
                changed = True
                if "under" not in what:
                    what.append("under")
            nh = cut_stray_header(gray, rgb, top, h, w, ref) if ref else None
            if nh:
                h = nh
                changed = True
                if "stray header" not in what:
                    what.append("stray header")
            nh = cut_tinted_foot(gray, rgb, top, h, w)
            if nh:
                h = nh
                changed = True
                if "next question" not in what:
                    what.append("next question")
            if not changed:
                break
    return [top, h, ht, hh], what


def tidy(subject, dry=False):
    path = os.path.join(SITE, "data", "ms-%s.json" % subject)
    with open(path, encoding="utf-8") as f:
        ms = json.load(f)
    sheets = {}

    def sheet(paper, k):
        p = os.path.join(SITE, "img", "ms", subject, "%s-%s.webp" % (paper, k))
        if p not in sheets:
            if len(sheets) > 6:
                sheets.clear()
            rgb = np.asarray(Image.open(p).convert("RGB"), dtype=np.uint8)
            sheets[p] = (rgb.min(axis=2), rgb)
        return sheets[p]

    def place(key, c):
        paper, _, rest = key.partition("-Q")
        return paper, (c[6] if len(c) > 6 and c[6] else "Q" + rest.split("-")[0])

    # The strips under a header that are the same under two or more of a paper's headers.
    bands, seen = {}, set()
    for key, c in ms.items():
        if not isinstance(c, list) or len(c) < 6:
            continue
        paper, k = place(key, c)
        pos = c[3] if c[4] else c[0]
        if (paper, k, pos) in seen:
            continue
        seen.add((paper, k, pos))
        try:
            gray, rgb = sheet(paper, k)
        except OSError:
            continue
        s = header_sliver(gray, rgb, pos, c[2])
        if s:
            bands.setdefault(paper, []).append((str(k), pos, gray[s[1]:s[2], :c[2]].astype(np.int16)))
    strips = set()
    for paper, bl in bands.items():
        for i, (k, pos, b) in enumerate(bl):
            if any(i != j and b.shape == b2.shape and np.abs(b - b2).mean() < 10 for j, (_, _, b2) in enumerate(bl)):
                strips.add((paper, k, pos))

    moved = {}          # (paper, picture, old top, old height) -> new row values
    tidy.changes = []   # (item, row before, [top, height, header top, header height], what), to look at
    count = {"rows": 0, "header": 0, "header strip": 0, "under": 0, "stray header": 0, "next question": 0, "missing": 0}
    for key, c in ms.items():
        if not isinstance(c, list) or len(c) < 6:
            continue
        paper, k = place(key, c)
        try:
            sh = sheet(paper, k)
        except OSError:
            count["missing"] += 1
            continue
        count["rows"] += 1
        tops = {p for (pp, kk, p) in strips if pp == paper and kk == str(k)}
        new, what = tidy_row(c, sh, subject == "maths", tops)
        for wd in what:
            count[wd] += 1
        if what:
            moved[(paper, str(k), c[0], c[1])] = new
            tidy.changes.append((key, list(c), new, what))
            c[0], c[1], c[3], c[4] = new
    # The mock paper maker's copies of the rows.
    mpath = os.path.join(SITE, "data", "mock-%s.json" % subject)
    mock = None
    count["mock rows"] = 0
    if os.path.exists(mpath):
        with open(mpath, encoding="utf-8") as f:
            mock = json.load(f)
        for unit in mock.get("units", []):
            for q in unit.get("qs", []):
                if q.get("ai") or not isinstance(q.get("ms"), list):
                    continue
                for row in q["ms"]:
                    if not isinstance(row, list) or len(row) < 6:
                        continue
                    new = moved.get((q.get("p"), str(row[0]), row[1], row[2]))
                    if new:
                        row[1], row[2], row[4], row[5] = new
                        count["mock rows"] += 1
    print(subject, count, "(dry run)" if dry else "")
    if dry:
        return count
    if any(count[k] for k in ("header", "header strip", "under", "stray header", "next question")):
        with open(path, "w", encoding="utf-8") as f:
            json.dump(ms, f, separators=(",", ":"))
    if mock is not None and count["mock rows"]:
        with open(mpath, "w", encoding="utf-8") as f:
            json.dump(mock, f, separators=(",", ":"), ensure_ascii=False)
    return count


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    for s in args or SUBJECTS:
        tidy(s, dry="--dry" in sys.argv)
