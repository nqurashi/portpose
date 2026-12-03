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
if (!fs.existsSync(root)) {
  console.error(`serve: ${root} does not exist (run pnpm build first)`);
  process.exit(1);
}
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

// Canonical root (symlinks resolved), so containment checks compare real paths.
const realRoot = fs.realpathSync(root);

/** True when `p` is `base` itself or inside it (separator-aware, unlike a string prefix). */
function within(base, p) {
  const rel = path.relative(base, p);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** A regular file inside the root, after resolving symlinks; otherwise null. */
function servable(p) {
  try {
    const real = fs.realpathSync(p);
    return within(realRoot, real) && fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

/** Maps a request path to a file inside the root. Throws URIError on a malformed escape. */
function resolveFile(urlPath) {
  const clean = decodeURIComponent((urlPath.split('?')[0] ?? '/').split('#')[0] ?? '/');
  if (clean.includes('\0')) return null;
  const p = path.join(root, path.normalize(`/${clean}`));
  if (!within(root, p)) return null;
  return servable(p) ?? servable(path.join(p, 'index.html')) ?? servable(`${p}.html`);
}

function send(res, status, target, url) {
  const ext = path.extname(target);
  for (const [k, v] of Object.entries(currentHeaders())) res.setHeader(k, v);
  res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
  res.setHeader(
    'Cache-Control',
    url.startsWith('/_next/static/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  );
  res.writeHead(status);
  const stream = fs.createReadStream(target);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

/**
 * Local stand-in for the photos-processed counter (deploy/server/portpose-counter): same path,
 * same rules (empty POST with the event header), in memory only. PORTPOSE_COUNTER=off answers
 * 503 so the "counter unavailable" fallback can be tested.
 */
const COUNTER_PATH = '/api/photos-processed';
let localCount = 0;
function counter(req, res) {
  const reply = (status, payload) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(payload));
  };
  if (process.env.PORTPOSE_COUNTER === 'off') return reply(503, { error: 'unavailable' });
  if (req.method === 'GET' || req.method === 'HEAD') return reply(200, { count: localCount });
  if (req.method !== 'POST') return reply(405, { error: 'method not allowed' });
  const length = req.headers['content-length'];
  if (req.headers['transfer-encoding'] || (length && length !== '0'))
    return reply(413, { error: 'no body allowed' });
  if (req.headers['x-portpose-event'] !== 'download') return reply(400, { error: 'bad request' });
  localCount += 1;
  return reply(200, { count: localCount });
}

// Loopback only by default. Set HOST=0.0.0.0 explicitly to preview from another device on the LAN.
const host = process.env.HOST ?? '127.0.0.1';

http
  .createServer((req, res) => {
    try {
      const url = req.url ?? '/';
      if (url === COUNTER_PATH) {
        counter(req, res);
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method not allowed');
        return;
      }
      let file;
      try {
        file = resolveFile(url);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad request');
        return;
      }
      send(res, file ? 200 : 404, file ?? path.join(realRoot, '404.html'), url);
    } catch {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end();
    }
  })
  .listen(port, host, () =>
    console.log(`Serving ${root} on http://${host === '127.0.0.1' ? 'localhost' : host}:${port}`),
  );
