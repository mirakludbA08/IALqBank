"""Write data/exams.json: the date of each IAL unit's exam, from Pearson's published timetables.

Pearson publishes one timetable PDF per series (International Advanced Levels, "Examination
Timetable"), with a week-by-week view and a subject-by-subject view. Turn each PDF into text with
markitdown and pass the text here with the series it is:

    python -m markitdown ial-january-2027-final.pdf -o jan.md
    python tools/build-exams.py Jan2027 jan.md "https://qualifications.pearson.com/...final.pdf"
    python tools/build-exams.py Jun2027 sum.md "https://qualifications.pearson.com/...final.pdf"

Each run adds or replaces one series and keeps the others. Both views of the PDF are read and
must agree on every unit, or nothing is written. Series names: Jan<year>, Jun<year> (Pearson's
"Summer", May and June) and Oct<year>.

data/exams.json (read by js/plan.js, the planner, and tools/build-unit-pages.py, the unit pages):
    { "note": ..., "series": { "Jan2027": { "label": "January 2027", "status": "final",
          "source": url, "first": "2027-01-08", "last": "2027-01-25" }, ... },
      "units": { "WPH11": { "Jan2027": ["2027-01-11", "PM", 90], ... }, ... } }
Each exam is [date, "AM" or "PM" (Pearson's UK morning or afternoon session), minutes].
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'exams.json')
UNITS = (['WPH1%d' % n for n in range(1, 7)] + ['WCH1%d' % n for n in range(1, 7)] + ['WBI1%d' % n for n in range(1, 7)] +
         ['WMA11', 'WMA12', 'WMA13', 'WMA14', 'WFM01', 'WFM02', 'WFM03', 'WME01', 'WME02', 'WME03',
          'WST01', 'WST02', 'WST03', 'WDM11'])   # IT and Computer Science are Cambridge's: no dates here
MONTHS = {m: i + 1 for i, m in enumerate(['January', 'February', 'March', 'April', 'May', 'June', 'July',
                                          'August', 'September', 'October', 'November', 'December'])}
DAY = r'(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)'
WHEN = DAY + r'\s+(\d{1,2})\s+(' + '|'.join(MONTHS) + r')\s+(Morning|Afternoon)\s+(\d+h(?:\s*\d+m)?|\d+m)'
# Week view: "Monday 11 January WPH11 01 Physics Unit 1: ... Afternoon 1h 30m"
WEEK = re.compile(r'^' + DAY + r'\s+(\d{1,2})\s+(' + '|'.join(MONTHS) + r')\s+(W[A-Z]{2}\d{2})\s+01\s+.*?\s(Morning|Afternoon)\s+(\d+h(?:\s*\d+m)?|\d+m)\s*$')
# Subject view: "Physics WPH11 01 Unit 1: ... Monday 11 January Afternoon 1h 30m"
SUBJ = re.compile(r'^(?:Biology|Chemistry|Physics|Mathematics)\s+(W[A-Z]{2}\d{2})\s+01\s+.*?' + WHEN + r'\s*$')
LABEL = {'Jan': 'January', 'Jun': 'May/June', 'Oct': 'October'}


def minutes(text):
    h = re.search(r'(\d+)h', text)
    m = re.search(r'(\d+)m', text)
    return (int(h.group(1)) * 60 if h else 0) + (int(m.group(1)) if m else 0)


def parse(text, year):
    week, subj = {}, {}
    for line in text.splitlines():
        line = line.strip()
        w = WEEK.match(line)
        if w:
            day, month, code, sess, dur = w.groups()
            week[code] = ['%d-%02d-%02d' % (year, MONTHS[month], int(day)), 'AM' if sess == 'Morning' else 'PM', minutes(dur)]
        s = SUBJ.match(line)
        if s:
            code, day, month, sess, dur = s.groups()
            subj[code] = ['%d-%02d-%02d' % (year, MONTHS[month], int(day)), 'AM' if sess == 'Morning' else 'PM', minutes(dur)]
    return week, subj


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    series, path = sys.argv[1], sys.argv[2]
    source = sys.argv[3] if len(sys.argv) > 3 else ''
    m = re.fullmatch(r'(Jan|Jun|Oct)(\d{4})', series)
    if not m:
        sys.exit('Series must look like Jan2027, Jun2027 or Oct2027')
    with open(path, 'rb') as f:
        raw = f.read()
    try:
        text = raw.decode('utf-8')
    except UnicodeDecodeError:   # markitdown on Windows writes the console's code page
        text = raw.decode('cp1252', errors='replace')
    week, subj = parse(text, int(m.group(2)))
    status = 'final' if re.search(r'^\s*FINAL\s*$', text, re.M) else 'provisional' if re.search(r'PROVISIONAL', text, re.I) else 'unknown'
    found = {}
    problems = []
    for code in UNITS:
        a, b = week.get(code), subj.get(code)
        if a and b and a != b:
            problems.append('%s: week view %s, subject view %s' % (code, a, b))
        elif a or b:
            found[code] = a or b
    if problems:
        sys.exit('The two views disagree:\n  ' + '\n  '.join(problems))
    missing = [c for c in UNITS if c not in found]
    data = {'units': {}, 'series': {}}
    if os.path.exists(OUT):
        with open(OUT, encoding='utf-8') as f:
            data = json.load(f)
    data['note'] = ("Exam dates from Pearson's International Advanced Level timetables. AM and PM are Pearson's "
                    "UK morning and afternoon sessions; start times differ by country, so students check with "
                    "their exam centre. Written by tools/build-exams.py.")
    dates = sorted(v[0] for v in found.values())
    data['series'][series] = {'label': LABEL[m.group(1)] + ' ' + m.group(2), 'status': status, 'source': source,
                              'first': dates[0] if dates else None, 'last': dates[-1] if dates else None}
    for code in UNITS:
        u = data['units'].setdefault(code, {})
        if code in found:
            u[series] = found[code]
        else:
            u.pop(series, None)
    data['series'] = dict(sorted(data['series'].items(), key=lambda kv: (kv[0][3:], {'Jan': 0, 'Jun': 1, 'Oct': 2}[kv[0][:3]])))
    for code in data['units']:
        data['units'][code] = dict(sorted(data['units'][code].items(), key=lambda kv: kv[1][0]))
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps({'note': data['note'], 'series': data['series'], 'units': data['units']},
                           ensure_ascii=False, indent=1) + '\n')
    print('%s (%s): %d units%s' % (series, status, len(found), ('; not in this series: ' + ', '.join(missing)) if missing else ''))


if __name__ == '__main__':
    main()
