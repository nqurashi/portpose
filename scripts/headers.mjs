/**
 * Single source for the site's security headers, used by the local server and
 * by scripts/gen-caddy-headers.mjs for production (deploy/Caddyfile imports the result). Static export inlines small
 * bootstrap scripts, so the CSP allows them by SHA-256 hash (computed from the
 * built HTML) instead of 'unsafe-inline'.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

/** SHA-256 hashes of every executable inline <script> in the built site. */
export function inlineScriptHashes(root) {
  const hashes = new Set();
  const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const file of walk(root)) {
    const html = fs.readFileSync(file, 'utf8');
    for (const m of html.matchAll(re)) {
      const attrs = m[1] ?? '';
      const body = m[2] ?? '';
      if (/type=["']application\/(ld\+)?json["']/i.test(attrs)) continue;
      if (!body) continue;
      hashes.add(`'sha256-${crypto.createHash('sha256').update(body, 'utf8').digest('base64')}'`);
    }
  }
  return [...hashes].sort();
}

export function contentSecurityPolicy(root, { production = false } = {}) {
  const hashes = inlineScriptHashes(root);
  return [
    "default-src 'self'",
    // wasm-unsafe-eval is required to instantiate the self-hosted MediaPipe WebAssembly.
    `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(' ')}`.trim(),
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    // Blocks any photo, mask or telemetry from leaving the device.
    "connect-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    ...(production ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

export function securityHeaders(root, opts = {}) {
  return {
    // HTTPS only in production. No includeSubDomains or preload until the owner confirms every subdomain.
    ...(opts.production ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    'Content-Security-Policy': contentSecurityPolicy(root, opts),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
  };
}
