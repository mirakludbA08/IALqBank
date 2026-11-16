"""Brings data/mock-<subject>.json up to date with the cleaned question pictures.

The mock paper maker (js/mock.js) makes each question from rows of the question bank's pictures,
measured on the pictures as they were before tools/clean-question-images.py cut them down to the
inside of the paper's frame. This finds every one of those rows in the cleaned picture, and says
where on the page the cleaned picture goes (where the inside of the frame was), so a mock keeps
the real paper's size and layout:

  - a question's picture entry [file, rows] becomes [file, rows, [x, width]], with the rows and
    the place in 760ths of the page's width, as before;
  - its number and Total line patches are moved to match;
  - a frame's heading [file, top, bottom] (rows of the old picture) becomes
    [file, top, bottom, x, width] in 760ths of the page's width.

A picture that was not cleaned (the same file as before) is left as it is. Each cleaned picture is
worked out again from the same source the cleaner used, and its size checked against the picture
on the site; a question with a picture that does not match is reported and dropped.

    python -E tools/pipeline/remap_mock_cleaned.py physics chemistry biology maths

Needs the pictures as they were before cleaning: by default they are taken from git at the commit
before the cleaning (--from 4ace6aaab), into D:/tmp/precleaned/<subject>. Run it once on data made
from uncleaned pictures (build_mock_data.py reads the site's pictures, so run that against the
uncleaned ones), never twice on the same file: a remapped entry is skipped.
"""
import importlib.util
import io
import json
import os
import subprocess
import sys
import tarfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BANK = r"D:\IAL-drive-papers\bank"
spec = importlib.util.spec_from_file_location("cleaner", os.path.join(ROOT, "tools", "clean-question-images.py"))
cleaner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cleaner)


def old_pictures(subject, commit):
    """The folder with the subject's pictures as they were at commit (extracted once)."""
    folder = os.path.join("D:/tmp/precleaned", subject)
    if os.path.isdir(folder) and os.listdir(folder):
        return folder
    os.makedirs(folder, exist_ok=True)
    tar = subprocess.run(["git", "-C", ROOT, "archive", commit, "img/" + subject], capture_output=True, check=True).stdout
    with tarfile.open(fileobj=io.BytesIO(tar)) as t:
        for m in t.getmembers():
            if m.isfile() and m.name.count("/") == 2 and m.name.endswith(".webp"):
                with open(os.path.join(folder, os.path.basename(m.name)), "wb") as f:
                    f.write(t.extractfile(m).read())
    return folder


class Map:
    """Where a row of the old picture is in the cleaned one, in 760ths of the page's width."""

    def __init__(self, a, src_w):
        self.pieces = a["pieces"]
        self.top, self.bottom = a["span"]
        self.k = 760 / src_w           # page 760ths per pixel of the source
        self.src_w = src_w
        self.x = round((self.pieces[0][2] - cleaner.SIDE) * self.k, 2)
        self.w = round(a["width"] * self.k, 2)

    def __call__(self, r):
        ys = r * self.src_w / 760      # the row in the source's pixels
        y = None
        for y0, y1, _, _, top in self.pieces:
            if ys <= y0:
                y = top
                break
            if ys <= y1:
                y = top + ys - y0
                break
        if y is None:
            y0, y1, _, _, top = self.pieces[-1]
            y = top + y1 - y0
        y = min(max(y - self.top, 0), self.bottom - self.top)
        return y * self.k


def identity(r):
    return r


def main():
    subjects = [a for a in sys.argv[1:] if not a.startswith("--")]
    commit = sys.argv[sys.argv.index("--from") + 1] if "--from" in sys.argv else "4ace6aaab"
    for subject in subjects:
        old_dir = old_pictures(subject, commit)
        bank = json.load(open(os.path.join(BANK, subject, "bank.json"), encoding="utf-8"))
        src_of = {r["id"]: r.get("screenshot") for r in bank["todo"]}
        path = os.path.join(ROOT, "data", "mock-%s.json" % subject)
        data = json.load(open(path, encoding="utf-8"))
        maps = {}
        bad = set()

        def map_for(name):
            """The Map for a picture, identity if it was not cleaned, None if it cannot be matched."""
            if name in maps:
                return maps[name]
            cur = os.path.join(ROOT, "img", subject, name)
            old = os.path.join(old_dir, name)
            m = None
            if not os.path.exists(old) or not os.path.exists(cur):
                m = None
            elif open(cur, "rb").read() == open(old, "rb").read():
                m = identity
            else:
                oi = Image.open(old)
                src = src_of.get(name[:-5])
                img = None
                if src and os.path.exists(src):
                    img = Image.open(src)
                    if abs(oi.height / oi.width - img.height / img.width) > 0.02:
                        img = oi
                else:
                    img = oi
                a = cleaner.analyse(img)
                if a:
                    w, h = a["width"], a["span"][1] - a["span"][0]
                    if w > cleaner.WIDTH:
                        w, h = cleaner.WIDTH, int(h * cleaner.WIDTH / w)
                    ci = Image.open(cur)
                    if (ci.width, ci.height) == (w, h) and oi.width == 760:
                        m = Map(a, img.width)
                if m is None:
                    print("  no match:", name)
            maps[name] = m
            return m

        changed = dropped = 0
        for unit in data["units"]:
            keep = []
            for q in unit["qs"]:
                if any(len(f) > 2 for f in q["g"]):
                    keep.append(q)       # done before
                    continue
                ms = [map_for(f[0]) for f in q["g"]]
                if any(m is None for m in ms):
                    bad.add(q["i"])
                    dropped += 1
                    continue
                if all(m is identity for m in ms):
                    keep.append(q)
                    continue
                # Old and new places of each run of rows down the question.
                runs = []
                old_y = new_y = 0
                g = []
                for f, m in zip(q["g"], ms):
                    rows = []
                    for a, b in f[1]:
                        na, nb = m(a), m(b)
                        runs.append((old_y, old_y + b - a, a, m, new_y))
                        old_y += b - a
                        if nb - na >= 0.5:
                            rows.append([round(na, 1), round(nb, 1)])
                            new_y += nb - na
                    g.append([f[0], rows, [m.x, m.w]] if m is not identity else [f[0], rows])
                old_h, new_h = old_y, new_y

                def place(y):
                    for o0, o1, a, m, n0 in runs:
                        if y <= o1:
                            return n0 + m(a + max(0.0, y - o0)) - m(a)
                    return new_h

                q["g"] = [e for e in g if e[1]]
                n = q["n"]
                n[1] = round(place(n[1]), 1)
                for key in ("t", "qb"):
                    t = q.get(key)
                    if t:
                        t[1] = round(new_h - place(old_h - t[1]), 1)
                keep.append(q)
                changed += 1
            unit["qs"] = keep
            for fr in unit["frames"]:
                for s in fr["slots"]:
                    h = s.get("h")
                    if not h or len(h) > 3:
                        continue
                    m = map_for(h[0])
                    if m is None:
                        s["h"] = None
                    elif m is not identity:
                        s["h"] = [h[0], round(m(h[1]), 1), round(m(h[2]), 1), m.x, m.w]
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        print("%s: %d questions moved to the cleaned pictures, %d dropped (a picture did not match)%s" % (
            subject, changed, dropped, (": " + ", ".join(sorted(bad)[:20])) if bad else ""))


if __name__ == "__main__":
    main()
