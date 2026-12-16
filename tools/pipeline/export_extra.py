"""Add new questions to the extra bank instead of to the website's own files.

The site's own files are close to Cloudflare Pages' limit of 20,000 files, so questions added from now
on go to a second Pages project, ialprep-bank. Its files are in a folder on this computer that is
not in the repository (so not on GitHub) and is uploaded with tools/deploy-extra-bank.py. The
folder is laid out like the site: data/<subject>.json (items in the same form), data/ms-<subject>.json
and the pictures under img/. The question bank (js/topicbank.js, EXTRA) reads its lists and joins
them to its own.

Usage: python -E export_extra.py <subject> <paper> [<paper> ...]

    python -E export_extra.py physics WPH11_Oct2026 WPH12_Oct2026
    python -E export_extra.py maths ".*_Oct2026"

Each <paper> is a paper id, or a regular expression that has to match a whole paper id. The papers
have to be named: the bank holds papers the site leaves out on purpose (the previous specification,
repeated "A" copies), so "everything the site does not have" would bring those back.

Reads   <bank>/<subject>/bank.json (made by build_bank.py after the agents' _cls files are in), and
        the site's data/<subject>.json, for the ids it already has and its topic paths.
Writes  <extra>/img/<subject>/<id>.webp for each new item, and appends the items to
        <extra>/data/<subject>.json. Items already on the site or in the extra bank are left alone.

    IALQ_BANK   the bank folder                 default D:\\IAL-drive-papers\\bank
    IALQ_SITE   the repository folder           default the repository this script is in
    IALQ_EXTRA  the extra bank's folder         default "ialprep-bank" beside the repository folder

Same item fields, picture width and quality as export_new.py, and the same rule for the answer book
copy, data sheet and inserts at the end of a question paper.

Afterwards, the real mark schemes of the same papers (the paper PDFs must be where
build_ms_crops.py looks for them): run build_ms_crops.py with IALQ_SITE set to the extra bank's
folder for that one command, so it reads the extra bank's items and writes its pictures and
data/ms-<subject>.json there. Then look at the questions on a preview, and upload. In PowerShell:

    $env:IALQ_SITE = "<the extra bank's folder>"
    python -E tools/pipeline/build_ms_crops.py physics WPH11_Oct2026 WPH12_Oct2026
    Remove-Item Env:IALQ_SITE
    python tools/deploy-extra-bank.py --preview
    python tools/deploy-extra-bank.py
"""
import json
import os
import re
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_new import QUALITY, WIDTH, is_filler, safe_file  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
BANK = os.environ.get("IALQ_BANK", r"D:\IAL-drive-papers\bank")
SITE = os.environ.get("IALQ_SITE") or os.path.abspath(os.path.join(HERE, "..", ".."))
EXTRA = os.environ.get("IALQ_EXTRA") or os.path.join(os.path.dirname(SITE), "ialprep-bank")
SUBJECTS = ("physics", "chemistry", "biology", "maths", "it", "cs")
FILE_LIMIT = 20000      # files in one Cloudflare Pages project on the Free plan


def count_files(folder):
    return sum(len(files) for _, _, files in os.walk(folder))


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in SUBJECTS:
        print(__doc__)
        sys.exit(2)
    subject = sys.argv[1]
    try:
        wanted = [re.compile(a) for a in sys.argv[2:]]
    except re.error as e:
        sys.exit("not a paper id or a regular expression: %s" % e)

    def chosen(paper_id):
        return any(w.fullmatch(paper_id) for w in wanted)

    if not os.path.isdir(EXTRA):
        sys.exit("the extra bank's folder is not there: %s (set IALQ_EXTRA)" % EXTRA)
    if os.path.abspath(SITE) == os.path.abspath(EXTRA) or not os.path.exists(os.path.join(SITE, "questions.html")):
        # IALQ_SITE left pointing at the extra bank's folder after build_ms_crops.py, most likely.
        sys.exit("IALQ_SITE is not the repository folder: %s (clear IALQ_SITE, or set it to the repository)" % SITE)
    with open(os.path.join(BANK, subject, "bank.json"), encoding="utf-8") as f:
        bank = json.load(f)
    # The answer book's copy of the paper follows the data sheet at the end of a question paper:
    # cut each paper at its first data sheet or answer-book item (as export_new.py does).
    cut = {}
    for r in bank["todo"]:
        if chosen(r["paper_id"]) and is_filler(r):
            cut[r["paper_id"]] = min(cut.get(r["paper_id"], 10 ** 6), r["question"])
    todo = [r for r in bank["todo"] if chosen(r["paper_id"]) and r["question"] < cut.get(r["paper_id"], 10 ** 6)]
    if not todo:
        sys.exit("no questions in %s for: %s" % (os.path.join(BANK, subject, "bank.json"), " ".join(sys.argv[2:])))
    members = {r["id"]: r.get("bundled_into") for r in bank.get("bundled_members", []) if chosen(r["paper_id"])}
    visible = {r["id"] for r in todo}

    def target(i):
        return i if i in visible else members.get(i)

    with open(os.path.join(SITE, "data", subject + ".json"), encoding="utf-8") as f:
        site = json.load(f)
    path = os.path.join(EXTRA, "data", subject + ".json")
    extra = {"subject": subject, "count": 0, "items": []}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            extra = json.load(f)
    on_site = {x["id"] for x in site["items"]}
    have = on_site | {x["id"] for x in extra["items"]}
    # The site's topic tree is built from each item's path, so a new item takes the path the site's
    # items with the same topic code already have (the short spec-point names differ in spelling
    # between builds, which would split one spec point into two).
    canon = {}
    for x in site["items"] + extra["items"]:
        if x.get("topic") and x.get("path") and x["topic"] not in canon:
            canon[x["topic"]] = x["path"]
    img_dir = os.path.join(EXTRA, "img", subject)
    os.makedirs(img_dir, exist_ok=True)
    added = no_img = skipped = 0
    new_topics = set()
    papers = set()
    for r in todo:
        if r["id"] in have:
            skipped += 1
            continue
        pid = r["paper_id"]
        # WPH11A_Jan2026 is Unit WPH11; a Cambridge paper, CS9618_12_Jun2023, is component CS9618_12
        m = re.match(r"(W[A-Z]{2}\d{2})A?_([A-Za-z]+)(\d{4})$", pid) or re.match(r"((?:CS|IT)\d{4}_\d{2})_([A-Za-z]+)(\d{4})$", pid)
        unit_code, month, year = (m.group(1), m.group(2), int(m.group(3))) if m else (pid, "", 0)
        img_name = safe_file(r["id"]) + ".webp"
        src = r.get("screenshot")
        ok = False
        if src and os.path.exists(src):
            im = Image.open(src).convert("RGB")
            if im.width > WIDTH:
                im = im.resize((WIDTH, int(im.height * WIDTH / im.width)), Image.LANCZOS)
            # IALQ_EXPORT_QUALITY: a higher quality for pictures that tools/tidy-question-images.py
            # is about to save again at its own (so they are not squeezed twice).
            im.save(os.path.join(img_dir, img_name), "WEBP", quality=int(os.environ.get("IALQ_EXPORT_QUALITY") or QUALITY), method=6)
            ok = True
        else:
            no_img += 1
        deps = []
        for d in r.get("depends_on", []):
            t = target(d.get("id"))
            if t and t != r["id"] and t not in [x["id"] for x in deps]:
                deps.append({"id": t, "name": d.get("name"), "why": d.get("why")})
        if r.get("topic") and r.get("topic") not in canon:
            new_topics.add(r["topic"])
        extra["items"].append({
            "id": r["id"], "paper": pid, "unit": unit_code, "month": month, "year": year,
            "q": r["question"], "part": r.get("part"), "name": r.get("name"), "topic": r.get("topic"),
            "also": r.get("also") or [], "marks": r.get("marks"), "how": r.get("how_asked"),
            "ms": r.get("ms_expectation"), "deps": deps, "bundle": r.get("bundle_of"),
            "hence": bool(r.get("hence")),
            "qp": subject.title() + "/" + pid + "_QP.pdf", "msf": subject.title() + "/" + pid + "_MS.pdf",
            "pages": r.get("pages"), "path": canon.get(r.get("topic")) or r.get("topic_path"),
            "img": ("img/%s/%s" % (subject, img_name)) if ok else None,
        })
        have.add(r["id"])
        papers.add(pid)
        added += 1
    extra["subject"] = subject
    extra["count"] = len(extra["items"])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(extra, f, ensure_ascii=False, separators=(",", ":"))
    files = count_files(EXTRA)
    print(subject, "items added:", added, "| already there:", skipped, "| without a picture:", no_img,
          "| items in the extra bank now:", extra["count"])
    if papers:
        print("papers:", " ".join(sorted(papers)))
    if new_topics:
        print("topic codes the site has no question for yet (check their place in the topic tree):", " ".join(sorted(new_topics)))
    print("files in %s: %d of %d" % (EXTRA, files, FILE_LIMIT))
    if files > FILE_LIMIT:
        print("TOO MANY FILES: Cloudflare Pages will refuse the upload. Start another extra bank project.")
    elif files > FILE_LIMIT - 1000:
        print("Nearly full: plan another extra bank project before adding many more.")


if __name__ == "__main__":
    main()
