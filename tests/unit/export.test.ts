import { describe, expect, it } from 'vitest';
import jpeg from 'jpeg-js';
import { getProfile } from '@/lib/profiles';
import { exportFilename, exportJpeg, validateCustomSize } from '@/lib/photo/export';
import { searchQuality } from '@/lib/photo/encode';
import { hasExif, readFrameInfo, readJfifDensity } from '@/lib/photo/jpeg';
import { decodes, encoderFor } from './helpers/images';

const visa = getProfile('us-visa');
const passport = getProfile('us-passport-2in');
const custom = getProfile('custom');

describe('quality search', () => {
  it('lands inside the visa byte window for typical and detailed images', async () => {
    for (const pattern of ['portrait', 'noise'] as const) {
      const r = await searchQuality(encoderFor(600, 600, pattern), { minBytes: 54000, maxBytes: 240000 });
      if (pattern === 'noise' && !r.ok) {
        expect(r.reason).toBe('too-detailed');
        continue;
      }
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.bytes.length).toBeLessThanOrEqual(240000);
        expect(r.bytes.length).toBeGreaterThanOrEqual(54000);
        expect(r.attempts).toBeLessThanOrEqual(14);
      }
    }
  });

  it('reports too-detailed when even the lowest acceptable quality is too big', async () => {
    const r = await searchQuality(encoderFor(600, 600, 'noise'), { minBytes: 54000, maxBytes: 240000 });
    expect(r).toMatchObject({ ok: false, reason: 'too-detailed' });
  });

  it('reports too-flat when the minimum cannot be reached', async () => {
    const r = await searchQuality(encoderFor(600, 600, 'flat'), { minBytes: 54000, maxBytes: 240000 });
    expect(r).toMatchObject({ ok: false, reason: 'too-flat' });
  });

  it('uses default quality when there is no window', async () => {
    const r = await searchQuality(encoderFor(300, 300, 'noise'), { minBytes: null, maxBytes: null });
    expect(r).toMatchObject({ ok: true, quality: 0.92, attempts: 1 });
  });

  it('reduces quality to meet a max-bytes limit', async () => {
    const r = await searchQuality(encoderFor(600, 600, 'portrait', 3), { minBytes: null, maxBytes: 50000 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.bytes.length).toBeLessThanOrEqual(50000);
      expect(r.bytes.length).toBeGreaterThan(40000);
      expect(r.quality).toBeLessThan(0.92);
    }
  });
});

describe('exportJpeg (independently decoded)', () => {
  it('us-visa: 600x600 JPEG within 54,000..240,000 bytes, no EXIF', async () => {
    const r = await exportJpeg(
      { profile: visa, widthPx: 600, heightPx: 600, backgroundReplaced: false },
      encoderFor(600, 600, 'portrait'),
      decodes,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const d = jpeg.decode(r.bytes, { useTArray: true });
    expect([d.width, d.height]).toEqual([600, 600]);
    expect(r.bytes.length).toBeGreaterThanOrEqual(54000);
    expect(r.bytes.length).toBeLessThanOrEqual(240000);
    expect(hasExif(r.bytes)).toBe(false);
    expect(r.filename).toBe('portpose-us-visa-600x600.jpg');
    expect(r.checks.every((c) => c.status === 'pass')).toBe(true);
  });

  it('us-passport-2in: 600x600 with 300 ppi JFIF density', async () => {
    const r = await exportJpeg(
      { profile: passport, widthPx: 600, heightPx: 600, backgroundReplaced: false },
      encoderFor(600, 600, 'portrait'),
      decodes,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(readJfifDensity(r.bytes)).toEqual({ units: 1, x: 300, y: 300 });
    expect(readFrameInfo(r.bytes)).toMatchObject({ width: 600, height: 600 });
    expect(r.filename).toBe('portpose-us-passport-2x2in-600x600.jpg');
  });

  it('custom: arbitrary size, white background filename', async () => {
    const r = await exportJpeg(
      { profile: custom, widthPx: 413, heightPx: 531, backgroundReplaced: true },
      encoderFor(413, 531, 'portrait'),
      decodes,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(readFrameInfo(r.bytes)).toMatchObject({ width: 413, height: 531 });
    expect(r.filename).toBe('portpose-custom-white-background-413x531.jpg');
  });

  it('never exports a replaced background under a U.S. profile', async () => {
    for (const profile of [visa, passport]) {
      const r = await exportJpeg(
        { profile, widthPx: 600, heightPx: 600, backgroundReplaced: true },
        encoderFor(600, 600, 'portrait'),
        decodes,
      );
      expect(r).toMatchObject({ ok: false, reason: 'policy' });
    }
  });

  it('blocks output that fails independent decode', async () => {
    const r = await exportJpeg(
      { profile: custom, widthPx: 200, heightPx: 200, backgroundReplaced: false },
      encoderFor(200, 200, 'portrait'),
      async () => false,
    );
    expect(r).toMatchObject({ ok: false, reason: 'verify-failed' });
  });

  it('blocks output with the wrong dimensions', async () => {
    const r = await exportJpeg(
      { profile: visa, widthPx: 600, heightPx: 600, backgroundReplaced: false },
      encoderFor(599, 600, 'portrait'),
      decodes,
    );
    expect(r).toMatchObject({ ok: false, reason: 'verify-failed' });
  });
});

describe('custom size validation and filenames', () => {
  it('enforces 100..4096 px and 16 MP', () => {
    expect(validateCustomSize(custom, 600, 600)).toBeNull();
    expect(validateCustomSize(custom, 99, 600)).toMatch(/at least 100/);
    expect(validateCustomSize(custom, 4097, 100)).toMatch(/at most 4,096/);
    expect(validateCustomSize(custom, 4096, 4096)).toMatch(/16 million/);
    expect(validateCustomSize(custom, 4000, 4000)).toBeNull();
    expect(validateCustomSize(custom, 600.5, 600)).toMatch(/whole pixels/);
  });

  it('builds neutral filenames', () => {
    expect(exportFilename({ profile: custom, widthPx: 100, heightPx: 200, backgroundReplaced: false })).toBe(
      'portpose-custom-100x200.jpg',
    );
  });
});
