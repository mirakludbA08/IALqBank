"""Write the IT topic list into data/it.json from the text of the Pearson specification.

Usage: python -E build_taxonomy_it.py <specification.txt>

<specification.txt> is the text of "International Advanced Subsidiary/Advanced Level in Information
Technology" (Issue 2, February 2021), made with `pdftotext -layout <the PDF> <specification.txt>`.

The specification numbers its content Topic 1 to Topic 19, each with numbered parts (1.1 Hardware,
1.2 Software, ...). Topics 1 to 6 are Unit 1 (WIT11), 7 to 11 Unit 2 (WIT12), 12 to 16 Unit 3
(WIT13) and 17 to 19 Unit 4 (WIT14). A question is filed under one numbered part, with the code
"IT" + its number (IT2.1), so the bank's tree is Unit > Topic > part.

Pearson gives the units no titles: the names here say what each covers, from its topics.

Writes data/it.json: {"subject", "count", "taxonomy", "items"}. Items already in the file are
kept (IT's questions are in the extra bank, so the site's own list is normally empty).
"""
import json
import os
import re
import sys

SITE = os.environ.get("IALQ_SITE") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
UNITS = {
    1: ("IT systems, networks and data", range(1, 7)),
    2: ("Web development (HTML, CSS, JavaScript)", range(7, 12)),
    3: ("Data, enabling and emerging technologies", range(12, 17)),
    4: ("Relational database development", range(17, 20)),
}


def unit_of(topic):
    for u, (_, topics) in UNITS.items():
        if topic in topics:
            return u
    return None


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    lines = open(sys.argv[1], encoding="utf-8", errors="replace").read().splitlines()
    # The unit content starts after the contents pages, at the first "1.3 Unit content".
    start = next((n for n, l in enumerate(lines) if re.match(r"^\s*1\.3\s+Unit content\s*$", l)), 0)
    topics = {}
    order = []
    topic = None
    for l in lines[start:]:
        m = re.match(r"^\s*Topic (\d+): (.+?)\s*$", l)
        if m:
            topic = int(m.group(1))
            topics.setdefault(topic, {"name": m.group(2), "parts": []})
            continue
        m = re.match(r"^\s*(\d{1,2})\.(\d{1,2})\s+([A-Z][^.]{2,80})\s*$", l)
        if m and topic and int(m.group(1)) == topic:
            code = "%s.%s" % (m.group(1), m.group(2))
            if code not in order:
                order.append(code)
                topics[topic]["parts"].append((code, m.group(3).strip()))
    missing = [t for t in range(1, 20) if t not in topics or not topics[t]["parts"]]
    if missing:
        sys.exit("topics not found in the text: %s" % missing)
    taxonomy = []
    for t in range(1, 20):
        u = unit_of(t)
        for code, name in topics[t]["parts"]:
            taxonomy.append({"code": "IT" + code, "unit": u, "unit_name": UNITS[u][0],
                             "topic": "Topic %d: %s" % (t, topics[t]["name"]), "text": name})
    path = os.path.join(SITE, "data", "it.json")
    items = []
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            items = json.load(f).get("items", [])
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"subject": "it", "count": len(items), "taxonomy": taxonomy, "items": items},
                  f, ensure_ascii=False, separators=(",", ":"))
    print("it: %d topics, %d numbered parts | items kept: %d" % (len(topics), len(taxonomy), len(items)))


if __name__ == "__main__":
    main()
