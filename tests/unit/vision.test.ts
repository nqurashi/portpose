import { describe, expect, it } from 'vitest';
import { faceGeometry, CROWN_FACTOR, type Landmark } from '@/lib/vision/face';
import { isSameOrigin } from '@/lib/vision/guard';
import { imageStats } from '@/lib/photo/analysis';
import { estimateFindings, facesInFrame, measureFace, confirmIds } from '@/lib/checks';
import { getProfile } from '@/lib/profiles';
import { suggestTransform, initialTransform } from '@/lib/photo/geometry';
import { makeRgba } from './helpers/images';

/** Synthetic landmark set: only the indices PortPose reads are meaningful. */
function landmarks(opts: {
  cx: number;
  eyeY: number;
  foreheadY: number;
  chinY: number;
  eyeDx: number;
  roll?: number;
}): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 478 }, () => ({ x: opts.cx, y: opts.eyeY }));
  const r = ((opts.roll ?? 0) * Math.PI) / 180;
  lm[10] = { x: opts.cx, y: opts.foreheadY };
  lm[152] = { x: opts.cx, y: opts.chinY };
  lm[234] = { x: opts.cx - opts.eyeDx * 2, y: opts.eyeY };
  lm[454] = { x: opts.cx + opts.eyeDx * 2, y: opts.eyeY };
  lm[468] = { x: opts.cx - opts.eyeDx * Math.cos(r), y: opts.eyeY - opts.eyeDx * Math.sin(r) };
  lm[473] = { x: opts.cx + opts.eyeDx * Math.cos(r), y: opts.eyeY + opts.eyeDx * Math.sin(r) };
  return lm;
}

const src = { w: 3000, h: 4000 };
const out = { w: 600, h: 600 };

describe('face geometry', () => {
  it('maps normalised landmarks to source pixels and estimates the crown', () => {
    const g = faceGeometry(
      landmarks({ cx: 0.5, eyeY: 0.4, foreheadY: 0.3, chinY: 0.55, eyeDx: 0.05 }),
      src.w,
      src.h,
    )!;
    expect(g.centerX).toBeCloseTo(1500);
    expect(g.eyeY).toBeCloseTo(1600);
    expect(g.chinY).toBeCloseTo(2200);
    expect(g.crownY).toBeCloseTo(2200 - (2200 - 1200) * CROWN_FACTOR);
    expect(g.rollDeg).toBeCloseTo(0);
  });

  it('measures roll', () => {
    const g = faceGeometry(
      landmarks({ cx: 0.5, eyeY: 0.4, foreheadY: 0.3, chinY: 0.55, eyeDx: 0.05, roll: 8 }),
      4000,
      4000,
    )!;
    expect(g.rollDeg).toBeCloseTo(8, 0);
  });

  it('returns null for incomplete landmarks', () => {
    expect(faceGeometry([], 100, 100)).toBeNull();
  });
});

describe('estimated findings', () => {
  const visa = getProfile('us-visa');
  const face = faceGeometry(
    landmarks({ cx: 0.5, eyeY: 0.4, foreheadY: 0.31, chinY: 0.55, eyeDx: 0.04 }),
    src.w,
    src.h,
  )!;
  const stats = { meanLuma: 150, clippedHigh: 0, clippedLow: 0, sharpness: 100 };

  it('suggested framing meets head, eye, tilt and single-face estimates', () => {
    const { transform } = suggestTransform(face, visa.framing!, src, out);
    const f = estimateFindings({ profile: visa, out, src, transform, faces: [face], stats, child: false });
    expect(Object.fromEntries(f.map((x) => [x.id, x.status]))).toEqual({
      singleFace: 'meets',
      headHeight: 'meets',
      eyeLine: 'meets',
      tilt: 'meets',
      sharpness: 'meets',
      exposure: 'meets',
    });
  });

  it('flags a too-small head and wrong eye line on the default full-width crop', () => {
    const t = initialTransform(src, out);
    const m = measureFace(face, t, src, out);
    expect(m.headPct).toBeLessThan(50);
    const f = estimateFindings({ profile: visa, out, src, transform: t, faces: [face], stats, child: false });
    expect(f.find((x) => x.id === 'headHeight')?.status).toBe('attention');
  });

  it('reports unable (never blocked) when face guidance is unavailable', () => {
    const f = estimateFindings({
      profile: visa,
      out,
      src,
      transform: initialTransform(src, out),
      faces: null,
      stats: null,
      child: false,
    });
    expect(f.every((x) => x.status === 'unable')).toBe(true);
  });

  it('flags multiple faces in frame', () => {
    const second = {
      ...face,
      centerX: face.centerX + 300,
      eyeLeft: { ...face.eyeLeft, x: face.eyeLeft.x + 300 },
      eyeRight: { ...face.eyeRight, x: face.eyeRight.x + 300 },
    };
    const t = initialTransform(src, out);
    expect(facesInFrame([face, second], t, src, out)).toHaveLength(2);
    const f = estimateFindings({
      profile: visa,
      out,
      src,
      transform: t,
      faces: [face, second],
      stats,
      child: false,
    });
    expect(f.find((x) => x.id === 'singleFace')?.status).toBe('attention');
  });

  it('flags tilt, darkness and blur', () => {
    const tilted = faceGeometry(
      landmarks({ cx: 0.5, eyeY: 0.4, foreheadY: 0.31, chinY: 0.55, eyeDx: 0.04, roll: 9 }),
      src.w,
      src.h,
    )!;
    const { transform } = suggestTransform({ ...tilted, rollDeg: 0 }, visa.framing!, src, out);
    const f = estimateFindings({
      profile: visa,
      out,
      src,
      transform,
      faces: [tilted],
      stats: { meanLuma: 40, clippedHigh: 0, clippedLow: 0.2, sharpness: 2 },
      child: false,
    });
    const by = Object.fromEntries(f.map((x) => [x.id, x.status]));
    expect(by.tilt).toBe('attention');
    expect(by.exposure).toBe('attention');
    expect(by.sharpness).toBe('attention');
  });

  it('custom profile has no framing checks and no confirm checklist', () => {
    const c = getProfile('custom');
    const f = estimateFindings({
      profile: c,
      out,
      src,
      transform: initialTransform(src, out),
      faces: [face],
      stats,
      child: false,
    });
    expect(f.map((x) => x.id)).toEqual(['singleFace', 'sharpness', 'exposure']);
    expect(confirmIds(c)).toEqual([]);
    expect(confirmIds(visa)).toEqual(['recency', 'noEdits', 'headwear']);
  });
});

describe('image statistics', () => {
  it('noise is sharper than a gradient; flat bright image is clipped', () => {
    const noise = imageStats(makeRgba(100, 100, 'noise'), 100, 100);
    const grad = imageStats(makeRgba(100, 100, 'gradient'), 100, 100);
    expect(noise.sharpness).toBeGreaterThan(grad.sharpness * 10);
    const white = new Uint8Array(50 * 50 * 4).fill(255);
    expect(imageStats(white, 50, 50).clippedHigh).toBe(1);
  });

  it('respects the region', () => {
    const s = imageStats(makeRgba(100, 100, 'gradient'), 100, 100, { x: 0, y: 0, w: 10, h: 10 });
    expect(s.meanLuma).toBeLessThan(60);
  });
});

describe('network guard', () => {
  it('allows only same-origin, blob and data URLs', () => {
    const o = 'https://portpose.com';
    expect(isSameOrigin('/mediapipe/models/x.task', o)).toBe(true);
    expect(isSameOrigin('https://portpose.com/a', o)).toBe(true);
    expect(isSameOrigin('blob:https://portpose.com/123', o)).toBe(true);
    expect(isSameOrigin('https://odml.pa.googleapis.com/v1/log', o)).toBe(false);
    expect(isSameOrigin('https://f1visaexperts.com/', o)).toBe(false);
  });
});
