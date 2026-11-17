"""Formula sheets for each unit: the sheet Pearson gives in that unit's exam, as a PDF to save or
print, as page pictures for the question bank's formula sheet panel, and as data/formulae.json, which
the bank (js/formulae.js) and the unit pages (tools/build-unit-pages.py) read.

    python tools/build-formula-sheets.py

Sources, all Pearson's own:
- Physics: the "List of data, formulae and relationships" printed at the back of every paper. Taken
  from each unit's newest main paper in D:/IALqBank_D/_release/physics, cropped to the paper's frame.
- Chemistry: the Data Booklet (Issue 1, March 2019) used in WCH12, WCH14 and WCH15, from
  qualifications.pearson.com (Teaching and learning materials). WCH11, WCH13 and WCH16 papers print
  only the Periodic Table on the back cover; the booklet's own table page is used for them.
- Maths: Mathematical Formulae and Statistical Tables (Issue 2, January 2021), from
  qualifications.pearson.com (Specification and sample assessments). Each unit gets its own section
  first, then the sections the booklet says it "may also require". D1 papers use no booklet.
- Biology: no sheet is given in Biology exams, so there is nothing for it.

Stored copies of the two booklets: D:/IALqBank_D/formula-sheets/.
"""
import io
import json
import os
import re
import sys

import pymupdf
from PIL import Image, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
RELEASE = 'D:/IALqBank_D/_release'
STORE = 'D:/IALqBank_D/formula-sheets'
CHEM_BOOK = STORE + '/IAL-Chemistry-2018-Data-Booklet-Issue-1.pdf'
MATHS_BOOK = STORE + '/IAL-Mathematics-Formula-Book-Issue-2.pdf'
CHEM_URL = 'https://qualifications.pearson.com/content/dam/pdf/International%20Advanced%20Level/Chemistry/2018/Teaching-and-Learning-Materials/IAL_Chemistry%202018_Data_booklet_Issue_1_March%202019.pdf'
MATHS_URL = 'https://qualifications.pearson.com/content/dam/pdf/International%20Advanced%20Level/Mathematics/2018/Specification-and-Sample-Assessment/IAL-Mathematics-Formula-Book.pdf'

IMG_W = 1100          # page pictures: this many pixels wide at most
MONTHS = {'Jan': 1, 'Feb': 2, 'Mar': 3, 'Apr': 4, 'May': 5, 'Jun': 6, 'Oct': 10, 'Nov': 11}
MONTH_NAME = {1: 'January', 5: 'May', 6: 'June', 10: 'October', 11: 'November'}

# Maths: booklet page numbers (1-based PDF pages) of each unit's own section, and the units the
# booklet says a candidate "may also require" (Issue 2 wording).
MATHS_OWN = {
    'P1': [9], 'P2': [9], 'P3': [10, 11], 'P4': [11],
    'FP1': [12], 'FP2': [13], 'FP3': [14, 15, 16, 17],
    'M1': [19], 'M2': [19], 'M3': [19],
    'S1': [20, 21, 22, 23], 'S2': [24, 25, 26, 27, 28, 29, 30], 'S3': [31, 32, 33, 34],
}
MATHS_ALSO = {
    'P1': [], 'P2': [], 'P3': ['P1', 'P2'], 'P4': ['P1', 'P2', 'P3'],
    'FP1': ['P1', 'P2'], 'FP2': ['FP1', 'P1', 'P2', 'P3', 'P4'], 'FP3': ['FP1', 'P1', 'P2', 'P3', 'P4'],
    'M1': ['P1', 'P2'], 'M2': ['P1', 'P2', 'P3', 'P4'], 'M3': ['M2', 'P1', 'P2', 'P3', 'P4'],
    'S1': ['P1', 'P2'], 'S2': ['S1', 'P1', 'P2', 'P3', 'P4'], 'S3': ['S1', 'S2', 'P1', 'P2', 'P3', 'P4'],
}
MATHS_CODES = {
    'P1': 'WMA11', 'P2': 'WMA12', 'P3': 'WMA13', 'P4': 'WMA14', 'FP1': 'WFM01', 'FP2': 'WFM02', 'FP3': 'WFM03',
    'M1': 'WME01', 'M2': 'WME02', 'M3': 'WME03', 'S1': 'WST01', 'S2': 'WST02', 'S3': 'WST03',
}
CHEM_BOOKLET_UNITS = ['2', '4', '5']
CHEM_PAGES = [6, 7, 8, 9, 10, 11]      # constants, IR, NMR, electronegativities and indicators, E values, Periodic Table
CHEM_TABLE = 11


def say(*a):
    print(*a, flush=True)


def names(units):
    """"P1, P2 and P3"."""
    return units[0] if len(units) == 1 else ', '.join(units[:-1]) + ' and ' + units[-1]


def newest_paper(code):
    """(path, "June 2026") of the newest main (not regional "A") paper of a unit."""
    best = None
    for f in os.listdir(RELEASE + '/physics'):
        m = re.match(r'^%s_([A-Za-z]{3})(\d{4})_QP\.pdf$' % code, f)
        if m and m.group(1) in MONTHS:
            key = (int(m.group(2)), MONTHS[m.group(1)])
            if not best or key > best[0]:
                best = (key, f)
    if not best:
        sys.exit('no paper for ' + code)
    (year, month), f = best
    return RELEASE + '/physics/' + f, '%s %d' % (MONTH_NAME.get(month, month), year)


def frame(page):
    """The paper's grey answer frame on a page (the largest drawn rectangle), a little inside it."""
    best = None
    for d in page.get_drawings():
        r = d['rect']
        if r.width > 380 and r.height > 500 and (not best or r.width * r.height > best.width * best.height):
            best = r
    if not best:
        return page.rect
    return pymupdf.Rect(best.x0 + 4, best.y0 + 4, best.x1 - 4, best.y1 - 4)


def blank(page, clip):
    words = [w[4] for w in page.get_text('words', clip=clip)]
    text = ' '.join(words)
    return 'BLANK' in text and len(text) < 40


def trim(im, pad):
    """The picture cut to what is printed on it, with pad pixels of white round it."""
    bg = Image.new('RGB', im.size, (255, 255, 255))
    diff = ImageChops.difference(im, bg).convert('L').point(lambda v: 255 if v > 24 else 0)
    box = diff.getbbox()
    if not box:
        return im
    x0, y0, x1, y1 = box
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def picture(page, clip, out, rotate=0, cut=True):
    """Write one page (or part of it) as a WebP picture IMG_W wide at most; returns [w, h]."""
    zoom = IMG_W / (clip.height if rotate in (90, 270) else clip.width) * 1.0
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom).prerotate(rotate), clip=clip, alpha=False)
    im = Image.open(io.BytesIO(pix.tobytes('png'))).convert('RGB')
    if cut:
        im = trim(im, 28)
    if im.width > IMG_W:
        im = im.resize((IMG_W, round(im.height * IMG_W / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, 'WEBP', quality=82, method=6)
    return [im.width, im.height]


def save_pdf(doc, out):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    doc.set_metadata({'title': os.path.basename(out), 'author': 'Pearson Education Limited', 'producer': 'IAL Prep'})
    # The papers' pages carry XMP metadata on every image and form (over 1 MB in a 7-page list).
    doc.del_xml_metadata()
    for x in range(1, doc.xref_length()):
        try:
            if doc.xref_get_key(x, 'Metadata')[0] != 'null':
                doc.xref_set_key(x, 'Metadata', 'null')
        except Exception:
            pass
    try:
        doc.subset_fonts()
    except Exception as err:     # a font that cannot be cut down stays whole
        say('  (fonts kept whole: %s)' % err)
    doc.save(out, garbage=4, deflate=True, deflate_images=True, deflate_fonts=True)
    return os.path.getsize(out)


def entry(**kw):
    return {k: v for k, v in kw.items() if v not in (None, [], '')}


# ---------------------------------------------------------------- physics

def physics():
    units = {}
    for n in '123456':
        code = 'WPH1' + n
        path, when = newest_paper(code)
        src = pymupdf.open(path)
        start = next(i for i, p in enumerate(src) if i > 0 and 'List of data, formulae and relationships' in p.get_text())
        out = pymupdf.open()
        pages = []
        for i in range(start, len(src)):
            p = src[i]
            clip = frame(p)
            if blank(p, clip):
                continue
            dst = out.new_page(width=clip.width, height=clip.height)
            dst.show_pdf_page(dst.rect, src, i, clip=clip)
            img = 'img/formulae/physics/%s-%d.webp' % (code, len(pages) + 1)
            pages.append({'img': img, 'size': picture(p, clip, img, cut=False)})
        pdf = 'pdf/formulae/physics/%s.pdf' % code
        size = save_pdf(out, pdf)
        units[n] = entry(code=code, label='Formula sheet', title='List of data, formulae and relationships', pdfPages=len(pages),
                         about='Printed at the back of every %s paper. This copy is from the %s paper.' % (code, when),
                         pdf=pdf, bytes=size, pages=pages)
        say('physics', code, when, len(pages), 'pages', size // 1024, 'KB')
    return {'name': 'List of data, formulae and relationships', 'units': units}


# ---------------------------------------------------------------- chemistry

def chemistry():
    book = pymupdf.open(CHEM_BOOK)
    # The booklet as Pearson prints it, for the units that use it (an unmarked copy, as in the exam).
    whole = 'pdf/formulae/chemistry/data-booklet.pdf'
    out = pymupdf.open()
    out.insert_pdf(book)
    whole_size = save_pdf(out, whole)
    pages = []
    for n in CHEM_PAGES:
        p = book[n - 1]
        img = 'img/formulae/chemistry/data-booklet-%d.webp' % n
        # Without the footer line ("IAL Chemistry 2018 ... 6 of 12"); the Periodic Table is printed
        # sideways, so it is turned upright for a screen.
        foot = min([r.y0 for r in p.search_for('IAL Chemistry 2018')] + [p.rect.height]) - 4
        pages.append({'img': img, 'size': picture(p, pymupdf.Rect(0, 0, p.rect.width, foot), img, rotate=90 if n == CHEM_TABLE else 0)})
    table_img = pages[-1]
    # The Periodic Table alone, upright, for the units whose papers print only it.
    table = 'pdf/formulae/chemistry/periodic-table.pdf'
    src = book[CHEM_TABLE - 1].rect
    out = pymupdf.open()
    dst = out.new_page(width=src.height, height=src.width)
    dst.show_pdf_page(dst.rect, book, CHEM_TABLE - 1, rotate=-90)
    table_size = save_pdf(out, table)
    units = {}
    for n in '123456':
        code = 'WCH1' + n
        if n in CHEM_BOOKLET_UNITS:
            units[n] = entry(code=code, label='Data booklet', title='Data Booklet', pdfPages=len(book),
                             about='Pearson\'s Data Booklet (Issue 1, March 2019), given in WCH12, WCH14 and WCH15 exams. It ends with the Periodic Table.',
                             pdf=whole, bytes=whole_size, pages=pages, source=CHEM_URL)
        else:
            units[n] = entry(code=code, label='Periodic table', title='The Periodic Table of Elements', pdfPages=1,
                             about='Printed on the back cover of every %s paper. %s exams have no Data Booklet.' % (code, code),
                             pdf=table, bytes=table_size, pages=[table_img], source=CHEM_URL)
    say('chemistry', whole_size // 1024, 'KB booklet,', table_size // 1024, 'KB table')
    return {'name': 'Data Booklet', 'units': units}


# ---------------------------------------------------------------- maths

def maths():
    book = pymupdf.open(MATHS_BOOK)
    whole = 'pdf/formulae/maths/formulae-and-statistical-tables.pdf'
    out = pymupdf.open()
    out.insert_pdf(book)
    whole_size = save_pdf(out, whole)
    pics = {}

    def pic(n):
        if n not in pics:
            p = book[n - 1]
            # Without the running line ("Pearson Edexcel ... Mathematical Formulae and Statistical
            # Tables - Issue 2") and the page number, at the top or foot of the page.
            h = p.rect.height
            runs = [r for r in p.search_for('Pearson Edexcel International') + p.search_for('Statistical Tables')
                    if r.y1 < 90 or r.y0 > h - 120]
            nums = [b[:4] for b in p.get_text('words') if re.fullmatch(r'\d{1,2}', b[4]) and (b[3] < 90 or b[1] > h - 120)]
            top = max([r.y1 for r in runs if r.y1 < 90] + [b[3] for b in nums if b[3] < 90] + [0]) + 4
            foot = min([r.y0 for r in runs if r.y0 > h - 120] + [b[1] for b in nums if b[1] > h - 120] + [h]) - 4
            clip = pymupdf.Rect(0, top, p.rect.width, foot)
            img = 'img/formulae/maths/booklet-%02d.webp' % n
            pics[n] = {'img': img, 'size': picture(p, clip, img)}
        return pics[n]

    units = {}
    for u, own in MATHS_OWN.items():
        also = []
        for a in MATHS_ALSO[u]:
            also += [n for n in MATHS_OWN[a] if n not in own and n not in also]
        also.sort()
        out = pymupdf.open()
        for n in own + also:
            out.insert_pdf(book, from_page=n - 1, to_page=n - 1)
        pdf = 'pdf/formulae/maths/%s.pdf' % MATHS_CODES[u]
        size = save_pdf(out, pdf)
        note = 'The %s formulae from Mathematical Formulae and Statistical Tables (Issue 2, January 2021), the booklet given in every %s exam.' % (u, MATHS_CODES[u])
        if u == 'M1':
            note = 'The booklet gives no formulae for M1 beyond those you are expected to know, but it says M1 may also use the P1 and P2 formulae.'
        units[u] = entry(code=MATHS_CODES[u], label='Formula booklet', title='Mathematical Formulae and Statistical Tables', pdfPages=len(own) + len(also), wholePages=len(book),
                         about=note, pdf=pdf, bytes=size, pages=[pic(n) for n in own],
                         also=[pic(n) for n in also], alsoUnits=names(MATHS_ALSO[u]) if MATHS_ALSO[u] else None,
                         whole=whole, wholeBytes=whole_size, source=MATHS_URL)
        say('maths', u, len(own), '+', len(also), 'pages', size // 1024, 'KB')
    return {'name': 'Mathematical Formulae and Statistical Tables', 'units': units}


def main():
    data = {
        'note': 'Written by tools/build-formula-sheets.py. Each unit: the sheet given in its exam.',
        'physics': physics(),
        'chemistry': chemistry(),
        'maths': maths(),
    }
    with io.open('data/formulae.json', 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    say('wrote data/formulae.json')


if __name__ == '__main__':
    main()
