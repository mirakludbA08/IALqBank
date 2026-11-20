"""Google AdSense on every page: puts the AdSense loader script in each page's <head>, just
before </head>.

Run from the repository root after adding pages by hand:

    python tools/adsense_head.py

It is safe to run again: a loader written earlier is replaced, not added twice.
tools/build-unit-pages.py and tools/build-maths-notes.py write TAG into the pages they build, so
rebuilt pages keep it. tools/notes/build-pdfs.mjs and build-bank-pdfs.mjs block the ad requests,
so no ads end up in the PDFs.
"""
import glob
import io
import re

CLIENT = 'ca-pub-6344085376029811'
TAG = ('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=%s" '
       'crossorigin="anonymous"></script>' % CLIENT)

SKIP_DIRS = ('tools', 'docs', 'node_modules', 'bank-pdfs-preview', 'reports', 'sample-control')

OLD = re.compile(r'[ \t]*<script\b[^>]*adsbygoogle\.js[^>]*>\s*</script>[ \t]*\r?\n?')
END = re.compile(r'([ \t]*)[^\r\n]*\r?\n([ \t]*)</head>', re.I)


def apply(html):
    """The page with the loader as the last line of its <head>."""
    html = OLD.sub('', html)
    m = END.search(html)
    if not m:
        return html
    nl = '\r\n' if '\r\n' in html[:2000] else '\n'
    at = m.start(2)
    return html[:at] + m.group(1) + TAG + nl + html[at:]


def pages():
    out = []
    for f in glob.glob('**/*.html', recursive=True):
        f = f.replace('\\', '/')
        if f.split('/')[0] not in SKIP_DIRS:
            out.append(f)
    return sorted(out)


def main():
    changed = 0
    for f in pages():
        s = io.open(f, encoding='utf-8', newline='').read()
        t = apply(s)
        if t != s:
            io.open(f, 'w', encoding='utf-8', newline='').write(t)
            changed += 1
    print('AdSense loader written on %d pages' % changed)


if __name__ == '__main__':
    main()
