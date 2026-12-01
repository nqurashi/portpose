#!/usr/bin/env node
/**
 * Minimal static server for local preview and e2e tests. Mirrors the Caddy
 * behaviour: trailing-slash directories, 404.html, and the same security
 * headers (generated from scripts/headers.mjs). Not used in production.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { securityHeaders } from './headers.mjs';

const root = path.resolve(process.argv[2] ?? 'out');
const port = Number(process.env.PORT ?? 4173);
// Recompute when the build changes (CSP script hashes are build-specific), so a server
// left running across `pnpm build` never serves a stale policy.
let cached = { stamp: -1, headers: {} };
function currentHeaders() {
  const index = path.join(root, 'index.html');
  const stamp = fs.existsSync(index) ? fs.statSync(index).mtimeMs : 0;
  if (stamp !== cached.stamp) cached = { stamp, headers: securityHeaders(root) };
  return cached.headers;
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0] ?? '/');
  const p = path.normalize(path.join(root, clean));
  if (!p.startsWith(root)) return null;
  if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  if (fs.existsSync(path.join(p, 'index.html'))) return path.join(p, 'index.html');
  if (fs.existsSync(`${p}.html`)) return `${p}.html`;
  return null;
}

http
  .createServer((req, res) => {
    const url = req.url ?? '/';
    // Directory without trailing slash: redirect like Caddy's try_files + trailingSlash config.
    const file = resolveFile(url);
    const status = file ? 200 : 404;
    const target = file ?? path.join(root, '404.html');
    const ext = path.extname(target);
    for (const [k, v] of Object.entries(currentHeaders())) res.setHeader(k, v);
    res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
    res.setHeader(
      'Cache-Control',
      url.startsWith('/_next/static/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    );
    res.writeHead(status);
    fs.createReadStream(target).pipe(res);
  })
  .listen(port, () => console.log(`Serving ${root} on http://localhost:${port}`));
