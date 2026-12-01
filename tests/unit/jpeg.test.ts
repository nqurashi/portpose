import { describe, expect, it } from 'vitest';
import {
  buildExifOrientationSegment,
  finalizeJpeg,
  hasExif,
  insertSegmentAfterSoi,
  parseJpeg,
  readExifOrientation,
  readFrameInfo,
  readJfifDensity,
} from '@/lib/photo/jpeg';
import { decodes, encodeJpeg } from './helpers/images';

describe('jpeg byte helpers', () => {
  const base = encodeJpeg(64, 48, 'gradient');

  it('reads frame size', () => {
    expect(readFrameInfo(base)).toMatchObject({ width: 64, height: 48, components: 3, progressive: false });
  });

  it('reads EXIF orientation', () => {
    for (const o of [1, 3, 6, 8]) {
      const withExif = insertSegmentAfterSoi(base, buildExifOrientationSegment(o));
      expect(readExifOrientation(withExif)).toBe(o);
    }
    expect(readExifOrientation(base)).toBe(1);
  });

  it('writes 300 ppi JFIF density and removes EXIF', async () => {
    const withExif = insertSegmentAfterSoi(base, buildExifOrientationSegment(6));
    expect(hasExif(withExif)).toBe(true);
    const out = finalizeJpeg(withExif, { densityPpi: 300 });
    expect(hasExif(out)).toBe(false);
    expect(readJfifDensity(out)).toEqual({ units: 1, x: 300, y: 300 });
    expect(readFrameInfo(out)).toMatchObject({ width: 64, height: 48 });
    expect(await decodes(out)).toBe(true);
    // exactly one APP0
    expect(parseJpeg(out).segments.filter((s) => s.marker === 0xe0)).toHaveLength(1);
  });

  it('writes aspect-only density when no ppi is required', () => {
    const out = finalizeJpeg(base, { densityPpi: null });
    expect(readJfifDensity(out)).toEqual({ units: 0, x: 1, y: 1 });
  });

  it('removes comments and unknown app segments but keeps ICC profiles', () => {
    const com = new Uint8Array([0xff, 0xfe, 0x00, 0x07, 0x47, 0x50, 0x53, 0x3a, 0x31]); // "GPS:1"
    const iccPayload = [...'ICC_PROFILE\0'].map((c) => c.charCodeAt(0)).concat([1, 1, 0, 0]);
    const icc = new Uint8Array([0xff, 0xe2, 0x00, iccPayload.length + 2, ...iccPayload]);
    const xmpPayload = [...'http://ns.adobe.com/xap/1.0/\0'].map((c) => c.charCodeAt(0));
    const xmp = new Uint8Array([0xff, 0xe1, 0x00, xmpPayload.length + 2, ...xmpPayload]);
    let b = insertSegmentAfterSoi(base, com);
    b = insertSegmentAfterSoi(b, icc);
    b = insertSegmentAfterSoi(b, xmp);
    const out = finalizeJpeg(b, { densityPpi: 300 });
    const markers = parseJpeg(out).segments.map((s) => s.marker);
    expect(markers).not.toContain(0xfe);
    expect(markers).not.toContain(0xe1);
    expect(markers).toContain(0xe2);
  });

  it('throws on non-JPEG and truncated input', () => {
    expect(() => parseJpeg(new Uint8Array([1, 2, 3, 4]))).toThrow();
    expect(() => parseJpeg(base.subarray(0, 30))).toThrow();
  });
});
