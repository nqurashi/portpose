import type { Profile } from '@/lib/profiles/schema';
import { minBytesForRatio } from '@/lib/profiles';
import { hasExif, isJpeg, readFrameInfo, readJfifDensity } from './jpeg';

export type ExactStatus = 'pass' | 'block';

export interface ExactCheck {
  id: 'decodes' | 'mime' | 'dimensions' | 'maxBytes' | 'compressionRatio' | 'density' | 'metadata';
  status: ExactStatus;
  /** Human readable measured value, e.g. "600 x 600 px". */
  measured: string;
  expected: string;
}

export interface FileFacts {
  bytes: number;
  width: number | null;
  height: number | null;
  compressionRatio: number | null;
  densityPpi: number | null;
  densityUnits: 0 | 1 | 2 | null;
  hasExif: boolean;
}

const nf = new Intl.NumberFormat('en-US');

export function readFacts(bytes: Uint8Array): FileFacts {
  let width: number | null = null;
  let height: number | null = null;
  let density = null;
  let exif = false;
  try {
    const f = readFrameInfo(bytes);
    width = f.width;
    height = f.height;
    density = readJfifDensity(bytes);
    exif = hasExif(bytes);
  } catch {
    /* reported as decode failure */
  }
  const ratio = width && height ? (width * height * 3) / bytes.length : null;
  return {
    bytes: bytes.length,
    width,
    height,
    compressionRatio: ratio,
    densityPpi: density && density.units === 1 && density.x === density.y ? density.x : null,
    densityUnits: density ? density.units : null,
    hasExif: exif,
  };
}

/**
 * Verify the actual final JPEG bytes against the active output specification.
 * `expected` carries the target size (fixed for U.S. profiles, user-chosen for Custom).
 * `decodedOk` is the result of an independent decode (createImageBitmap in the browser,
 * a JPEG decoder in tests).
 */
export function verifyOutput(
  bytes: Uint8Array,
  profile: Profile,
  expected: { widthPx: number; heightPx: number },
  decodedOk: boolean,
): { facts: FileFacts; checks: ExactCheck[]; blocked: boolean } {
  const facts = readFacts(bytes);
  const out = profile.output;
  const checks: ExactCheck[] = [];
  const jpeg = isJpeg(bytes);
  checks.push({
    id: 'decodes',
    status: decodedOk && facts.width !== null ? 'pass' : 'block',
    measured: decodedOk ? 'Opens correctly' : 'Could not be decoded',
    expected: 'Opens as an image',
  });
  checks.push({
    id: 'mime',
    status: jpeg ? 'pass' : 'block',
    measured: jpeg ? 'JPEG' : 'Not JPEG',
    expected: 'JPEG',
  });
  checks.push({
    id: 'dimensions',
    status: facts.width === expected.widthPx && facts.height === expected.heightPx ? 'pass' : 'block',
    measured: facts.width ? `${facts.width} x ${facts.height} px` : 'Unknown',
    expected: `${expected.widthPx} x ${expected.heightPx} px`,
  });
  if (out.maxBytes !== null) {
    checks.push({
      id: 'maxBytes',
      status: facts.bytes <= out.maxBytes ? 'pass' : 'block',
      measured: `${nf.format(facts.bytes)} bytes`,
      expected: `At most ${nf.format(out.maxBytes)} bytes`,
    });
  }
  if (out.maxCompressionRatio !== null) {
    const minBytes = minBytesForRatio(expected.widthPx, expected.heightPx, out.maxCompressionRatio) ?? 0;
    const ratio = facts.compressionRatio ?? Infinity;
    checks.push({
      id: 'compressionRatio',
      status: ratio <= out.maxCompressionRatio ? 'pass' : 'block',
      measured: `${ratio === Infinity ? 'unknown' : ratio.toFixed(1)}:1 (${nf.format(facts.bytes)} bytes)`,
      expected: `At most ${out.maxCompressionRatio}:1 (at least ${nf.format(minBytes)} bytes)`,
    });
  }
  if (out.densityPpi !== null) {
    checks.push({
      id: 'density',
      status: facts.densityPpi === out.densityPpi && !facts.hasExif ? 'pass' : 'block',
      measured: facts.densityPpi ? `${facts.densityPpi} ppi` : 'Not set',
      expected: `${out.densityPpi} ppi`,
    });
  }
  checks.push({
    id: 'metadata',
    status: facts.hasExif ? 'block' : 'pass',
    measured: facts.hasExif ? 'Camera metadata present' : 'Location and camera data removed',
    expected: 'No location or camera metadata',
  });
  return { facts, checks, blocked: checks.some((c) => c.status === 'block') };
}

export function formatBytes(n: number): string {
  return `${nf.format(n)} bytes (${(n / 1000).toFixed(1)} kB)`;
}
