"""Put the IT past papers on the site: copy them into the extra bank's folder under the site's file
names and write data/papers-it.json, the list the past papers page reads.

Usage: python tools/papers/stage-it-papers.py <IAL_IT folder> [<paper id>_DF=<zip> ...]

    python tools/papers/stage-it-papers.py "C:\\...\\PastPapers\\papers\\IAL_IT" WIT12_Jun2025_DF="C:\\...\\DF\\Unknown\\U2_DF_1777525237625.zip"

The folder holds QP/<year>/, MS/<year>/ and DF/<year>/ with files named
IAL_IT_<year>_<MayJune|June|Oct|Jan>_U<1-4>_<QP|MS|DF>[_<number>].<pdf|zip>. A data-files zip that
is not named that way is given by hand as <paper id>_DF=<path>.

IT's PDFs are not in R2 or on GitHub like the other subjects': they are in the extra bank (the
Pages project ialprep-bank, see tools/deploy-extra-bank.py), under papers/it/, and
data/papers-it.json says so with "base". The past papers page (js/papers.js) links there.

Writes  <extra>/papers/it/<paper id>_QP.pdf, _MS.pdf and _DF.zip (the data files of the practical
        units, WIT12 and WIT14)
        data/papers-it.json

Cloudflare Pages takes files of 25 MiB at most. A larger data-files zip is cut into parts
(_DF1.zip, _DF2.zip, ...), each a zip of some of its files, folders kept.

    IALQ_EXTRA  the extra bank's folder    default "ialprep-bank" beside the repository folder

Then: python tools/deploy-extra-bank.py --preview, look, and python tools/deploy-extra-bank.py.
"""
import json
import os
import re
import shutil
import sys
import zipfile

SITE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
EXTRA = os.path.abspath(os.environ.get("IALQ_EXTRA") or os.path.join(os.path.dirname(SITE), "ialprep-bank"))
BASE = "https://ialprep-bank.pages.dev/papers/it/"
LIMIT = 25 * 1024 * 1024
PART = 23 * 1024 * 1024       # what goes in one part of a zip that has to be cut up
MONTH = {"MayJune": "Jun", "June": "Jun", "May": "Jun", "Oct": "Oct", "Nov": "Oct", "Jan": "Jan"}
MONTH_ORDER = {"Jan": 0, "Jun": 1, "Oct": 2}
NAME = re.compile(r"^IAL_IT_(20\d\d)_([A-Za-z]+)_U([1-4])_(QP|MS|DF)(?:_\d+)?\.(pdf|zip)$")
# Pearson gives the IT units no titles (the specification calls them Unit 1 to Unit 4): these
# name what each one covers, from its topics.
UNITS = [
    {"code": "WIT11", "name": "Unit 1: IT systems, networks and data", "spec": "2018"},
    {"code": "WIT12", "name": "Unit 2: Web development (HTML, CSS, JavaScript)", "spec": "2018"},
    {"code": "WIT13", "name": "Unit 3: Data, enabling and emerging technologies", "spec": "2018"},
    {"code": "WIT14", "name": "Unit 4: Relational database development", "spec": "2018"},
]


def split_zip(src, out_dir, stem):
    """Cut a zip that is too large into parts of whole files. Returns [(file name, bytes)]."""
    z = zipfile.ZipFile(src)
    parts, now, size = [], [], 0
    for info in z.infolist():
        if info.is_dir() or "__MACOSX" in info.filename or info.filename.endswith("Thumbs.db"):
            continue
        if info.compress_size > PART:
            raise SystemExit("%s: %s alone is over the size one part can be" % (src, info.filename))
        if now and size + info.compress_size > PART:
            parts.append(now)
            now, size = [], 0
        now.append(info)
        size += info.compress_size
    if now:
        parts.append(now)
    made = []
    for k, infos in enumerate(parts, 1):
        name = "%s%d.zip" % (stem, k)
        path = os.path.join(out_dir, name)
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=1) as out:
            for info in infos:
                out.writestr(info, z.read(info))
        made.append((name, os.path.getsize(path)))
    return made


def main():
    args = sys.argv[1:]
    if not args or not os.path.isdir(args[0]):
        print(__doc__)
        sys.exit(2)
    src = args[0]
    if not os.path.isdir(EXTRA):
        sys.exit("the extra bank's folder is not there: %s (set IALQ_EXTRA)" % EXTRA)
    found = {}      # paper id -> {"QP": path, "MS": path, "DF": path}
    odd = []
    for root, _, names in os.walk(src):
        for n in sorted(names):
            m = NAME.match(n)
            if not m or m.group(2) not in MONTH:
                odd.append(os.path.relpath(os.path.join(root, n), src))
                continue
            pid = "WIT1%s_%s%s" % (m.group(3), MONTH[m.group(2)], m.group(1))
            kinds = found.setdefault(pid, {})
            if m.group(4) in kinds:
                sys.exit("two %s files for %s: %s and %s" % (m.group(4), pid, kinds[m.group(4)], n))
            kinds[m.group(4)] = os.path.join(root, n)
    for a in args[1:]:
        m = re.match(r"^(WIT1[1-4]_(?:Jan|Jun|Oct)20\d\d)_DF=(.+)$", a)
        if not m or not os.path.isfile(m.group(2)):
            sys.exit("not <paper id>_DF=<zip that exists>: %s" % a)
        found.setdefault(m.group(1), {})["DF"] = m.group(2)
        odd = [o for o in odd if os.path.abspath(os.path.join(src, o)) != os.path.abspath(m.group(2))]
    out_dir = os.path.join(EXTRA, "papers", "it")
    os.makedirs(out_dir, exist_ok=True)
    keep = set()
    papers = []

    def put(path, name):
        dest = os.path.join(out_dir, name)
        if not (os.path.exists(dest) and os.path.getsize(dest) == os.path.getsize(path)):
            shutil.copyfile(path, dest)
        keep.add(name)
        return {"file": name, "bytes": os.path.getsize(dest)}

    for pid in sorted(found, key=lambda p: (int(p[-4:]), MONTH_ORDER[p[6:9]], p[:5])):
        kinds = found[pid]
        if "QP" not in kinds:
            print("  left out, no question paper:", pid)
            continue
        p = {"id": pid, "code": pid[:5], "year": int(pid[-4:]), "month": pid[6:9], "variant": None,
             "qp": put(kinds["QP"], pid + "_QP.pdf")}
        if "MS" in kinds:
            p["ms"] = put(kinds["MS"], pid + "_MS.pdf")
        else:
            print("  no mark scheme:", pid)
        if "DF" in kinds:
            if os.path.getsize(kinds["DF"]) <= LIMIT:
                x = put(kinds["DF"], pid + "_DF.zip")
                x["label"] = "Data files"
                p["extra"] = [x]
            else:
                made = split_zip(kinds["DF"], out_dir, pid + "_DF")
                p["extra"] = [{"file": n, "label": "Data files, part %d of %d" % (k, len(made)), "bytes": b}
                              for k, (n, b) in enumerate(made, 1)]
                keep.update(n for n, _ in made)
                print("  %s data files cut into %d parts (the zip is %.0f MB)" % (pid, len(made), os.path.getsize(kinds["DF"]) / 1048576))
        elif pid[:5] in ("WIT12", "WIT14"):
            print("  no data files:", pid)
        papers.append(p)
    for n in os.listdir(out_dir):
        if n not in keep:
            os.remove(os.path.join(out_dir, n))
            print("  removed, no longer in the list:", n)
    data = {"subject": "it", "tag": "papers-it", "base": BASE, "units": UNITS, "papers": papers}
    with open(os.path.join(SITE, "data", "papers-it.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    for o in odd:
        print("  not used (name not understood):", o)
    total = sum(os.path.getsize(os.path.join(out_dir, n)) for n in keep)
    print("IT papers: %d | files in %s: %d, %.0f MB" % (len(papers), out_dir, len(keep), total / 1048576))


if __name__ == "__main__":
    main()
