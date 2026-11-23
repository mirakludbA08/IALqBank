"""Write data/drive-pdfs.json: which Google Drive file each R2 PDF opens as.

    python tools/build-drive-pdfs.py <drive listing.json>

The PDFs were copied out of R2 into a "Google drive" folder arranged Subject / Unit / "Past papers"
or "Question bank PDFs" (Physics/Unit 1 - Mechanics and Materials (WPH11)/Past papers/...) and
uploaded to Drive, shared as "anyone with the link can view". The listing is read from the shared
folder (IALqBank_Move/crawl_drive_folder.py) as
[{"path": "Physics/Unit 1 - ... (WPH11)/Past papers", "name": "WPH11_Jun2026_QP.pdf", "id": "<Drive id>"}, ...];
the older flat form {"folder": "Past papers - Physics", ...} is read too.

functions/paper-pdf sends /paper-pdf/<release>/<file>.pdf to drive.google.com/file/d/<id>/view for
every file listed here and serves the rest from R2 as before, so files can move over in any order.
Prints how many of the site's PDFs (data/papers-*.json, data/bank-pdfs-*.json) are now on Drive and
names any that are not.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOLDERS = {
    'Past papers - Physics': 'papers-physics', 'Past papers - Chemistry': 'papers-chemistry',
    'Past papers - Biology': 'papers-biology', 'Past papers - Maths': 'papers-maths',
    'Question bank PDFs - Physics': 'bank-physics', 'Question bank PDFs - Chemistry': 'bank-chemistry',
    'Question bank PDFs - Biology': 'bank-biology', 'Question bank PDFs - Maths': 'bank-maths',
}


def site_pdfs():
    """Every <release>/<file> the site links to."""
    keys = set()
    def take(tag, entry):
        for k in ('qp', 'ms'):
            f = entry.get(k) if isinstance(entry, dict) else None
            if f and f.get('file'):
                keys.add(tag + '/' + f['file'])
        # extra files beside a paper (Biology Unit 5's scientific articles): {"extra": [{"file": ...}]}
        extra = entry.get('extra') if isinstance(entry, dict) else None
        for f in (extra if isinstance(extra, list) else [extra] if isinstance(extra, dict) else []):
            if isinstance(f, dict) and f.get('file'):
                keys.add(tag + '/' + f['file'])
    for s in ('physics', 'chemistry', 'biology', 'maths'):
        d = json.load(open(os.path.join(ROOT, 'data', f'papers-{s}.json'), encoding='utf-8'))
        for p in d['papers']:
            take(d['tag'], p)
        b = json.load(open(os.path.join(ROOT, 'data', f'bank-pdfs-{s}.json'), encoding='utf-8'))
        # every {"qp": {"file": ...}, "ms": {...}} anywhere in the file: topics, units, 6-markers, ...
        def walk(v):
            if isinstance(v, dict):
                take(b['tag'], v)
                for x in v.values():
                    if isinstance(x, (dict, list)):
                        walk(x)
            elif isinstance(v, list):
                for x in v:
                    walk(x)
        walk({k: v for k, v in b.items() if k not in ('subject', 'tag')})
    return keys


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    listing = json.load(open(sys.argv[1], encoding='utf-8'))
    drive, dupes = {}, []
    kinds = {'Past papers': 'papers', 'Question bank PDFs': 'bank'}
    subjects = {'physics', 'chemistry', 'biology', 'maths'}
    for row in listing:
        release = FOLDERS.get(row.get('folder', ''))
        if not release and row.get('path'):
            parts = row['path'].split('/')
            subject = next((p.lower() for p in parts if p.lower() in subjects), None)
            if subject and parts[-1] in kinds:
                release = kinds[parts[-1]] + '-' + subject
            elif subject and '6-marker PDFs' in parts:      # 6-marker PDFs/<Subject>/<Unit>/<file>
                release = 'bank-' + subject
        if not release or not row.get('name', '').lower().endswith('.pdf'):
            continue
        key = release + '/' + row['name']
        if key in drive and drive[key] != row['id']:
            dupes.append(key)
        drive[key] = row['id']
    wanted = site_pdfs()
    out = {k: drive[k] for k in sorted(wanted) if k in drive}
    with open(os.path.join(ROOT, 'data', 'drive-pdfs.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, separators=(',', ':'))
        f.write('\n')
    missing = sorted(wanted - set(out))
    print(f'data/drive-pdfs.json: {len(out)} of {len(wanted)} site PDFs on Drive; {len(missing)} still from R2')
    for k in missing[:40]:
        print('   not on Drive:', k)
    if len(missing) > 40:
        print(f'   ... and {len(missing) - 40} more')
    if dupes:
        print(f'{len(dupes)} files appear twice on Drive (the last one listed is used), e.g. {dupes[:3]}')


if __name__ == '__main__':
    main()
