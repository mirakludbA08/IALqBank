"""Write data/explainers.json: the explainer video (or "in progress") for every notes spec point.

    python tools/build-explainers.py <explainers folder>            # only videos uploaded to R2
    python tools/build-explainers.py <explainers folder> --local    # every video made (local preview)

<explainers folder> is the video maker's folder (D:/IALqBank_D/explainers on the old PC): its
manifest.json lists every notes point (page, anchor, id), out/<id>.mp4 are the finished videos and
work/<id>/cues.json holds each one's length. A video counts as ready once it is listed in
out/.r2-uploaded.tsv (written by tools/upload-explainers-r2.sh), so the live site never points at a
video that is not in the bucket; --local marks every finished video ready instead, for
`python tools/serve.py`, which plays them straight from out/.

js/script.js reads the file on every notes page: a ready point gets a "Watch the explainer" button
that opens the player, the others a quiet "Explainer video: in progress" line. A video plays from
YouTube when data/explainers-youtube.json gives it a YouTube id ({"bio-6.7": "dQw4w9WgXcQ"}; such a
video counts as ready even if it was never uploaded to R2), otherwise from R2 through
functions/explainer/[[path]].js. Adding a video is: make it, upload it (R2 or YouTube), run this, push.

An R2 video's entry also carries a version: its uploaded size in base 36. The player asks for
explainer/<id>.mp4?v=<version> (and the cover with the same ?v=), and Cloudflare caches each address
separately for a day, so a remade video (a new size) gets a new address and shows at once instead of
the old cached copy.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UNIT_VIDEO_SUBJECTS = {'chemistry'}      # subjects whose spec point videos gave way to unit videos


def base36(n):
    digits = '0123456789abcdefghijklmnopqrstuvwxyz'
    s = ''
    while True:
        n, r = divmod(n, 36)
        s = digits[r] + s
        if not n:
            return s


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    local = '--local' in sys.argv
    if not args:
        sys.exit(__doc__)
    src = args[0]
    manifest = json.load(open(os.path.join(src, 'manifest.json'), encoding='utf-8'))
    out = os.path.join(src, 'out')
    uploaded = {}             # id -> size of its last upload (the copy R2 holds now)
    log = os.path.join(out, '.r2-uploaded.tsv')
    if os.path.exists(log):
        for line in open(log, encoding='utf-8'):
            if line.strip():
                pid, size = line.rstrip('\n').split('\t')[:2]
                uploaded[pid] = int(size)

    yt = {}
    ytfile = os.path.join(ROOT, 'data', 'explainers-youtube.json')
    if os.path.exists(ytfile):
        yt = {k: v for k, v in json.load(open(ytfile, encoding='utf-8')).items() if not k.startswith('_')}

    # Spec points a unit video covers (data/unit-videos.json: run tools/build-unit-videos.py first).
    # Their old spec point videos come off the site and R2 when the unit video goes up (the owner's
    # rule, 2026-12-03), so they are listed as "in progress" like chemistry's.
    covered = set()
    uvfile = os.path.join(ROOT, 'data', 'unit-videos.json')
    if os.path.exists(uvfile):
        for u in json.load(open(uvfile, encoding='utf-8')).get('units', []):
            covered.update((c[3], c[4]) for c in u['chapters'] if c[3] and c[4])

    pages, ready = {}, 0
    for p in manifest:
        pid = p['id']
        # Chemistry's spec point videos were taken down for the long unit videos (the owner's call,
        # 2026-12-02): its points show "in progress" here, and js/script.js puts a unit video's chapter
        # under every spec point it covers (data/unit-videos.json, tools/build-unit-videos.py).
        if p['subject'] in UNIT_VIDEO_SUBJECTS or (p['page'].removesuffix('.html'), p['anchor']) in covered:
            pages.setdefault(p['page'].removesuffix('.html'), {})[p['anchor']] = [pid, 0]
            continue
        made = os.path.exists(os.path.join(out, pid + '.mp4'))
        is_ready = (made and (local or pid in uploaded)) or pid in yt
        secs = 0
        if is_ready:
            cues = os.path.join(src, 'work', pid, 'cues.json')
            try:
                secs = max(1, round(json.load(open(cues, encoding='utf-8'))['dur']))
            except (OSError, ValueError, KeyError):
                secs = 1          # length unknown: still ready, the button just shows no time
            ready += 1
        page = p['page'][:-5] if p['page'].endswith('.html') else p['page']
        if pid in yt:
            entry = [pid, secs, yt[pid]]
        elif is_ready:
            size = os.path.getsize(os.path.join(out, pid + '.mp4')) if local else uploaded[pid]
            entry = [pid, secs, '', base36(size)]
        else:
            entry = [pid, secs]
        pages.setdefault(page, {})[p['anchor']] = entry

    data = {'_': 'Built by tools/build-explainers.py. [video id, seconds, YouTube id or "", version for ?v=]; 0 seconds = in progress.',
            'base': 'explainer/', 'pages': pages}
    dest = os.path.join(ROOT, 'data', 'explainers.json')
    with open(dest, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{dest}: {len(manifest)} spec points on {len(pages)} pages, {ready} ready'
          + (' (local preview: every finished video)' if local else ' (uploaded to R2)'))


if __name__ == '__main__':
    main()
