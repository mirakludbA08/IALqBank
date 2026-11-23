/* The notes' explainer videos: /explainer/<id>.mp4 (bio-6.7.mp4, phy-100.mp4, ma-p3-6.1.mp4), and
   each one's cover picture /explainer/<id>.jpg (its title card, shown in the player until play).

   The videos sit in the same Cloudflare R2 bucket as the PDFs (bound to this Pages project as
   PDFS), under explainers/<id>.mp4 and explainers/<id>.jpg; upload with tools/upload-explainers-r2.sh. Players ask for
   byte ranges as they play and seek, so a Range request gets 206 with just those bytes. The notes
   only link a video once tools/build-explainers.py has seen it in the upload log, so a 404 here
   means a stale list. X-Video-Source: r2 is for checking. */

const FILE = /^[a-z]+-[A-Za-z0-9.-]+\.(mp4|jpg)$/;

function videoHeaders(obj, file) {
  const h = new Headers({
    'Content-Type': file.endsWith('.jpg') ? 'image/jpeg' : 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'X-Video-Source': 'r2'
  });
  if (obj && obj.httpEtag) h.set('ETag', obj.httpEtag);
  return h;
}

export async function onRequest(context) {
  const { request, params, env } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  const parts = Array.isArray(params.path) ? params.path : [];
  if (parts.length !== 1 || !FILE.test(parts[0])) return new Response('Not found', { status: 404 });
  const bucket = env && env.PDFS;
  if (!bucket) return new Response('Videos are not available here.', { status: 404 });
  const key = 'explainers/' + parts[0];

  if (request.method === 'HEAD') {
    const meta = await bucket.head(key);
    if (!meta) return new Response(null, { status: 404 });
    const h = videoHeaders(meta, parts[0]);
    h.set('Content-Length', String(meta.size));
    return new Response(null, { headers: h });
  }

  const ranged = request.headers.has('Range');
  const obj = await bucket.get(key, ranged ? { range: request.headers } : {});
  if (!obj) return new Response('This video could not be found.', { status: 404 });
  const h = videoHeaders(obj, parts[0]);
  if (ranged && obj.range) {
    const offset = obj.range.offset != null ? obj.range.offset : obj.size - obj.range.suffix;
    const length = obj.range.length != null ? obj.range.length : obj.size - offset;
    h.set('Content-Range', 'bytes ' + offset + '-' + (offset + length - 1) + '/' + obj.size);
    h.set('Content-Length', String(length));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('Content-Length', String(obj.size));
  return new Response(obj.body, { headers: h });
}
