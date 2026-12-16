"""Serve the site locally the way Cloudflare Pages serves ialprep.com.

    python tools/serve.py            # http://127.0.0.1:8771/
    python tools/serve.py 8800       # another port

Unlike `python -m http.server`, this follows the same address rules as the live site, so links
without ".html" work in a local preview:

- /questions serves questions.html, and /questions.html redirects (308) to /questions;
- /pages/ serves pages/index.html, /pages redirects to /pages/, /pages/index.html to /pages/;
- /pages/Motion/ redirects to /pages/Motion;
- an address with no file gets 404.html with status 404;
- /paper-pdf/<release>/<file>.pdf (a Cloudflare Pages Function on the live site) redirects to the
  file's Google Drive page when data/drive-pdfs.json lists it, else to the same address on
  ialprep.com (served from Cloudflare R2);
- the rules in _redirects: a "200" rule serves another folder's files at its address, a "301" or
  "302" rule redirects (/og/questions to /questions), "/a/*" and ":splat" as on Cloudflare;
- /_xbank/... serves the extra bank's upload folder (tools/deploy-extra-bank.py; IALQ_EXTRA, or
  "ialprep-bank" beside the repository), which the question bank and the IT past papers page read
  on a local address in place of ialprep-bank.pages.dev: a local preview shows what is in the
  folder, before it is uploaded;
- /explainer/<id>.mp4 and its cover /explainer/<id>.jpg (a Pages Function on the live site, reading
  them from R2) come straight from the video maker's out/ folder (EXPLAINERS_OUT, or the usual
  places below), the video with byte ranges so the player can seek; one that is not there redirects
  to ialprep.com.
"""
import http.server
import json
import os
import re
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAPER_PDF = 'https://ialprep.com/paper-pdf/'
EXPLAINER = 'https://ialprep.com/explainer/'
EXPLAINERS_OUT = next((d for d in [
    os.environ.get('EXPLAINERS_OUT', ''),
    os.path.join(ROOT, '..', 'IALqBank_D', 'explainers', 'out'),
    os.path.join(ROOT, '..', 'IALqBank_Move', 'IALqBank_D', 'explainers', 'out'),
    'D:/IALqBank_D/explainers/out',
] if d and os.path.isdir(d)), None)


EXTRA_BANK = os.environ.get('IALQ_EXTRA') or os.path.join(os.path.dirname(ROOT), 'ialprep-bank')


def read_rules():
    """The rules in _redirects, in order, as (source, destination, status): "/a/* /b/:splat 200"
    serves /b/... at /a/..., "/a/* /:splat 301" and "/a /b 301" redirect."""
    out = []
    try:
        with open(os.path.join(ROOT, '_redirects'), encoding='utf-8') as f:
            for line in f:
                parts = line.split()
                if len(parts) == 3 and not parts[0].startswith('#') and parts[2] in ('200', '301', '302', '308'):
                    out.append((parts[0], parts[1], int(parts[2])))
    except OSError:
        pass
    return out


def match_rule(path):
    """The first _redirects rule for this path: (destination with the splat filled in, status), or None."""
    for src, dest, status in RULES:
        if src.endswith('*'):
            if path.startswith(src[:-1]):
                return dest.replace(':splat', path[len(src) - 1:]), status
        elif path == src:
            return dest, status
    return None


RULES = read_rules()


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def redirect(self, location, code=308):
        self.send_response(code)
        self.send_header('Location', location)
        self.send_header('Content-Length', '0')
        self.end_headers()

    def serve_file(self, rel, status=200):
        full = os.path.join(ROOT, rel)
        with open(full, 'rb') as f:
            body = f.read()
        self.send_response(status)
        self.send_header('Content-Type', self.guess_type(full))
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def serve_video(self, full):
        """An mp4 with byte ranges (206), as the live site's /explainer/ function gives it."""
        size = os.path.getsize(full)
        start, end = 0, size - 1
        m = re.fullmatch(r'bytes=(\d*)-(\d*)', self.headers.get('Range', '') or '')
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                start = int(m.group(1))
                end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
            else:
                start = max(0, size - int(m.group(2)))
            if start > end:
                self.send_response(416)
                self.send_header('Content-Range', 'bytes */%d' % size)
                self.end_headers()
                return
            self.send_response(206)
            self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, end, size))
        else:
            self.send_response(200)
        self.send_header('Content-Type', 'video/mp4')
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(end - start + 1))
        self.end_headers()
        if self.command == 'HEAD':
            return
        with open(full, 'rb') as f:
            f.seek(start)
            left = end - start + 1
            try:
                while left > 0:
                    chunk = f.read(min(1 << 20, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
            except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
                pass      # the player moved on (seeking closes the old request)

    def route(self):
        parts = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parts.path)
        query = ('?' + parts.query) if parts.query else ''
        if '..' in path.split('/'):
            return self.serve_file('404.html', 404)

        if path.startswith('/paper-pdf/'):
            # As the live function: a file in data/drive-pdfs.json opens on Google Drive, the rest on ialprep.com (R2).
            key = path[len('/paper-pdf/'):]
            try:
                with open(os.path.join(ROOT, 'data', 'drive-pdfs.json'), encoding='utf-8') as f:
                    drive_id = json.load(f).get(key)
            except (OSError, ValueError):
                drive_id = None
            if drive_id:
                return self.redirect('https://drive.google.com/file/d/' + drive_id + '/view', 302)
            return self.redirect(PAPER_PDF + key, 302)

        if path.startswith('/_xbank/'):
            # The extra bank's folder, as ialprep-bank.pages.dev serves it.
            local = os.path.join(EXTRA_BANK, *path[len('/_xbank/'):].split('/'))
            if not os.path.isfile(local):
                self.send_response(404)
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            with open(local, 'rb') as f:
                body = f.read()
            self.send_response(200)
            self.send_header('Content-Type', self.guess_type(local))
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(body)
            return

        if path.startswith('/explainer/'):
            name = path[len('/explainer/'):]
            local = EXPLAINERS_OUT and os.path.join(EXPLAINERS_OUT, name)
            if re.fullmatch(r'[a-z]+-[A-Za-z0-9.-]+\.mp4', name) and local and os.path.isfile(local):
                return self.serve_video(local)
            if re.fullmatch(r'[a-z]+-[A-Za-z0-9.-]+\.jpg', name) and local and os.path.isfile(local):
                with open(local, 'rb') as f:      # the video's cover picture
                    body = f.read()
                self.send_response(200)
                self.send_header('Content-Type', 'image/jpeg')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                if self.command != 'HEAD':
                    self.wfile.write(body)
                return
            return self.redirect(EXPLAINER + name, 302)

        # _redirects: a "200" rule serves another path's file at this address, the others redirect,
        # as Cloudflare does (the query string goes along).
        rule = match_rule(path)
        if rule and rule[1] != 200:
            return self.redirect(rule[0] + query, rule[1])
        if rule:
            path = rule[0]
        self.not_found = '404.html'

        rel = path.lstrip('/')
        full = os.path.join(ROOT, rel)

        if rel.endswith('index.html'):
            return self.redirect('/' + rel[:-len('index.html')] + query)
        if rel.endswith('.html') and os.path.isfile(full):
            return self.redirect('/' + rel[:-len('.html')] + query)
        if rel == '' or os.path.isdir(full):
            if rel and not rel.endswith('/'):
                return self.redirect('/' + rel + '/' + query)
            if os.path.isfile(os.path.join(full, 'index.html')):
                return self.serve_file(os.path.join(rel, 'index.html'))
            return self.serve_file(self.not_found, 404)
        if rel.endswith('/') and os.path.isfile(os.path.join(ROOT, rel[:-1] + '.html')):
            return self.redirect('/' + rel[:-1] + query)
        if os.path.isfile(full + '.html'):
            return self.serve_file(rel + '.html')
        if os.path.isfile(full):
            return self.serve_file(rel)
        return self.serve_file(self.not_found, 404)

    def do_GET(self):
        self.route()

    def do_HEAD(self):
        self.route()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8771
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler)
    print('IAL Prep on http://127.0.0.1:%d/ (Ctrl+C to stop)' % port)
    server.serve_forever()
