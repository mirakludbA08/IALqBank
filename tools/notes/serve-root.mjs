/* Serves the site from the repo folder on a free localhost port, for the PDF builders. A checkout
   can be sparse (img/ left out to save room): a file that is not on disk is read from git (HEAD)
   instead, so the PDFs still get every picture.

     const site = await serveRoot(ROOT);   // site.base is http://127.0.0.1:<port>/
     ...
     site.close();                          */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.md': 'text/plain', '.txt': 'text/plain',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };

// One `git cat-file --batch` for the whole run: ask for HEAD:<path>, get the file back in order.
function gitReader(root) {
  const git = spawn('git', ['cat-file', '--batch'], { cwd: root, stdio: ['pipe', 'pipe', 'ignore'] });
  const waiting = [];
  let chunks = [];
  let have = 0;
  let want = null;   // the size and type of the object being read, once its header line is in
  const all = () => { const b = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, have); chunks = [b]; return b; };
  const drop = (b, n) => { chunks = [b.subarray(n)]; have = b.length - n; };
  function parse() {
    while (waiting.length && have) {
      if (!want) {
        const b = all();
        const nl = b.indexOf(10);
        if (nl < 0) return;
        // "<sha> <type> <size>", or "<name> missing" when git does not have it.
        const head = /^[0-9a-f]{40,64} (\S+) (\d+)$/.exec(b.subarray(0, nl).toString());
        drop(b, nl + 1);
        if (!head) { waiting.shift()(null); continue; }
        want = { size: Number(head[2]), blob: head[1] === 'blob' };
      }
      if (have < want.size + 1) return;
      const b = all();
      const body = Buffer.from(b.subarray(0, want.size));
      drop(b, want.size + 1);
      const blob = want.blob;
      want = null;
      waiting.shift()(blob ? body : null);
    }
  }
  // Without git (not installed, or not a repo) every file not on disk is simply not found.
  let dead = false;
  const die = () => { dead = true; while (waiting.length) waiting.shift()(null); };
  git.stdout.on('data', (d) => { chunks.push(d); have += d.length; parse(); });
  git.on('error', die);
  git.on('exit', die);
  git.stdin.on('error', die);
  return {
    read: (rel) => new Promise((resolve) => {
      if (dead) { resolve(null); return; }
      waiting.push(resolve);
      git.stdin.write('HEAD:' + rel + '\n');
    }),
    close: () => { dead = true; git.stdin.end(); }
  };
}

export async function serveRoot(root) {
  root = path.resolve(root);
  const git = gitReader(root);
  const server = http.createServer(async (req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    const file = path.join(root, rel);
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    if (!rel || !file.startsWith(root + path.sep) || rel.split('/').includes('..')) { res.writeHead(404); res.end(); return; }
    if (fs.existsSync(file)) {
      if (fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': type });
      fs.createReadStream(file).pipe(res);
      return;
    }
    const body = await git.read(rel);
    if (!body) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    base: 'http://127.0.0.1:' + server.address().port + '/',
    close: () => { server.close(); git.close(); }
  };
}
