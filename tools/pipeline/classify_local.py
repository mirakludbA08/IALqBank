"""Sort a subject's cut papers by topic with a local model (an OpenAI-style server, such as Qwen on
Strata or llama.cpp), writing the same _cls/<paper>.json files the classifying agents write.

Usage: python -E classify_local.py <subject> [paper id or regex ...] [--url http://127.0.0.1:8080/v1]
                                   [--model <id>] [--redo]

It is the standby for the agents: it needs no Claude, and it can be stopped and started again at any
time, because a paper that already has a _cls file that passes the checks below is skipped (--redo
sorts it again). Inputs are <bank>/<subject>/_in/<paper>.txt (make_agent_inputs.py), the rules are
AGENT_PROMPT_<subject>.md and the topic list <spec>/<subject>-taxonomy.txt. A paper whose answer
fails the checks twice is left without a file and listed at the end; validate_cls.py is still the
judge of the whole set afterwards.

Checks on each answer: valid JSON; exactly the ids of the input, once each; every topic a code of
the taxonomy (or G / OFF); `also` codes valid and not the primary. Marks are taken from the input
where the model's differ in total from the question's.
"""
import json
import os
import re
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
BANK = os.environ.get("IALQ_BANK") or r"D:\IAL-drive-papers\bank"
SPEC = os.environ.get("IALQ_SPEC") or os.path.join(BANK, "spec")


def arg(name, default):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def ask(url, model, system, user):
    body = json.dumps({
        "model": model, "temperature": 0.1, "max_tokens": 12000,
        "response_format": {"type": "json_object"},
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
    }).encode("utf-8")
    req = urllib.request.Request(url.rstrip("/") + "/chat/completions", body, {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=1800) as r:
        out = json.loads(r.read().decode("utf-8"))
    text = out["choices"][0]["message"]["content"] or ""
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.S).strip()
    m = re.search(r"\{.*\}", text, flags=re.S)
    return json.loads(m.group(0) if m else text)


def problems(doc, ids, codes):
    out = []
    items = doc.get("items") if isinstance(doc, dict) else None
    if not isinstance(items, list):
        return ["no items list"]
    got = [it.get("id") for it in items]
    for i in ids:
        if got.count(i) != 1:
            out.append("id %s appears %d times" % (i, got.count(i)))
    for g in got:
        if g not in ids:
            out.append("unknown id %s" % g)
    for it in items:
        if it.get("topic") not in codes:
            out.append("%s: topic %r is not a code" % (it.get("id"), it.get("topic")))
        if not it.get("name") or not it.get("how_asked"):
            out.append("%s: name or how_asked is empty" % it.get("id"))
    return out


def tidy(doc, pid, codes):
    for it in doc["items"]:
        also = [c for c in (it.get("also") or []) if c in codes and c != it.get("topic")]
        it["also"] = list(dict.fromkeys(also))[:3]
        it["depends_on"] = [d for d in (it.get("depends_on") or []) if isinstance(d, dict) and d.get("id")]
        it["hence"] = bool(it.get("hence"))
        if not isinstance(it.get("marks"), int):
            it["marks"] = None
        it.setdefault("ms_expectation", "")
    doc["paper_id"] = pid
    return doc


def main():
    subject = sys.argv[1]
    url = arg("--url", "http://127.0.0.1:8080/v1")
    model = arg("--model", "qwen4-35b-a3b-ud-iq4_xs")
    redo = "--redo" in sys.argv
    skip = {arg("--url", None), arg("--model", None)}
    pats = [a for a in sys.argv[2:] if not a.startswith("--") and a not in skip]
    in_dir = os.path.join(BANK, subject, "_in")
    cls_dir = os.path.join(BANK, subject, "_cls")
    os.makedirs(cls_dir, exist_ok=True)
    with open(os.path.join(HERE, "AGENT_PROMPT_%s.md" % subject), encoding="utf-8") as f:
        rules = f.read()
    with open(os.path.join(SPEC, "%s-taxonomy.txt" % subject), encoding="utf-8") as f:
        tax_text = f.read()
    codes = set(re.findall(r"^(\S+)  ", tax_text, flags=re.M)) | {"G", "OFF"}
    system = (rules + "\n\n# The topic list\n\n" + tax_text +
              "\n\nYou cannot read files or pictures here: the paper's input file is in the user's message. "
              "Answer with the JSON object for that paper and nothing else.")
    papers = sorted(f[:-4] for f in os.listdir(in_dir) if f.endswith(".txt"))
    if pats:
        papers = [p for p in papers if any(re.fullmatch(x, p) or x == p for x in pats)]
    failed = []
    done = 0
    for n, pid in enumerate(papers, 1):
        out_path = os.path.join(cls_dir, pid + ".json")
        with open(os.path.join(in_dir, pid + ".txt"), encoding="utf-8") as f:
            text = f.read()
        ids = re.findall(r"\bid=(\S+)", text)
        if os.path.exists(out_path) and not redo:
            try:
                with open(out_path, encoding="utf-8") as f:
                    if not problems(json.load(f), ids, codes):
                        continue
            except ValueError:
                pass
        t0 = time.time()
        bad = None
        for attempt in (1, 2):
            user = "Paper %s. Its input file:\n\n%s" % (pid, text)
            if bad:
                user += "\n\nYour last answer was rejected: %s. Answer again with every id exactly once." % "; ".join(bad[:8])
            try:
                doc = ask(url, model, system, user)
                bad = problems(doc, ids, codes)
            except Exception as e:      # a dropped connection, or an answer that is not JSON
                bad = ["%s: %s" % (type(e).__name__, str(e)[:120])]
            if not bad:
                with open(out_path, "w", encoding="utf-8") as f:
                    json.dump(tidy(doc, pid, codes), f, ensure_ascii=False, indent=1)
                done += 1
                break
        print("[%d/%d] %s %s (%d items, %.0fs)" % (n, len(papers), pid, "ok" if not bad else "FAILED: " + bad[0], len(ids), time.time() - t0), flush=True)
        if bad:
            failed.append(pid)
    print("sorted now: %d | failed: %d %s" % (done, len(failed), " ".join(failed)))


if __name__ == "__main__":
    main()
