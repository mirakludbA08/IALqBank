"""Stage the Cambridge (CAIE) IT papers: copy them into the extra bank's folder under the site's
paper ids and write data/papers-it.json, the list the past papers page reads.

Usage: python -I tools/papers/stage-it-papers.py <folder of downloaded papers> [--bank <bank folder>]

The download folder has one folder per session (2023-may-june, ...), with Cambridge's own file names:

    9626_s23_qp_11.pdf      question paper, May/June 2023, component 11 (Paper 1, variant 1)
    9626_w22_ms_32.pdf      mark scheme, October/November 2022, component 32
    9626_m24_qp_02.pdf      Paper 2 (practical; one version, written 02, or 2 in the first years)
    9626_s23_sf_04.zip      the source files a practical paper needs
    ... _er (examiner report) and _gt (grade thresholds) are left out

A paper's id is IT9626_<component>_<Mon><year>, for example IT9626_11_Jun2023 or IT9626_02_Mar2024.
The code printed on a paper's first page ("9626/11", "May/June 2023") is checked against its name;
a file that disagrees is reported and left out. So is a paper whose pages carry a download site's
own stamp or watermark (found by the site's name in the page text): its questions would be cut with
the watermark across them.

Cloudflare Pages takes no file over 25 MiB, so a larger set of source files is repacked into
parts (<id>_SF1.zip, _SF2.zip, ...); a single source file over that size is left out and reported.

Writes  <extra>/papers/it/<id>_QP.pdf, _MS.pdf, _SF.zip               (IALQ_EXTRA, or "ialprep-bank"
        beside the repository), data/papers-it.json in the repository, and with --bank hard links
        of the question papers and mark schemes in <bank>/_release/it/ for process_papers.py.
"""
import json
import os
import re
import shutil
import sys
import zipfile

import pymupdf

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.abspath(os.path.join(HERE, "..", ".."))
EXTRA = os.environ.get("IALQ_EXTRA") or os.path.join(os.path.dirname(SITE), "ialprep-bank")
BASE = "https://ialprep-bank.pages.dev/papers/it/"
MONTHS = {"m": "Mar", "s": "Jun", "w": "Nov"}
SESSION = {"Jun": r"May/June", "Nov": r"October/November", "Mar": r"(?:February/)?March"}
UNITS = [
    {"code": "P1", "name": "Paper 1: Theory"},
    {"code": "P2", "name": "Paper 2: Practical"},
    {"code": "P3", "name": "Paper 3: Advanced Theory"},
    {"code": "P4", "name": "Paper 4: Advanced Practical"},
]
KINDS = {"qp": ("QP", ".pdf", None), "ms": ("MS", ".pdf", None), "sf": ("SF", ".zip", "Source files")}
STAMP = re.compile(r"papacambridge|downloaded from|licensed for hosting", re.I)
PART_MAX = 23 * 1024 * 1024      # a part's members (as packed in the download) add up to less than this


def split_zip(path, out, pid, problems):
    """Repack a set of source files over the size limit into parts. Returns the parts' file names
    and the names of the files too big for any part; parts already there from an earlier run are kept."""
    with zipfile.ZipFile(path) as z:
        groups, size, too_big = [[]], 0, []
        for info in z.infolist():
            if info.is_dir():
                continue
            if info.compress_size > PART_MAX:
                problems.append("source file over 25 MiB, left out: %s in %s" % (info.filename, os.path.basename(path)))
                too_big.append(os.path.basename(info.filename))
                continue
            if groups[-1] and size + info.compress_size > PART_MAX:
                groups.append([])
                size = 0
            groups[-1].append(info)
            size += info.compress_size
        names = []
        for k, group in enumerate(groups, 1):
            name = "%s_SF%d.zip" % (pid, k)
            dest = os.path.join(out, name)
            if not os.path.exists(dest):
                with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as part:
                    for info in group:
                        part.writestr(info, z.read(info.filename))
            names.append(name)
    return names, too_big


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
    out = os.path.join(EXTRA, "papers", "it")
    os.makedirs(out, exist_ok=True)
    papers, problems, skipped, stamped = {}, [], 0, set()
    for folder in sorted(os.listdir(src)):
        d = os.path.join(src, folder)
        if not os.path.isdir(d):
            continue
        for fn in sorted(os.listdir(d)):
            m = re.match(r"^9626_([msw])(\d\d)_(qp|ms|sf|er|gt)(?:_(\d{1,2}))?\.(pdf|zip)$", fn)
            if not m:
                problems.append("name not understood: %s/%s" % (folder, fn))
                continue
            if m.group(3) in ("er", "gt"):
                skipped += 1
                continue
            mon, year, kind = MONTHS[m.group(1)], "20" + m.group(2), m.group(3)
            comp = (m.group(4) or "").zfill(2)
            if not re.match(r"^(0[24]|[13][1-3])$", comp):
                problems.append("component not understood: %s/%s" % (folder, fn))
                continue
            path = os.path.join(d, fn)
            if kind in ("qp", "ms"):
                # the paper itself says what it is ("9626/02", or "9626/2" on older mark schemes)
                text = first_page(path)
                if STAMP.search(text):
                    stamped.add("IT9626_%s_%s%s" % (comp, mon, year))
                    continue
                code = re.search(r"\b9626/(\d{1,2})\b", text)
                if not code or code.group(1).zfill(2) != comp or not re.search(SESSION[mon] + r"\s+" + year, text):
                    problems.append("first page does not match the name (%s): %s/%s" % (code.group(0) if code else "no code", folder, fn))
                    continue
            pid = "IT9626_%s_%s%s" % (comp, mon, year)
            papers.setdefault(pid, {"comp": comp, "n": int(comp[1] if comp[0] == "0" else comp[0]), "mon": mon, "year": int(year)})[kind] = path
    for pid in sorted(stamped):
        papers.pop(pid, None)
        problems.append("carries a download site's stamp or watermark: %s" % pid)
        for f in os.listdir(out):                       # copies made by a run before this rule
            if f.startswith(pid + "_"):
                os.remove(os.path.join(out, f))
        rel = os.path.join(bank, "_release", "it") if bank else None
        for f in (os.listdir(rel) if rel and os.path.isdir(rel) else []):
            if f.startswith(pid + "_"):
                os.remove(os.path.join(rel, f))
    listed, copied = [], 0
    for pid, p in sorted(papers.items(), key=lambda kv: (kv[1]["year"], {"Mar": 0, "Jun": 1, "Nov": 2}[kv[1]["mon"]], kv[1]["comp"].replace("0", "") + kv[1]["comp"])):
        if "qp" not in p:
            problems.append("no question paper: %s" % pid)
            continue
        entry = {"id": pid, "code": "P%d" % p["n"], "year": p["year"], "month": p["mon"], "variant": "9626/%s" % p["comp"]}
        for kind, (tag, ext, label) in KINDS.items():
            if kind not in p:
                continue
            if kind == "sf" and os.path.getsize(p[kind]) > 24 * 1024 * 1024:
                parts, too_big = split_zip(p[kind], out, pid, problems)
                for k, name in enumerate(parts, 1):
                    text = "Source files, part %d of %d" % (k, len(parts)) if len(parts) > 1 else "Source files"
                    if too_big and k == len(parts):
                        # the host takes no file over 25 MiB: say which one is not here
                        text += " (without %s, too large to host)" % " and ".join(too_big)
                    entry.setdefault("extra", []).append({"file": name, "bytes": os.path.getsize(os.path.join(out, name)), "label": text})
                whole = os.path.join(out, "%s_SF.zip" % pid)
                if os.path.exists(whole):
                    os.remove(whole)        # the whole set, copied by a run before this rule
                continue
            name = "%s_%s%s" % (pid, tag, ext)
            dest = os.path.join(out, name)
            if not os.path.exists(dest) or os.path.getsize(dest) != os.path.getsize(p[kind]):
                shutil.copyfile(p[kind], dest)
                copied += 1
            f = {"file": name, "bytes": os.path.getsize(dest)}
            if kind == "qp":
                entry["qp"] = f
            elif kind == "ms":
                entry["ms"] = f
            else:
                entry.setdefault("extra", []).append(dict(f, label=label))
            if bank and kind in ("qp", "ms"):
                rel = os.path.join(bank, "_release", "it")
                os.makedirs(rel, exist_ok=True)
                link = os.path.join(rel, name)
                if not os.path.exists(link):
                    try:
                        os.link(dest, link)
                    except OSError:
                        shutil.copyfile(dest, link)
        listed.append(entry)
    with open(os.path.join(SITE, "data", "papers-it.json"), "w", encoding="utf-8") as f:
        json.dump({"subject": "it", "tag": "papers-it", "base": BASE, "units": UNITS, "papers": listed},
                  f, ensure_ascii=False, separators=(",", ":"))
    big = [e["id"] for e in listed for x in [e.get("qp"), e.get("ms")] + e.get("extra", []) if x and x["bytes"] > 25 * 1024 * 1024]
    print("IT papers: %d | with a mark scheme: %d | with source files: %d | files copied now: %d | reports and thresholds left out: %d" % (
        len(listed), sum(1 for e in listed if "ms" in e), sum(1 for e in listed if "extra" in e), copied, skipped))
    print("by paper:", {u["code"]: sum(1 for e in listed if e["code"] == u["code"]) for u in UNITS})
    if big:
        print("over 25 MiB (Cloudflare Pages will refuse them):", big)
    for p in problems:
        print("LEFT OUT:", p)


if __name__ == "__main__":
    main()
