"""Build the Computer Science and IT notes pages from their fragments.

Usage: python tools/notes/build-cs-it-notes.py [cs] [it] [it-edexcel] [--check]

Sources: tools/notes/src/<subject>/<NN>/intro.html and one fragment per spec point (1.1.html, ...),
written to the brief in tools/notes/NOTES_GUIDE_cs_it.md. A page is one syllabus section (CS) or one
topic (IT); the list of pages and spec points is the taxonomy in data/<subject>.json.

Writes, for each subject it is given (both when none is named):
  notes/<subject>/<NN>-<slug>.html   one page per section or topic that has all its fragments
  notes/<subject>/index.html         the notes home
  the subject's `notes` list in js/sitemap.js (between the "notes:<subject>" marker comments)
  data/specnames-<subject>.json      the bank's "Learn about ..." links (key: an item's topic path)
  data/notes-links-<subject>.json    how many bank questions each spec point has, for the
                                     "41 questions" link beside its heading. The questions are in the
                                     extra bank, so the counts are read from its data/<subject>.json
                                     (IALQ_EXTRA, or the "ialprep-bank" folder beside the repo).
--check only reports problems and writes nothing. A page with a missing fragment is skipped and
listed; a fragment that breaks a rule of the brief (an unknown widget, an unclosed tag, a quick
check without exactly one right answer) is reported with its file.
"""
import html
import json
import os
import re
import sys
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.abspath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(HERE, "src")
EXTRA = os.environ.get("IALQ_EXTRA") or os.path.join(os.path.dirname(SITE), "ialprep-bank")
V = "20261216-ite1"      # the version query on this build's own files

SUBJECTS = {
    "cs": {
        "label": "Computer Science", "logo": "Computer Science Notes", "prefix": "CS",
        "board": "Cambridge International AS & A Level", "board_short": "Cambridge 9618",
        "word": "Section", "unit_word": "Paper",
        "units": {1: ("AS", "9618/1"), 2: ("AS", "9618/2"), 3: ("A2", "9618/3"), 4: ("A2", "9618/4")},
        "home": "Notes for all twenty sections of <b>Cambridge International AS &amp; A Level Computer Science (9618)</b>, with code you can run and tools to try each idea.",
        "levels": "Papers 1 and 2 are the AS Level; Papers 3 and 4 are the A Level.",
    },
    "it": {
        "label": "IT", "logo": "IT Notes", "prefix": "IT",
        "board": "Cambridge International AS & A Level", "board_short": "Cambridge 9626",
        "word": "Topic", "unit_word": "Paper",
        "units": {1: ("AS", "9626/1"), 2: ("AS", "9626/2"), 3: ("A2", "9626/3"), 4: ("A2", "9626/4")},
        "home": "Notes for all twenty-one topics of <b>Cambridge International AS &amp; A Level Information Technology (9626)</b>, with worked examples, web pages you can run and tools to try each idea.",
        "levels": "Papers 1 and 2 are the AS Level; Papers 3 and 4 are the A Level. Paper 1 also asks theory questions on topics 8 to 11, and Paper 3 on topics 17 to 21.",
    },
    # Edexcel IT, the site's IT before Cambridge 9626: its own subject beside "it".
    "it-edexcel": {
        "label": "IT", "logo": "Edexcel IT Notes", "prefix": "IT",
        "board": "Edexcel IAL", "board_short": "Edexcel IAL",
        "word": "Topic", "unit_word": "Unit",
        "units": {1: ("AS", "WIT11"), 2: ("AS", "WIT12"), 3: ("A2", "WIT13"), 4: ("A2", "WIT14")},
        "home": "Notes for all nineteen topics of <b>Pearson Edexcel International A Level Information Technology</b>, with web pages and SQL you can run on the page.",
        "levels": "Units 1 and 2 are the AS; Units 3 and 4 are the A2.",
    },
}
WIDGETS = {"binary", "float", "filesize", "rle", "logic", "kmap", "shift", "parity", "sort", "search",
           "adt", "tree", "rpn", "ip", "hash"}
LANGS = {"pseudocode", "python", "sql", "web", "js", "asm"}
VOID = {"br", "hr", "img", "input", "meta", "link", "col", "wbr"}
SVG_VOID = {"rect", "line", "path", "circle", "ellipse", "polygon", "polyline", "stop", "use"}
BANNED = {"script", "style", "iframe", "h1", "link", "meta", "object", "embed", "form"}


class Check(HTMLParser):
    """Tags balance, nothing banned, widgets and runners are known, each quick check has one answer."""

    def __init__(self, name):
        super().__init__(convert_charrefs=True)
        self.name, self.stack, self.errors = name, [], []
        self.h2 = []
        self.mcq_depth = None
        self.mcq_right = 0

    def err(self, msg):
        line = self.getpos()[0]
        self.errors.append("%s:%d %s" % (self.name, line, msg))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in BANNED:
            self.err("<%s> is not allowed" % tag)
        if "style" in a or any(k.startswith("on") for k in a):
            self.err("style= and on...= attributes are not allowed (<%s>)" % tag)
        cls = (a.get("class") or "").split()
        if "cs-widget" in cls and a.get("data-widget") not in WIDGETS:
            self.err("unknown widget %r" % a.get("data-widget"))
        if "runner" in cls and a.get("data-lang") not in LANGS:
            self.err("unknown runner language %r" % a.get("data-lang"))
        if tag == "h2":
            self.h2.append(a.get("id"))
        if "mcq" in cls:
            self.mcq_depth, self.mcq_right = len(self.stack), 0
        if tag == "button" and self.mcq_depth is not None:
            if "data-correct" in a:
                self.mcq_right += 1
            elif not a.get("data-why"):
                self.err("a wrong answer has no data-why")
        if tag not in VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.stack.pop()

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if not self.stack or self.stack[-1] != tag:
            if tag in self.stack:
                while self.stack and self.stack[-1] != tag:
                    left = self.stack.pop()
                    if left not in SVG_VOID:
                        self.err("<%s> is not closed before </%s>" % (left, tag))
            else:
                self.err("</%s> has no opening tag" % tag)
                return
        self.stack.pop()
        if self.mcq_depth is not None and len(self.stack) == self.mcq_depth:
            if self.mcq_right != 1:
                self.err("a quick check has %d right answers (needs 1)" % self.mcq_right)
            self.mcq_depth = None


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def pages_of(subject):
    """[(NN, title, unit, [(num, name)])] from the taxonomy, in order."""
    with open(os.path.join(SITE, "data", subject + ".json"), encoding="utf-8") as f:
        tax = json.load(f)["taxonomy"]
    pages, unit_names = {}, {}
    for e in tax:
        num = e["code"][len(SUBJECTS[subject]["prefix"]):]
        sec = int(num.split(".")[0])
        title = re.sub(r"^(Section|Topic) \d+:?\s*", "", e["topic"])
        pages.setdefault(sec, {"title": title, "unit": e["unit"], "codes": []})["codes"].append((num, e["text"]))
        unit_names[e["unit"]] = e["unit_name"]
    return [(n, p["title"], p["unit"], p["codes"]) for n, p in sorted(pages.items())], unit_names


def front_matter(text, name, errors):
    m = re.match(r"\s*<!--(.*?)-->", text, flags=re.S)
    meta = {}
    if m:
        for line in m.group(1).strip().splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip().lower()] = v.strip()
        text = text[m.end():]
    for k in ("title", "description", "blurb"):
        if not meta.get(k):
            errors.append("%s: front matter has no %s" % (name, k))
    return meta, text.strip()


def strip_comments(text):
    """The writer's coverage notes go, and so does the heading over the quick checks: each check
    already carries the label \"Quick check\" (js/script.js), so the heading only said it twice."""
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"<h3 class=\"sub-title\">\s*Quick checks?\s*</h3>\s*", "", text)
    return text.strip()


PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title} · {board} {label} notes · IAL Prep</title>
<link rel="canonical" href="https://ialprep.com/notes/{s}/{stem}">
<meta name="description" content="{desc}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="IAL Prep">
<meta property="og:title" content="{title} · {board} {label} notes">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="https://ialprep.com/notes/{s}/{stem}">
<meta property="og:image" content="https://ialprep.com/assets/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="IAL Prep: International AS and A Level revision">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../../assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../../css/control.css?v=20261216-ui1">
<link rel="stylesheet" href="../../css/styles.css?v=20261205-w1">
<link rel="stylesheet" href="../../css/nav.css?v=20261216-ui1">
<link rel="stylesheet" href="../../css/csnotes.css?v={v}">
<link rel="stylesheet" href="../../css/coderun.css?v={v}">
<link rel="stylesheet" href="../../css/cswidgets.css?v={v}">
<script src="../../js/sitemap.js?v={v}"></script>
<script src="../../js/notes-{s}.js?v={v}"></script>
<script src="../../js/script.js?v=20261216-ui1" defer></script>
<script src="../../js/coderun.js?v={v}" defer></script>
<script src="../../js/cswidgets.js?v={v}" defer></script>
    <script src="../../js/theme.js?v=20261216-ui1"></script>
    <script src="../../js/motion.js?v=20261114-d5"></script>
    <script src="../../js/nav.js?v=20261216-ui1" defer></script>
<script src="../../js/control.js?v=20261216-ite1" defer></script>
</head>
<body>
<nav class="sidebar"></nav>
<main class="content">
<div class="page">
{body}
</div>
</main>
</body>
</html>
"""


def build(subject, check_only):
    cfg = SUBJECTS[subject]
    pages, unit_names = pages_of(subject)
    errors, skipped, built = [], [], []
    out_dir = os.path.join(SITE, "notes", subject)
    if not check_only:
        os.makedirs(out_dir, exist_ok=True)
    anchors = {}        # spec number -> "notes/<s>/<stem>#sp-1-1"
    for sec, title, unit, codes in pages:
        folder = os.path.join(SRC, subject, "%02d" % sec)
        need = ["intro.html"] + [num + ".html" for num, _ in codes]
        missing = [f for f in need if not os.path.exists(os.path.join(folder, f))]
        if missing:
            skipped.append("%02d %s (no %s)" % (sec, title, ", ".join(missing)))
            continue
        with open(os.path.join(folder, "intro.html"), encoding="utf-8") as f:
            meta, intro = front_matter(f.read(), "%s/%02d/intro.html" % (subject, sec), errors)
        parts = [intro]
        for num, _name in codes:
            name = "%s/%02d/%s.html" % (subject, sec, num)
            with open(os.path.join(folder, num + ".html"), encoding="utf-8") as f:
                frag = strip_comments(f.read())
            c = Check(name)
            c.feed(frag)
            c.close()
            for left in c.stack:
                if left not in SVG_VOID:
                    c.errors.append("%s: <%s> is never closed" % (name, left))
            want = "sp-" + num.replace(".", "-")
            if c.h2 != [want]:
                c.errors.append("%s: needs exactly one <h2> with id %s (found %s)" % (name, want, c.h2))
            if 'class="mcq"' not in frag:
                c.errors.append("%s: no quick check" % name)
            errors += c.errors
            parts.append(frag)
        stem = "%02d-%s" % (sec, slug(title))
        for num, _ in codes:
            anchors[num] = "notes/%s/%s#sp-%s" % (subject, stem, num.replace(".", "-"))
        body = ('<h1 class="main-title">%s</h1>\n%s\n<nav class="toc"></nav>\n\n%s'
                % (html.escape(meta.get("title") or title), parts[0], "\n\n".join(parts[1:])))
        built.append((sec, unit, stem + ".html", meta.get("title") or title, meta.get("blurb") or ""))
        if not check_only:
            page = PAGE.format(title=html.escape(meta.get("title") or title), board=cfg["board"], label=cfg["label"],
                               s=subject, stem=stem, desc=html.escape(meta.get("description") or "", quote=True),
                               v=V, body=body)
            with open(os.path.join(out_dir, stem + ".html"), "w", encoding="utf-8", newline="\n") as f:
                f.write(page)
    print("%s: %d of %d pages built%s" % (subject, len(built), len(pages), " (check only)" if check_only else ""))
    for s in skipped:
        print("  not written yet:", s)
    for e in errors:
        print("  PROBLEM", e)
    if check_only:
        return len(errors)

    # The notes home.
    home = ('<div class="home-hero"><div class="hero-text">\n<h1 class="main-title">%s</h1>\n'
            '<p class="IntroductionText">%s</p>\n'
            '<p class="explanation">To practise, use the <a href="../../questions?s=%s">%s question bank</a>. '
            'To write and run your own code, open the <a href="../../lab?s=%s">code lab</a>.</p>\n</div></div>\n\n'
            '<h2 class="section-title">%ss</h2>\n<p class="explanation">%s</p>\n<div class="unit-grid" data-fill="units"></div>'
            % (cfg["logo"], cfg["home"], subject, cfg["label"], subject, cfg["word"], cfg["levels"]))
    with open(os.path.join(out_dir, "index.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(PAGE.format(title=cfg["logo"], board=cfg["board"], label=cfg["label"], s=subject, stem="",
                            desc=html.escape(re.sub(r"<[^>]+>", "", cfg["home"]), quote=True), v=V, body=home)
                .replace("<title>%s · " % cfg["logo"], "<title>").replace(" notes · IAL Prep</title>", " notes · IAL Prep</title>"))

    # The menu: the subject's notes list in js/sitemap.js.
    groups = []
    for unit in sorted(cfg["units"]):
        mine = [b for b in built if b[1] == unit]
        if not mine:
            continue
        level, code = cfg["units"][unit]
        rows = ",\n".join("          [%s, %s, %s]" % (json.dumps(b[2]), json.dumps(b[3], ensure_ascii=False),
                                                       json.dumps(b[4], ensure_ascii=False)) for b in mine)
        groups.append("      {\n        level: %s, unit: %s, code: %s, name: %s,\n        pages: [\n%s\n        ]\n      }"
                      % (json.dumps(level), json.dumps("%s %d" % (cfg["unit_word"], unit)), json.dumps(code),
                         json.dumps(unit_names[unit], ensure_ascii=False), rows))
    block = ("    // notes:%s:start (written by tools/notes/build-cs-it-notes.py)\n"
             "    notesHome: 'notes/%s/index.html',\n    notesDir: 'notes/%s/',\n    lab: true,\n    notes: [\n%s\n    ],\n"
             "    // notes:%s:end\n" % (subject, subject, subject, ",\n".join(groups), subject))
    path = os.path.join(SITE, "js", "sitemap.js")
    with open(path, encoding="utf-8", newline="") as f:
        js = f.read()
    nl = "\r\n" if "\r\n" in js else "\n"
    block = block.replace("\n", nl)
    marked = re.compile(r"    // notes:%s:start.*?// notes:%s:end\r?\n" % (subject, subject), flags=re.S)
    if marked.search(js):
        js = marked.sub(lambda m: block, js)
    else:
        m = re.search(r"\n  %s: \{.*?unitPages: false,\r?\n" % subject, js, flags=re.S)
        if not m:
            sys.exit("js/sitemap.js: cannot find the %s entry" % subject)
        js = js[:m.end()] + block + js[m.end():]
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(js)

    # The bank's links to the notes, and the notes' links to the bank.
    counts, names = {}, {}
    xpath = os.path.join(EXTRA, "data", subject + ".json")
    if os.path.exists(xpath):
        with open(xpath, encoding="utf-8") as f:
            items = json.load(f)["items"]
        text = {num: name for _s, _t, _u, codes in pages for num, name in codes}
        for it in items:
            code = it.get("topic") or ""
            num = code[len(cfg["prefix"]):]
            counts[code] = counts.get(code, 0) + 1
            if num in anchors and it.get("path"):
                names[" > ".join(it["path"])] = [code, text[num], anchors[num]]
    with open(os.path.join(SITE, "data", "specnames-%s.json" % subject), "w", encoding="utf-8") as f:
        json.dump(names, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(SITE, "data", "notes-links-%s.json" % subject), "w", encoding="utf-8") as f:
        json.dump({"codes": {k: [v, 0] for k, v in sorted(counts.items())}, "cp": {}}, f, separators=(",", ":"))
    print("  menu, home, %d bank links, %d question counts written" % (len(names), len(counts)))
    return len(errors)


def main():
    subjects = [a for a in sys.argv[1:] if a in SUBJECTS] or list(SUBJECTS)
    bad = sum(build(s, "--check" in sys.argv) for s in subjects)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
