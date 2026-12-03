import { describe, expect, it } from 'vitest';
import { faceGeometry, type Landmark } from '@/lib/vision/face';
import { estimateFindings, measureFace } from '@/lib/checks';
import { getProfile } from '@/lib/profiles';
import { suggestTransform, type Transform } from '@/lib/photo/geometry';
import { allOpaque } from '@/lib/photo/browser';
import { checkDecodedSize, checkFileSize, INPUT_LIMITS } from '@/lib/photo/input';

function landmarks(cx: number, eyeY: number, foreheadY: number, chinY: number, eyeDx: number): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 478 }, () => ({ x: cx, y: eyeY }));
  lm[10] = { x: cx, y: foreheadY };
  lm[152] = { x: cx, y: chinY };
  lm[234] = { x: cx - eyeDx * 2, y: eyeY };
  lm[454] = { x: cx + eyeDx * 2, y: eyeY };
  lm[468] = { x: cx - eyeDx, y: eyeY };
  lm[473] = { x: cx + eyeDx, y: eyeY };
  return lm;
}

describe('eye-position advice (BUG-04)', () => {
  const src = { w: 3000, h: 4000 };
  const out = { w: 600, h: 600 };
  const face = faceGeometry(landmarks(0.5, 0.4, 0.31, 0.55, 0.04), src.w, src.h)!;

  for (const id of ['us-visa', 'us-passport-2in'] as const) {
    const profile = getProfile(id);
    const fr = profile.framing!;
    const { transform: base } = suggestTransform(face, fr, src, out);
    const distance = (t: Transform) => {
      const e = measureFace(face, t, src, out).eyeFromBottomPct;
      return Math.max(0, fr.eyeFromBottomMinPct - e, e - fr.eyeFromBottomMaxPct);
    };
    const advice = (t: Transform) =>
      estimateFindings({ profile, out, src, transform: t, faces: [face], stats: null, child: false }).find(
        (f) => f.id === 'eyeLine',
      )!;

    for (const [label, dy] of [
      ['eyes too low', 120],
      ['eyes too high', -120],
    ] as const) {
      it(`${id}: following the advice when ${label} moves the eyes toward the band`, () => {
        const t = { ...base, ty: base.ty + dy };
        expect(distance(t)).toBeGreaterThan(0);
        const f = advice(t);
        expect(f.status).toBe('attention');
        const dir = /Move the photo (up|down)\./.exec(f.detail)?.[1];
        expect(dir).toBeDefined();
        // Output y grows downward: moving the photo up means a smaller ty.
        const moved = { ...t, ty: t.ty + (dir === 'up' ? -40 : 40) };
        expect(distance(moved)).toBeLessThan(distance(t));
      });
    }
  }
});

describe('opacity check (BUG-03, BUG-07)', () => {
  const px = (alpha: number) => new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, alpha]);
  it('accepts only fully opaque pixels', () => {
    expect(allOpaque(px(255))).toBe(true);
    for (const a of [0, 128, 249, 250, 254]) expect(allOpaque(px(a))).toBe(false);
  });
});

describe('early input limits (BUG-05, PHOTO-GAP-01)', () => {
  it('rejects by File.size before reading', () => {
    expect(checkFileSize(0)).toBe('empty');
    expect(checkFileSize(INPUT_LIMITS.maxBytes - 1)).toBeNull();
    expect(checkFileSize(INPUT_LIMITS.maxBytes)).toBeNull();
    expect(checkFileSize(INPUT_LIMITS.maxBytes + 1)).toBe('too-large-bytes');
  });

  it('applies min and max decoded dimensions to every format', () => {
    expect(checkDecodedSize(99, 4000)).toBe('too-small');
    expect(checkDecodedSize(100, 100)).toBeNull();
    expect(checkDecodedSize(6000, 4001)).toBe('too-large-pixels');
    expect(checkDecodedSize(6000, 4000)).toBeNull();
  });
});
