"""Write the IT topic list into data/it.json (and, with --spec, the working copies the classifiers
and build_bank.py read).

Usage: python -E build_taxonomy_it.py <syllabus-9626.json> [--spec <spec folder>]

IT on the site is Cambridge International AS & A Level Information Technology (CAIE 9626). The topic
list is the syllabus content for examination in 2025 to 2027 (the 2028 to 2030 syllabus has the same
headings): topics 1 to 21, each with numbered sub-topics (1.1 Data and information, ...). A question
is filed under one sub-topic, code "IT" + its number (IT1.1), so the bank's tree is
Paper > topic > sub-topic. Questions from before 2025 go under the closest current sub-topic.

The syllabus json is made from the syllabus PDF and is kept outside the repository (it holds the
syllabus's own wording): {"topics": [{"n", "title", "subs": [{"code", "title", "points": [...]}]}]}.
Only the headings go into data/it.json; the points become a reminder line for the classifiers.

The four "units" are the four papers. Paper 1 (Theory) examines topics 1 to 11 and Paper 3 (Advanced
Theory) topics 12 to 21; Paper 2 (Practical) is set on topics 8 to 11 and Paper 4 (Advanced
Practical) on topics 17 to 21. So the tree puts topics 1 to 7 under Paper 1, 8 to 11 under Paper 2,
12 to 16 under Paper 3 and 17 to 21 under Paper 4: a theory question on databases is still filed
under topic 10.

Writes data/it.json: {"subject", "count", "taxonomy", "items"}. Items already in the file are kept
(the IT questions are in the extra bank, so the site's own list is normally empty).
"""
import json
import os
import re
import sys

SITE = os.environ.get("IALQ_SITE") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
UNITS = {1: "Theory", 2: "Practical", 3: "Advanced Theory", 4: "Advanced Practical"}
# the syllabus prints one heading in title case; the site uses its overview's sentence case
TITLES = {"Data Analysis and Visualisation": "Data analysis and visualisation"}


def unit_of(topic):
    return 1 if topic <= 7 else 2 if topic <= 11 else 3 if topic <= 16 else 4


def covers(points):
    """The sub-topic's first-level points on one line, for the classifiers."""
    top = [re.sub(r"\s+", " ", p[2:]).rstrip(":,") for p in points if p.startswith("- ")]
    text = "; ".join(t.replace(", including", "").replace(", for example", "") for t in top)
    return text if len(text) <= 420 else text[:417].rsplit(" ", 1)[0] + "..."


def taxonomy(syllabus):
    out = []
    for t in syllabus["topics"]:
        title = TITLES.get(t["title"], t["title"])
        for s in t["subs"]:
            out.append({"code": "IT" + s["code"], "unit": unit_of(t["n"]), "unit_name": UNITS[unit_of(t["n"])],
                        "topic": "Topic %d: %s" % (t["n"], title), "text": TITLES.get(s["title"], s["title"]),
                        "covers": covers(s["points"])})
    return out


def main():
    args = [a for a in sys.argv[1:]]
    spec = None
    if "--spec" in args:
        spec = args[args.index("--spec") + 1]
        del args[args.index("--spec"):args.index("--spec") + 2]
    if len(args) != 1 or not os.path.exists(args[0]):
        print(__doc__)
        sys.exit(2)
    with open(args[0], encoding="utf-8") as f:
        syllabus = json.load(f)
    tax = taxonomy(syllabus)
    path = os.path.join(SITE, "data", "it.json")
    items = []
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            items = json.load(f).get("items", [])
    site_tax = [{k: v for k, v in e.items() if k != "covers"} for e in tax]
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"subject": "it", "count": len(items), "taxonomy": site_tax, "items": items},
                  f, ensure_ascii=False, separators=(",", ":"))
    print("it: %d topics, %d sub-topics | items kept: %d" % (len(syllabus["topics"]), len(tax), len(items)))
    if spec:
        os.makedirs(spec, exist_ok=True)
        with open(os.path.join(spec, "it-taxonomy.json"), "w", encoding="utf-8") as f:
            json.dump(site_tax, f, ensure_ascii=False, indent=0)
        lines, last = [], None
        for e in tax:
            head = "Paper %d %s | %s" % (e["unit"], e["unit_name"], e["topic"])
            if head != last:
                lines.append("\n## " + head)
                last = head
            lines.append("%s  %s: %s" % (e["code"], e["text"], e["covers"]))
        with open(os.path.join(spec, "it-taxonomy.txt"), "w", encoding="utf-8") as f:
            f.write("\n".join(lines).strip() + "\n")
        print("spec copies written to", spec)


if __name__ == "__main__":
    main()
