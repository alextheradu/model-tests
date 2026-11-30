// Zero-dependency static file server for ECHO PROTOCOL.
//
//   node server.js [port]
//
// The port comes from the first argument, then $PORT, then 3000 (the port
// Dokploy and most container platforms route to by default). Responses are
// gzip-compressed and revalidated with ETags, so a redeploy is picked up on the
// next page load without anyone having to clear a cache.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] || process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.map': 'application/json',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.map']);
// Only these are part of the site; everything else in the folder (tooling,
// server source, package metadata) is not served.
const PUBLIC = ['index.html', 'styles/', 'src/', 'vendor/', 'docs/'];
const cache = new Map();          // path -> { etag, type, raw, gzip }

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(body);
}

function load(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile()) return null;
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const hit = cache.get(file);
  if (hit && hit.etag === etag) return hit;
  const ext = path.extname(file).toLowerCase(), raw = fs.readFileSync(file);
  const entry = { etag, type: TYPES[ext] || 'application/octet-stream', raw, gzip: COMPRESSIBLE.has(ext) && raw.length > 1024 ? zlib.gzipSync(raw, { level: 9 }) : null };
  cache.set(file, entry);
  return entry;
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(res, 400, 'Bad request'); }
  if (rel === '/healthz') return send(res, 200, 'ok', { 'Cache-Control': 'no-store' });
  if (rel.endsWith('/')) rel += 'index.html';
  const clean = path.posix.normalize(rel).replace(/^\/+/, '');
  const file = path.join(root, clean);
  const allowed = PUBLIC.some((p) => (p.endsWith('/') ? clean.startsWith(p) : clean === p)) && !clean.split('/').some((s) => s.startsWith('.'));
  if (!allowed || !file.startsWith(root + path.sep)) return send(res, 404, 'Not found');

  let entry;
  try { entry = load(file); } catch { entry = null; }
  if (!entry) return send(res, 404, 'Not found');

  const headers = {
    'Content-Type': entry.type, ETag: entry.etag, Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff',
    // vendored libraries never change between deploys; everything else revalidates
    'Cache-Control': clean.startsWith('vendor/') ? 'public, max-age=604800' : 'no-cache',
  };
  if (req.headers['if-none-match'] === entry.etag) { res.writeHead(304, headers); return res.end(); }
  const gz = entry.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = gz ? entry.gzip : entry.raw;
  if (gz) headers['Content-Encoding'] = 'gzip';
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
});

server.listen(port, host, () => console.log(`ECHO PROTOCOL listening on http://${host}:${port}`));
// containers send SIGTERM on redeploy: finish in-flight requests, then exit
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
