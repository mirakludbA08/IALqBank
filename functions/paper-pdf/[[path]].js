/* Past papers and the question bank's topic PDFs, opened in the browser instead of downloaded
   straight away.

   The PDFs are kept in a Cloudflare R2 bucket, bound to this Pages project as PDFS, under
   <release>/<file>.pdf (papers-physics/WPH11_Jun2026_QP.pdf, bank-maths/...; upload with
   tools/upload-pdfs-r2.sh). They used to be assets on the repository's GitHub releases: a file
   that is not in the bucket (or a deployment without the binding) is still fetched from there.

   This Cloudflare Pages Function serves /paper-pdf/<release>/<file>.pdf from ialprep.com as a PDF
   to show inline, so the browser opens it in its PDF viewer and the reader saves it from there (on
   an iPhone, Share > Save to Files). Each file is kept in Cloudflare's cache for a day. The
   question bank's links end in ?v=<the file's size>, which is part of the cache key, so a rebuilt
   PDF (a new size) is read fresh straight away. X-PDF-Source says where a file came from (r2 or
   github); a HEAD request that misses the cache asks the bucket for the file's size only. */

const GITHUB = 'https://github.com/mirakludbA08/IALqBank/releases/download/';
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
    if (obj) {
      res = new Response(obj.body, { headers: pdfHeaders(parts[1], 'r2', obj.size, obj.httpEtag) });
    } else {
      const upstream = await fetch(GITHUB + name, { redirect: 'follow' });
      if (!upstream.ok) return new Response('This paper could not be found.', { status: 404 });
      res = new Response(upstream.body, { headers: pdfHeaders(parts[1], 'github') });
    }
    context.waitUntil(cache.put(key, res.clone()));
  }
  return request.method === 'HEAD' ? new Response(null, { headers: res.headers }) : res;
}
