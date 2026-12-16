"""Check the extra bank's folder and upload it to its Cloudflare Pages project.

The extra bank holds the questions added since the site's own files came close to Cloudflare Pages'
limit of 20,000 files. It is a second Pages project, ialprep-bank (https://ialprep-bank.pages.dev/),
uploaded straight from a folder on this computer: nothing in it goes through GitHub or R2. The
question bank reads its lists and joins them to its own (js/topicbank.js, EXTRA).

    python tools/deploy-extra-bank.py --check      check the folder, upload nothing
    python tools/deploy-extra-bank.py --preview    upload to the preview address, to look at first
    python tools/deploy-extra-bank.py              upload to the live address

The folder is laid out like the site:

    _headers                         lets ialprep.com read the files (do not remove)
    data/<subject>.json              {"subject", "count", "items": [...]}, items as in the site's file
    data/ms-<subject>.json           {"<item id>": [top, height, width, header top, header height, whole, k]}
    img/<subject>/<item id>.webp     the question pictures
    img/ms/<subject>/<paper>-<k>.webp  the mark scheme pictures

tools/pipeline/export_extra.py adds questions to it, and build_ms_crops.py (with IALQ_SITE set to
the folder) their mark schemes.

An upload is the whole folder as it is now: Cloudflare keeps the files it already has and takes
only the new and changed ones, and a file deleted from the folder is gone from the address after
the next upload. So keep every file in the folder, and keep a copy of the folder somewhere.

A preview is at https://preview.ialprep-bank.pages.dev/. To see its questions in the bank, run
tools/serve.py and open
http://127.0.0.1:8771/questions?s=physics&xbank=https://preview.ialprep-bank.pages.dev

Needs wrangler signed in to the Cloudflare account (wrangler login).

    IALQ_EXTRA          the folder               default "ialprep-bank" beside the repository folder
    IALQ_EXTRA_PROJECT  the Pages project        default ialprep-bank
    WRANGLER            path to wrangler         default the one on PATH

One project holds 20,000 files, each at most 25 MiB. When this one is nearly full, make another
(wrangler pages project create <name> --production-branch main) and teach js/topicbank.js to read
both.
"""
import json
import os
import shutil
import subprocess
import sys

SITE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
EXTRA = os.path.abspath(os.environ.get("IALQ_EXTRA") or os.path.join(os.path.dirname(SITE), "ialprep-bank"))
PROJECT = os.environ.get("IALQ_EXTRA_PROJECT", "ialprep-bank")
SUBJECTS = ("physics", "chemistry", "biology", "maths", "it", "it-edexcel", "cs")
FILE_LIMIT = 20000
SIZE_LIMIT = 25 * 1024 * 1024


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def check():
    """Returns (errors, warnings, number of files, number of items)."""
    errors, warnings = [], []
    if not os.path.isdir(EXTRA):
        return ["the folder is not there: %s (set IALQ_EXTRA)" % EXTRA], warnings, 0, 0
    headers = os.path.join(EXTRA, "_headers")
    if not os.path.exists(headers) or "Access-Control-Allow-Origin" not in open(headers, encoding="utf-8").read():
        errors.append("_headers is missing or has no Access-Control-Allow-Origin line: ialprep.com could not read the files")
    if os.path.isdir(os.path.join(EXTRA, "functions")):
        errors.append("there is a functions folder: wrangler would upload it as code")
    files = 0
    for root, _, names in os.walk(EXTRA):
        for n in names:
            files += 1
            p = os.path.join(root, n)
            if os.path.getsize(p) > SIZE_LIMIT:
                errors.append("larger than 25 MiB: %s" % os.path.relpath(p, EXTRA))
    if files > FILE_LIMIT:
        errors.append("%d files: one Pages project holds %d" % (files, FILE_LIMIT))
    elif files > FILE_LIMIT - 1000:
        warnings.append("%d of %d files: nearly full, plan another project" % (files, FILE_LIMIT))
    total = 0
    for s in SUBJECTS:
        path = os.path.join(EXTRA, "data", s + ".json")
        if not os.path.exists(path):
            warnings.append("no data/%s.json" % s)
            continue
        try:
            items = load(path)["items"]
            assert isinstance(items, list)
        except Exception as e:
            errors.append("data/%s.json cannot be read: %r" % (s, e))
            continue
        try:
            on_site = {x["id"] for x in load(os.path.join(SITE, "data", s + ".json"))["items"]}
        except Exception:
            on_site = set()
        ids = set()
        used = set()
        for x in items:
            i = x.get("id") if isinstance(x, dict) else None
            if not i:
                errors.append("%s: an item with no id" % s)
                continue
            if i in ids:
                errors.append("%s: %s is in the list twice" % (s, i))
            ids.add(i)
            if i in on_site:
                warnings.append("%s: %s is already on the site, which shows its own copy" % (s, i))
            for field in ("paper", "topic", "path"):
                if not x.get(field):
                    errors.append("%s: %s has no %s" % (s, i, field))
            img = x.get("img")
            if not img:
                warnings.append("%s: %s has no picture" % (s, i))
            elif img.startswith("http://") or img.startswith("https://"):
                pass
            else:
                used.add(os.path.normcase(os.path.normpath(img)))
                if not os.path.exists(os.path.join(EXTRA, img)):
                    errors.append("%s: %s's picture is not in the folder: %s" % (s, i, img))
        total += len(items)
        img_dir = os.path.join(EXTRA, "img", s)
        if os.path.isdir(img_dir):
            spare = [n for n in os.listdir(img_dir)
                     if os.path.normcase(os.path.normpath(os.path.join("img", s, n))) not in used]
            if spare:
                warnings.append("%s: %d pictures in img/%s that no item uses (for example %s)" % (s, len(spare), s, spare[0]))
        ms_path = os.path.join(EXTRA, "data", "ms-%s.json" % s)
        if not os.path.exists(ms_path):
            continue
        try:
            ms = load(ms_path)
            assert isinstance(ms, dict)
        except Exception as e:
            errors.append("data/ms-%s.json cannot be read: %r" % (s, e))
            continue
        by_id = {x["id"]: x for x in items if isinstance(x, dict) and x.get("id")}
        for i, c in ms.items():
            x = by_id.get(i)
            if not x:
                warnings.append("%s: mark scheme entry for %s, which is not in the list" % (s, i))
                continue
            if not isinstance(c, list) or len(c) < 6:
                errors.append("%s: %s's mark scheme entry is not [top, height, width, header top, header height, whole, k]" % (s, i))
                continue
            # The same name js/topicbank.js (msSheet) asks for.
            name = "%s%s.webp" % (x.get("paper"), "-%s" % c[6] if len(c) > 6 and c[6] else "-Q%s" % x.get("q"))
            if not os.path.exists(os.path.join(EXTRA, "img", "ms", s, name)):
                errors.append("%s: %s's mark scheme picture is not in the folder: img/ms/%s/%s" % (s, i, s, name))
        without = len([i for i in by_id if i not in ms])
        if without:
            warnings.append("%s: %d items with no real mark scheme (the bank shows a written one)" % (s, without))
    return errors, warnings, files, total


def main():
    args = sys.argv[1:]
    unknown = [a for a in args if a not in ("--check", "--preview")]
    if unknown:
        print(__doc__)
        sys.exit(2)
    errors, warnings, files, total = check()
    print("folder:", EXTRA)
    print("files: %d of %d | questions: %d" % (files, FILE_LIMIT, total))
    shown = 40
    for w in warnings[:shown]:
        print("  note:", w)
    if len(warnings) > shown:
        print("  ... and %d more notes" % (len(warnings) - shown))
    for e in errors[:shown]:
        print("  WRONG:", e)
    if len(errors) > shown:
        print("  ... and %d more" % (len(errors) - shown))
    if errors:
        sys.exit("Not uploaded: put the %d things marked WRONG right first." % len(errors))
    if "--check" in args:
        print("The folder is ready to upload.")
        return
    wrangler = os.environ.get("WRANGLER") or shutil.which("wrangler")
    if not wrangler:
        sys.exit("wrangler was not found: install it (npm install -g wrangler) or set WRANGLER to its path")
    preview = "--preview" in args
    # Run inside the folder (which has no functions folder), not inside the repository: wrangler
    # uploads a functions folder it finds where it is run.
    cmd = [wrangler, "pages", "deploy", ".", "--project-name", PROJECT,
           "--branch", "preview" if preview else "main", "--commit-dirty=true",
           "--commit-message", "%d questions, %d files" % (total, files)]
    done = subprocess.run(cmd, cwd=EXTRA)
    if done.returncode:
        sys.exit("wrangler stopped with an error (%d): nothing changed at the address." % done.returncode)
    if preview:
        base = "https://preview.%s.pages.dev" % PROJECT
        print("\nPreview: %s/" % base)
        print("In the bank: run python tools/serve.py, then open")
        print("  http://127.0.0.1:8771/questions?s=physics&xbank=%s" % base)
    else:
        print("\nLive: https://%s.pages.dev/ (the question bank on ialprep.com reads it on its next load)" % PROJECT)


if __name__ == "__main__":
    main()
