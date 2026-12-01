/**
 * Byte-level JPEG helpers. Pure functions on Uint8Array so they run in the
 * browser and in Node tests, and verify the actual final file rather than
 * trusting encoder settings.
 */

export interface JpegSegment {
  marker: number;
  /** Offset of the 0xFF marker byte. */
  start: number;
  /** Offset just after the segment. */
  end: number;
  /** Offset of the payload (after the length field). */
  dataStart: number;
}

export interface ParsedJpeg {
  segments: JpegSegment[];
  /** Offset of the first SOS marker; everything from here is copied verbatim. */
  scanStart: number;
}

export class JpegParseError extends Error {}

const STANDALONE = new Set([0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7]);
const SOF_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

export function isJpeg(b: Uint8Array): boolean {
  return b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

function u16(b: Uint8Array, i: number): number {
  return ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
}

export function parseJpeg(b: Uint8Array): ParsedJpeg {
  if (!isJpeg(b)) throw new JpegParseError('Not a JPEG file');
  const segments: JpegSegment[] = [];
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) throw new JpegParseError(`Expected marker at ${i}`);
    while (b[i] === 0xff && i < b.length) i++; // fill bytes
    const marker = b[i];
    if (marker === undefined) break;
    const start = i - 1;
    i++;
    if (marker === 0xd9) break;
    if (STANDALONE.has(marker)) {
      segments.push({ marker, start, end: i, dataStart: i });
      continue;
    }
    if (i + 2 > b.length) throw new JpegParseError('Truncated segment length');
    const len = u16(b, i);
    if (len < 2 || i + len > b.length) throw new JpegParseError('Invalid segment length');
    const seg = { marker, start, end: i + len, dataStart: i + 2 };
    if (marker === 0xda) return { segments, scanStart: start };
    segments.push(seg);
    i += len;
  }
  throw new JpegParseError('No image scan found');
}

export interface JpegFrameInfo {
  width: number;
  height: number;
  components: number;
  progressive: boolean;
}

export function readFrameInfo(b: Uint8Array): JpegFrameInfo {
  const { segments } = parseJpeg(b);
  const sof = segments.find((s) => SOF_MARKERS.has(s.marker));
  if (!sof) throw new JpegParseError('No frame header');
  const d = sof.dataStart;
  return {
    height: u16(b, d + 1),
    width: u16(b, d + 3),
    components: b[d + 5] ?? 0,
    progressive: sof.marker === 0xc2 || sof.marker === 0xc6 || sof.marker === 0xca || sof.marker === 0xce,
  };
}

function startsWithAscii(b: Uint8Array, at: number, text: string): boolean {
  for (let k = 0; k < text.length; k++) if (b[at + k] !== text.charCodeAt(k)) return false;
  return true;
}

export interface Density {
  /** 0 = aspect ratio only, 1 = dots per inch, 2 = dots per cm */
  units: 0 | 1 | 2;
  x: number;
  y: number;
}

export function readJfifDensity(b: Uint8Array): Density | null {
  const { segments } = parseJpeg(b);
  const app0 = segments.find((s) => s.marker === 0xe0 && startsWithAscii(b, s.dataStart, 'JFIF\0'));
  if (!app0) return null;
  const d = app0.dataStart + 7;
  const units = b[d] ?? 0;
  return { units: (units > 2 ? 0 : units) as 0 | 1 | 2, x: u16(b, d + 1), y: u16(b, d + 3) };
}

export function hasExif(b: Uint8Array): boolean {
  return parseJpeg(b).segments.some((s) => s.marker === 0xe1 && startsWithAscii(b, s.dataStart, 'Exif\0\0'));
}

/** EXIF orientation tag (1..8) or 1 when absent or unreadable. */
export function readExifOrientation(b: Uint8Array): number {
  let parsed: ParsedJpeg;
  try {
    parsed = parseJpeg(b);
  } catch {
    return 1;
  }
  const app1 = parsed.segments.find((s) => s.marker === 0xe1 && startsWithAscii(b, s.dataStart, 'Exif\0\0'));
  if (!app1) return 1;
  const tiff = app1.dataStart + 6;
  const little = b[tiff] === 0x49 && b[tiff + 1] === 0x49;
  const big = b[tiff] === 0x4d && b[tiff + 1] === 0x4d;
  if (!little && !big) return 1;
  const r16 = (i: number) => (little ? (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8) : u16(b, i));
  const r32 = (i: number) =>
    little
      ? ((b[i] ?? 0) | ((b[i + 1] ?? 0) << 8) | ((b[i + 2] ?? 0) << 16) | ((b[i + 3] ?? 0) << 24)) >>> 0
      : (((b[i] ?? 0) << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0)) >>> 0;
  const ifd = tiff + r32(tiff + 4);
  if (ifd + 2 > app1.end) return 1;
  const count = r16(ifd);
  for (let k = 0; k < count; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > app1.end) break;
    if (r16(e) === 0x0112) {
      const v = r16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

function jfifSegment(density: Density): Uint8Array {
  const s = new Uint8Array(18);
  s.set([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, density.units]);
  s[12] = (density.x >> 8) & 0xff;
  s[13] = density.x & 0xff;
  s[14] = (density.y >> 8) & 0xff;
  s[15] = density.y & 0xff;
  s[16] = 0;
  s[17] = 0;
  return s;
}

/**
 * Rewrite a JPEG with a single JFIF APP0 header and no EXIF, XMP, comments or
 * other application data (removes GPS and camera metadata). Keeps ICC colour
 * profiles (APP2 ICC_PROFILE) and Adobe APP14, which affect colour decoding.
 * Pixel data is copied verbatim, so the image is not re-encoded.
 */
export function finalizeJpeg(b: Uint8Array, opts: { densityPpi: number | null }): Uint8Array {
  const { segments, scanStart } = parseJpeg(b);
  const kept: Uint8Array[] = [];
  for (const s of segments) {
    const m = s.marker;
    const isApp = m >= 0xe0 && m <= 0xef;
    if (m === 0xfe) continue; // COM
    if (isApp) {
      const keepIcc = m === 0xe2 && startsWithAscii(b, s.dataStart, 'ICC_PROFILE\0');
      const keepAdobe = m === 0xee && startsWithAscii(b, s.dataStart, 'Adobe');
      if (!keepIcc && !keepAdobe) continue;
    }
    kept.push(b.subarray(s.start, s.end));
  }
  const density: Density =
    opts.densityPpi === null
      ? { units: 0, x: 1, y: 1 }
      : { units: 1, x: opts.densityPpi, y: opts.densityPpi };
  const head = jfifSegment(density);
  const tail = b.subarray(scanStart);
  const total = 2 + head.length + kept.reduce((n, k) => n + k.length, 0) + tail.length;
  const out = new Uint8Array(total);
  out[0] = 0xff;
  out[1] = 0xd8;
  let o = 2;
  out.set(head, o);
  o += head.length;
  for (const k of kept) {
    out.set(k, o);
    o += k.length;
  }
  out.set(tail, o);
  return out;
}

/** Builds a minimal EXIF APP1 segment containing only an orientation tag (tests and feature probe). */
export function buildExifOrientationSegment(orientation: number): Uint8Array {
  const tiff = [
    0x4d,
    0x4d,
    0x00,
    0x2a,
    0x00,
    0x00,
    0x00,
    0x08, // MM, 42, IFD0 at 8
    0x00,
    0x01, // 1 entry
    0x01,
    0x12,
    0x00,
    0x03,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    orientation & 0xff,
    0x00,
    0x00, // orientation SHORT
    0x00,
    0x00,
    0x00,
    0x00, // next IFD
  ];
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const len = payload.length + 2;
  return new Uint8Array([0xff, 0xe1, (len >> 8) & 0xff, len & 0xff, ...payload]);
}

/** Inserts a segment directly after SOI. */
export function insertSegmentAfterSoi(b: Uint8Array, seg: Uint8Array): Uint8Array {
  const out = new Uint8Array(b.length + seg.length);
  out.set(b.subarray(0, 2), 0);
  out.set(seg, 2);
  out.set(b.subarray(2), 2 + seg.length);
  return out;
}
