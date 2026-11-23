/* Past papers and the question bank's topic PDFs, opened in the browser instead of downloaded
   straight away.

   The PDFs are kept in a Cloudflare R2 bucket, bound to this Pages project as PDFS, under
   <release>/<file>.pdf (papers-physics/WPH11_Jun2026_QP.pdf, bank-maths/...; upload with
   tools/upload-pdfs-r2.sh). A file that is not in the bucket gets a 404.

   This Cloudflare Pages Function serves /paper-pdf/<release>/<file>.pdf from ialprep.com as a PDF
   to show inline, so the browser opens it in its PDF viewer and the reader saves it from there (on
   an iPhone, Share > Save to Files). Each file is kept in Cloudflare's cache for a day. The
   question bank's links end in ?v=<the file's size>, which is part of the cache key, so a rebuilt
   PDF (a new size) is read fresh straight away. X-PDF-Source: r2 and X-PDF-Size are for checking;
   a HEAD request that misses the cache asks the bucket for the file's size only.

   Google Drive first: a file listed in data/drive-pdfs.json ({"<release>/<file>": "<Drive file id>"},
   built by tools/build-drive-pdfs.py from the shared Drive folder) is sent to its Drive page instead
   (302 to drive.google.com/file/d/<id>/view), so every link on the site, and the links inside the
   question bank's own PDFs, open the Drive copy. A file not in the list is still served from R2. */

// The Drive list is read once per worker from the site's own copy (env.ASSETS), so the function needs
// no build step to see a new list; if it cannot be read, every file comes from R2 as before.
let DRIVE = null;
async function driveList(env, url) {
  if (DRIVE) return DRIVE;
  try {
    const r = env && env.ASSETS ? await env.ASSETS.fetch(new URL('/data/drive-pdfs.json', url)) : null;
    DRIVE = r && r.ok ? await r.json() : {};
  } catch (e) {
    DRIVE = {};
  }
  return DRIVE;
}

// The past papers, and the question bank's ready-made topic PDFs (tools/notes/build-bank-pdfs.mjs).
const RELEASES = new Set(['papers-physics', 'papers-chemistry', 'papers-biology', 'papers-maths',
  'bank-physics', 'bank-chemistry', 'bank-biology', 'bank-maths']);
const FILE = /^[A-Za-z0-9_.-]+\.pdf$/;

function pdfHeaders(file, source, size, etag) {
  const h = new Headers({
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'inline; filename="' + file + '"',
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'X-PDF-Source': source
  });
  if (size != null) h.set('X-PDF-Size', String(size));
  if (etag) h.set('ETag', etag);
  return h;
}

export async function onRequest(context) {
  const { request, params, env } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  const parts = Array.isArray(params.path) ? params.path : [];
  if (parts.length !== 2 || !RELEASES.has(parts[0]) || !FILE.test(parts[1])) return new Response('Not found', { status: 404 });
  const name = parts[0] + '/' + parts[1];
  const drive = await driveList(env, request.url);
  const driveId = Object.prototype.hasOwnProperty.call(drive, name) ? drive[name] : null;
  if (driveId && /^[A-Za-z0-9_-]{10,}$/.test(driveId)) {
    return new Response(null, { status: 302, headers: {
      'Location': 'https://drive.google.com/file/d/' + driveId + '/view',
      'Cache-Control': 'public, max-age=3600',
      'X-PDF-Source': 'drive'
    } });
  }
  const bucket = env && env.PDFS;

  const url = new URL(request.url);
  const v = url.searchParams.get('v');
  const cache = caches.default;
  // Only a plain number counts as a version, so other queries cannot fill the cache with copies.
  const key = new Request(url.origin + '/paper-pdf/' + name + (v && /^\d{1,12}$/.test(v) ? '?v=' + v : ''));
  let res = await cache.match(key);

  if (!res && request.method === 'HEAD' && bucket) {
    const meta = await bucket.head(name);
    if (meta) return new Response(null, { headers: pdfHeaders(parts[1], 'r2', meta.size, meta.httpEtag) });
  }
  if (!res) {
    const obj = bucket ? await bucket.get(name) : null;
    if (!obj) return new Response('This paper could not be found.', { status: 404 });
    res = new Response(obj.body, { headers: pdfHeaders(parts[1], 'r2', obj.size, obj.httpEtag) });
    context.waitUntil(cache.put(key, res.clone()));
  }
  return request.method === 'HEAD' ? new Response(null, { headers: res.headers }) : res;
}
