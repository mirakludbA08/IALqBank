"""Past questions per syllabus sub-topic, for whoever writes that sub-topic's notes.

Usage: python -I tools/notes/make-notes-digests.py <subject>      (IALQ_BANK, IALQ_SPEC as the pipeline)
Reads the classification files <bank>/<subject>/_cls/*.json and the taxonomy, and writes
<bank>/<subject>/_notes_in/<n.m>.txt: one line per question filed under that sub-topic (how it is
asked and what its mark scheme credits), newest first, at most 45, long ones first among equals.
"""
import collections
import glob
import json
import os
import re
import sys

BANK = os.environ.get("IALQ_BANK") or r"D:\IAL-drive-papers\bank"
SPEC = os.environ.get("IALQ_SPEC") or r"D:\IAL-drive-papers\spec"
MONTH = {"Jan": 1, "Feb": 2, "Mar": 3, "Jun": 6, "Oct": 10, "Nov": 11}
SHOW = 45


def main():
    subject = sys.argv[1]
    with open(os.path.join(SPEC, "%s-taxonomy.json" % subject), encoding="utf-8") as f:
        tax = json.load(f)
    by = collections.defaultdict(list)
    for path in glob.glob(os.path.join(BANK, subject, "_cls", "*.json")):
        with open(path, encoding="utf-8") as f:
            cls = json.load(f)
        m = re.search(r"_([A-Za-z]{3})(\d{4})$", cls["paper_id"])
        when = (int(m.group(2)), MONTH.get(m.group(1), 0)) if m else (0, 0)
        for it in cls["items"]:
            by[it.get("topic")].append((when, m.group(1) + " " + m.group(2) if m else "", it))
    out_dir = os.path.join(BANK, subject, "_notes_in")
    os.makedirs(out_dir, exist_ok=True)
    for e in tax:
        code = e["code"]
        rows = sorted(by.get(code, []), key=lambda r: (r[0], r[2].get("marks") or 0), reverse=True)
        num = re.sub(r"^[A-Z]+", "", code)
        lines = ["Past-paper questions filed under %s %s: %d (showing %d). Each line: marks | how it is asked | what the mark scheme credits."
                 % (code, e["text"], len(rows), min(SHOW, len(rows))), ""]
        seen = set()
        for when, label, it in rows:
            key = re.sub(r"[^a-z]+", "", (it.get("how_asked") or "").lower())[:60]
            if key in seen:
                continue          # the same question in another variant of the paper
            seen.add(key)
            lines.append("- [%s marks, %s] %s || MS: %s" % (it.get("marks"), label, (it.get("how_asked") or "").strip(),
                                                           (it.get("ms_expectation") or "").strip()))
            if len(lines) - 2 >= SHOW:
                break
        if not rows:
            lines.append("(No past question has been filed under this sub-topic: teach it from the syllabus text.)")
        with open(os.path.join(out_dir, num + ".txt"), "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
    print("%s: %d digests in %s" % (subject, len(tax), out_dir))


if __name__ == "__main__":
    main()
