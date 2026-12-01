#!/usr/bin/env node
/**
 * Generates synthetic test fixtures (no real people). Run: node scripts/make-fixtures.mjs
 * Real consented portraits must never be committed (see RULES.md).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import jpeg from 'jpeg-js';

const dir = path.resolve('tests/fixtures');
fs.mkdirSync(dir, { recursive: true });

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 0xffffffff;
}

/** Head-and-shoulders silhouette on a light wall with mild noise. */
function portrait(w, h, seed = 1) {
  const r = rng(seed);
  const d = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const hx = (x - w / 2) / (w * 0.16);
      const hy = (y - h * 0.4) / (h * 0.16);
      const head = hx * hx + hy * hy < 1;
      const sh =
        y > h * 0.58 && Math.abs(x - w / 2) < w * 0.35 * Math.min(1, (y - h * 0.58) / (h * 0.12) + 0.4);
      const n = (r() - 0.5) * 24;
      let c = [236 + n / 2, 236 + n / 2, 232 + n / 2];
      if (sh) c = [40 + n, 60 + n, 110 + n];
      if (head) c = [205 + n, 165 + n, 135 + n];
      // eyes
      const ey = h * 0.38;
      for (const ex of [w / 2 - w * 0.055, w / 2 + w * 0.055])
        if ((x - ex) ** 2 + (y - ey) ** 2 < (w * 0.015) ** 2) c = [30, 30, 30];
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  return d;
}

function exifOrientation(o) {
  const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0];
  const payload = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = payload.length + 2;
  return Buffer.from([0xff, 0xe1, len >> 8, len & 0xff, ...payload]);
}

function png(w, h, rgba) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const W = 1200;
const H = 1600;
const base = Buffer.from(jpeg.encode({ data: portrait(W, H), width: W, height: H }, 90).data);
fs.writeFileSync(path.join(dir, 'portrait-1200x1600.jpg'), base);

// Same scene stored sideways (1600x1200) with EXIF orientation 6: must display upright 1200x1600.
const side = Buffer.alloc(W * H * 4);
const src = portrait(W, H);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    // rotate 90 CCW into a H x W buffer: (x,y) -> (y, W-1-x)
    const nx = y;
    const ny = W - 1 - x;
    src.copy(side, (ny * H + nx) * 4, (y * W + x) * 4, (y * W + x) * 4 + 4);
  }
const sideJpeg = Buffer.from(jpeg.encode({ data: side, width: H, height: W }, 90).data);
fs.writeFileSync(
  path.join(dir, 'portrait-exif6.jpg'),
  Buffer.concat([sideJpeg.subarray(0, 2), exifOrientation(6), sideJpeg.subarray(2)]),
);

// PNG with a transparent band at the top.
const t = portrait(800, 800);
for (let y = 0; y < 120; y++) for (let x = 0; x < 800; x++) t[(y * 800 + x) * 4 + 3] = 0;
fs.writeFileSync(path.join(dir, 'transparent-top.png'), png(800, 800, t));

// Opaque PNG
fs.writeFileSync(path.join(dir, 'portrait-800.png'), png(800, 800, portrait(800, 800)));

// Very flat image (cannot reach the visa minimum size)
const flat = Buffer.alloc(1000 * 1000 * 4, 0xf0);
fs.writeFileSync(
  path.join(dir, 'flat-1000.jpg'),
  Buffer.from(jpeg.encode({ data: flat, width: 1000, height: 1000 }, 90).data),
);

fs.writeFileSync(path.join(dir, 'corrupt.jpg'), base.subarray(0, 600));
fs.writeFileSync(
  path.join(dir, 'tiny-60.jpg'),
  Buffer.from(jpeg.encode({ data: portrait(60, 60), width: 60, height: 60 }, 90).data),
);
fs.writeFileSync(
  path.join(dir, 'image.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
);
console.log('fixtures written to', dir);
