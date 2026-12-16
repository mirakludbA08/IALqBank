"""Stage the Cambridge (CAIE) Computer Science papers: copy them into the extra bank's folder under
the site's paper ids and write data/papers-cs.json, the list the past papers page reads.

Usage: python -I tools/papers/stage-cs-papers.py <folder of downloaded papers> [--bank <bank folder>]

The download folder has Paper_1 .. Paper_4, with files named by session and variant:

    June 2021 (v2) QP - Paper 1 CAIE Computer Science A-level.pdf      syllabus 9608 (to 2021)
    June 2023 (v2) QP.pdf                                               syllabus 9618 (from 2021)
    ... MS (mark scheme), PR (pre-release material), IN (insert)

A file name does not say which syllabus it is, so the code printed on each paper's first page
("9618/12", "May/June 2023") decides its id: CS<syllabus>_<component>_<Mon><year>, for example
CS9618_12_Jun2023 (component 12 is Paper 1, variant 2). A file whose first page disagrees with its
name is reported and left out. Specimen papers are left out.

Writes  <extra>/papers/cs/<id>_QP.pdf, _MS.pdf, _PR.pdf, _IN.pdf       (IALQ_EXTRA, or "ialprep-bank"
        beside the repository), data/papers-cs.json in the repository, and with --bank hard links
        of the question papers and mark schemes in <bank>/_release/cs/ for process_papers.py.
"""
import json
import os
import re
import shutil
import sys

import pymupdf

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.abspath(os.path.join(HERE, "..", ".."))
EXTRA = os.environ.get("IALQ_EXTRA") or os.path.join(os.path.dirname(SITE), "ialprep-bank")
BASE = "https://ialprep-bank.pages.dev/papers/cs/"
MONTHS = {"june": "Jun", "november": "Nov", "march": "Mar"}
SESSION = {"Jun": r"May/June", "Nov": r"October/November", "Mar": r"February/March"}
UNITS = [
    {"code": "P1", "name": "Paper 1: Theory Fundamentals"},
    {"code": "P2", "name": "Paper 2: Fundamental Problem-solving and Programming Skills"},
    {"code": "P3", "name": "Paper 3: Advanced Theory"},
    {"code": "P4", "name": "Paper 4: Practical (9608: Further Problem-solving and Programming Skills)"},
]
KINDS = {"QP": None, "MS": None, "PR": "Pre-release material", "IN": "Insert"}


def first_page(path):
    with pymupdf.open(path) as doc:
        return " ".join(doc[i].get_text() for i in range(min(2, len(doc))))


def main():
    args = [a for a in sys.argv[1:]]
    bank = None
    if "--bank" in args:
        bank = args[args.index("--bank") + 1]
        del args[args.index("--bank"):args.index("--bank") + 2]
    if len(args) != 1 or not os.path.isdir(args[0]):
        print(__doc__)
        sys.exit(2)
    src = args[0]
    out = os.path.join(EXTRA, "papers", "cs")
    os.makedirs(out, exist_ok=True)
    papers = {}
    problems = []
    for n in (1, 2, 3, 4):
        d = os.path.join(src, "Paper_%d" % n)
        for fn in sorted(os.listdir(d)):
            m = re.match(r"^(June|November|March) (\d{4}) \(v(\d)\) (QP|MS|PR|IN)( - Paper \d CAIE Computer Science A-level)?\.pdf$", fn)
            if not m:
                if not fn.startswith("Specimen"):
                    problems.append("name not understood: Paper_%d/%s" % (n, fn))
                continue
            mon, year, var, kind = MONTHS[m.group(1).lower()], m.group(2), m.group(3), m.group(4)
            path = os.path.join(d, fn)
            text = first_page(path)
            comp = "%d%s" % (n, var)
            code = re.search(r"\b(9608|9618)/(\d\d)\b", text)
            if kind in ("QP", "MS"):
                # the paper itself says what it is
                if not code or code.group(2) != comp or not re.search(SESSION[mon] + r"\s+" + year, text):
                    problems.append("first page does not match the name (%s): Paper_%d/%s" % (code.group(0) if code else "no code", n, fn))
                    continue
                syl = code.group(1)
            else:
                syl = code.group(1) if code else ("9608" if m.group(5) else "9618")
            pid = "CS%s_%s_%s%s" % (syl, comp, mon, year)
            papers.setdefault(pid, {"syl": syl, "comp": comp, "n": n, "mon": mon, "year": int(year)})[kind] = path
    listed = []
    copied = 0
    for pid, p in sorted(papers.items(), key=lambda kv: (kv[1]["year"], {"Mar": 0, "Jun": 1, "Nov": 2}[kv[1]["mon"]], kv[1]["syl"], kv[1]["comp"])):
        if "QP" not in p:
            problems.append("no question paper: %s" % pid)
            continue
        entry = {"id": pid, "code": "P%d" % p["n"], "year": p["year"], "month": p["mon"],
                 "variant": "%s/%s" % (p["syl"], p["comp"])}
        for kind, label in KINDS.items():
            if kind not in p:
                continue
            name = "%s_%s.pdf" % (pid, kind)
            dest = os.path.join(out, name)
            if not os.path.exists(dest) or os.path.getsize(dest) != os.path.getsize(p[kind]):
                shutil.copyfile(p[kind], dest)
                copied += 1
            f = {"file": name, "bytes": os.path.getsize(dest)}
            if kind == "QP":
                entry["qp"] = f
            elif kind == "MS":
                entry["ms"] = f
            else:
                entry.setdefault("extra", []).append(dict(f, label=label))
            if bank and kind in ("QP", "MS"):
                rel = os.path.join(bank, "_release", "cs")
                os.makedirs(rel, exist_ok=True)
                link = os.path.join(rel, name)
                if not os.path.exists(link):
                    try:
                        os.link(dest, link)
                    except OSError:
                        shutil.copyfile(dest, link)
        listed.append(entry)
    with open(os.path.join(SITE, "data", "papers-cs.json"), "w", encoding="utf-8") as f:
        json.dump({"subject": "cs", "tag": "papers-cs", "base": BASE, "units": UNITS, "papers": listed},
                  f, ensure_ascii=False, separators=(",", ":"))
    big = [e["id"] for e in listed for x in [e.get("qp"), e.get("ms")] + e.get("extra", []) if x and x["bytes"] > 25 * 1024 * 1024]
    print("CS papers: %d | with a mark scheme: %d | files copied now: %d" % (len(listed), sum(1 for e in listed if "ms" in e), copied))
    print("by syllabus:", {s: sum(1 for e in listed if e["variant"].startswith(s)) for s in ("9608", "9618")})
    if big:
        print("over 25 MiB (Cloudflare Pages will refuse them):", big)
    for p in problems:
        print("LEFT OUT:", p)


if __name__ == "__main__":
    main()
