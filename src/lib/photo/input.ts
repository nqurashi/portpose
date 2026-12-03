import { readFrameInfo, JpegParseError } from './jpeg';

/** Product limits (not government rules). */
export const INPUT_LIMITS = {
  maxBytes: 20 * 1024 * 1024,
  maxPixels: 24_000_000,
  minSidePx: 100,
} as const;

export type SniffedType = 'jpeg' | 'png' | 'heic' | 'gif' | 'webp' | 'svg' | 'unknown';

export type InputErrorCode =
  | 'empty'
  | 'too-large-bytes'
  | 'too-large-pixels'
  | 'too-small'
  | 'unsupported-type'
  | 'heic-unsupported'
  | 'animated'
  | 'corrupt';

export interface InputOk {
  ok: true;
  type: 'jpeg' | 'png' | 'heic';
  width: number | null;
  height: number | null;
}
export interface InputErr {
  ok: false;
  code: InputErrorCode;
}
export type InputCheck = InputOk | InputErr;

function ascii(b: Uint8Array, at: number, len: number): string {
  let s = '';
  for (let i = at; i < at + len && i < b.length; i++) s += String.fromCharCode(b[i] ?? 0);
  return s;
}

/** Identify the real file type from its first bytes, ignoring the name and the declared MIME type. */
export function sniffType(head: Uint8Array): SniffedType {
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
  if (ascii(head, 0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (ascii(head, 0, 4) === 'GIF8') return 'gif';
  if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 4) === 'WEBP') return 'webp';
  if (ascii(head, 4, 4) === 'ftyp') {
    const brand = ascii(head, 8, 4);
    if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1', 'avif'].includes(brand)) {
      return brand === 'avif' ? 'unknown' : 'heic';
    }
  }
  const text = ascii(head, 0, Math.min(head.length, 256)).trimStart().toLowerCase();
  if (text.startsWith('<?xml') || text.startsWith('<svg')) return 'svg';
  return 'unknown';
}

interface PngInfo {
  width: number;
  height: number;
  animated: boolean;
}

/** Reads IHDR and looks for an acTL chunk (APNG) before IDAT. */
export function readPngInfo(b: Uint8Array): PngInfo {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 33 || ascii(b, 12, 4) !== 'IHDR') throw new Error('Bad PNG');
  const width = dv.getUint32(16);
  const height = dv.getUint32(20);
  let i = 8;
  let animated = false;
  while (i + 8 <= b.length) {
    const len = dv.getUint32(i);
    const type = ascii(b, i + 4, 4);
    if (type === 'acTL') animated = true;
    if (type === 'IDAT' || type === 'IEND') break;
    i += 12 + len;
  }
  return { width, height, animated };
}

/**
 * Size-only check that runs on File.size before any byte is read, so an oversized
 * file is rejected without loading it into memory.
 */
export function checkFileSize(size: number): InputErrorCode | null {
  if (size <= 0) return 'empty';
  if (size > INPUT_LIMITS.maxBytes) return 'too-large-bytes';
  return null;
}

/** Decoded-size limits, applied to every format after decode (HEIC has no header dimensions). */
export function checkDecodedSize(w: number, h: number): InputErrorCode | null {
  if (w * h > INPUT_LIMITS.maxPixels) return 'too-large-pixels';
  if (Math.min(w, h) < INPUT_LIMITS.minSidePx) return 'too-small';
  return null;
}

/**
 * Cheap checks before any expensive decode. `bytes` should contain at least the
 * file header (we pass the whole file; it is local memory only).
 */
export function checkInput(bytes: Uint8Array): InputCheck {
  if (bytes.length === 0) return { ok: false, code: 'empty' };
  if (bytes.length > INPUT_LIMITS.maxBytes) return { ok: false, code: 'too-large-bytes' };
  const type = sniffType(bytes.subarray(0, 512));
  if (type === 'gif') return { ok: false, code: 'animated' };
  if (type === 'svg' || type === 'webp' || type === 'unknown') return { ok: false, code: 'unsupported-type' };
  let width: number | null = null;
  let height: number | null = null;
  try {
    if (type === 'jpeg') {
      const f = readFrameInfo(bytes);
      width = f.width;
      height = f.height;
    } else if (type === 'png') {
      const p = readPngInfo(bytes);
      if (p.animated) return { ok: false, code: 'animated' };
      width = p.width;
      height = p.height;
    }
  } catch (e) {
    if (e instanceof JpegParseError || e instanceof Error) return { ok: false, code: 'corrupt' };
    throw e;
  }
  if (width !== null && height !== null) {
    if (width === 0 || height === 0) return { ok: false, code: 'corrupt' };
    if (width * height > INPUT_LIMITS.maxPixels) return { ok: false, code: 'too-large-pixels' };
    if (Math.min(width, height) < INPUT_LIMITS.minSidePx) return { ok: false, code: 'too-small' };
  }
  return { ok: true, type, width, height };
}

export const INPUT_ERROR_MESSAGES: Record<InputErrorCode | 'decode-failed' | 'transparent', string> = {
  empty: 'That file is empty. Choose a JPEG or PNG photo.',
  'too-large-bytes':
    'That file is larger than 20 MB. Choose a smaller JPEG or PNG, or export a smaller copy from your photos app.',
  'too-large-pixels':
    'That photo has more than 24 megapixels. Choose a smaller copy (for example a "Large" or "Medium" export).',
  'too-small':
    'That image is too small to make a usable photo. Choose an original photo at least 100 px on each side; 1,000 px or more works best.',
  'unsupported-type': 'PortPose accepts JPEG and PNG photos. SVG, WebP and other formats are not supported.',
  'heic-unsupported':
    'This browser cannot open HEIC photos. On iPhone, choose "Most Compatible" in Settings > Camera > Formats, or share the photo as JPEG.',
  animated: 'Animated images are not supported. Choose a single still JPEG or PNG photo.',
  corrupt: 'That file could not be read. It may be damaged. Try another copy of the photo.',
  'decode-failed': 'This browser could not open that photo. Try saving it as JPEG and choose it again.',
  transparent: 'Part of the selected area is transparent. Choose an original photo without transparency.',
};
