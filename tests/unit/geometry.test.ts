import { describe, expect, it } from 'vitest';
import {
  clampTransform,
  initialTransform,
  isCovered,
  minCoverScale,
  panWithZoomAssist,
  outputToSource,
  sourceToOutput,
  suggestTransform,
  type Transform,
} from '@/lib/photo/geometry';

const src = { w: 3000, h: 4000 };
const out = { w: 600, h: 600 };

describe('crop geometry', () => {
  it('initial transform covers the output with the short side', () => {
    const t = initialTransform(src, out);
    expect(t.scale).toBeCloseTo(600 / 3000);
    expect(isCovered(t, src, out)).toBe(true);
  });

  it('round-trips points', () => {
    const t: Transform = { scale: 0.3, tx: 40, ty: -25, quarterTurns: 1, fineDeg: 4 };
    const p = { x: 1234, y: 2345 };
    const q = outputToSource(sourceToOutput(p, t, src, out), t, src, out);
    expect(q.x).toBeCloseTo(p.x);
    expect(q.y).toBeCloseTo(p.y);
  });

  it('clamps zoom-out and panning so no empty area appears', () => {
    const t = clampTransform({ scale: 0.01, tx: 99999, ty: -99999, quarterTurns: 0, fineDeg: 0 }, src, out);
    expect(t.scale).toBeCloseTo(0.2);
    expect(isCovered(t, src, out)).toBe(true);
  });

  it('stays covered under random rotations, pans and zooms', () => {
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 500; i++) {
      const raw: Transform = {
        scale: r() * 2,
        tx: (r() - 0.5) * 4000,
        ty: (r() - 0.5) * 4000,
        quarterTurns: Math.floor(r() * 4) as Transform['quarterTurns'],
        fineDeg: (r() - 0.5) * 30,
      };
      const t = clampTransform(raw, src, out);
      expect(Math.abs(t.fineDeg)).toBeLessThanOrEqual(10);
      expect(isCovered(t, src, out, 1e-6)).toBe(true);
    }
  });

  it('min cover scale grows with rotation', () => {
    expect(minCoverScale(src, out, (10 * Math.PI) / 180)).toBeGreaterThan(minCoverScale(src, out, 0));
  });

  it('suggests framing that puts eyes and head in the profile bands', () => {
    const face = { centerX: 1500, eyeY: 1500, crownY: 1000, chinY: 2200, rollDeg: 0 };
    const framing = { headMinPct: 50, headMaxPct: 69, eyeFromBottomMinPct: 56, eyeFromBottomMaxPct: 69 };
    const { transform, feasible } = suggestTransform(face, framing, src, out);
    expect(feasible).toBe(true);
    const crown = sourceToOutput({ x: 1500, y: 1000 }, transform, src, out);
    const chin = sourceToOutput({ x: 1500, y: 2200 }, transform, src, out);
    const eye = sourceToOutput({ x: 1500, y: 1500 }, transform, src, out);
    const head = chin.y - crown.y;
    expect(head).toBeGreaterThanOrEqual(300);
    expect(head).toBeLessThanOrEqual(414);
    expect(eye.y).toBeGreaterThanOrEqual(186);
    expect(eye.y).toBeLessThanOrEqual(264);
    expect(eye.x).toBeCloseTo(300);
  });

  it('reports infeasible when the head is too close to the edge', () => {
    const face = { centerX: 100, eyeY: 150, crownY: 0, chinY: 600, rollDeg: 0 };
    const framing = { headMinPct: 50, headMaxPct: 69, eyeFromBottomMinPct: 56, eyeFromBottomMaxPct: 69 };
    const r = suggestTransform(face, framing, src, out);
    expect(r.feasible).toBe(false);
    expect(isCovered(r.transform, src, out)).toBe(true);
  });
});

describe('pan with zoom assist', () => {
  it('lets a portrait photo move sideways at 100 % by zooming just enough', () => {
    const t0 = initialTransform(src, out);
    // clamp alone blocks the move
    expect(clampTransform({ ...t0, tx: 60 }, src, out).tx).toBeCloseTo(0, 6);
    const t = panWithZoomAssist({ ...t0, tx: 60 }, src, out);
    expect(t.tx).toBeCloseTo(60, 1);
    expect(t.scale).toBeGreaterThan(t0.scale);
    // minimal: image half width = frame half width + offset
    expect((src.w * t.scale) / 2).toBeCloseTo(out.w / 2 + 60, 0);
    expect(isCovered(t, src, out)).toBe(true);
  });

  it('keeps the scale when the move already fits, and stays covered when rotated', () => {
    const t0 = initialTransform(src, out);
    const v = panWithZoomAssist({ ...t0, ty: 80 }, src, out);
    expect(v.scale).toBeCloseTo(t0.scale, 9);
    expect(v.ty).toBeCloseTo(80, 6);
    const r = panWithZoomAssist({ ...t0, fineDeg: 6, tx: -90, ty: 40 }, src, out);
    expect(isCovered(r, src, out)).toBe(true);
    expect(r.tx).toBeCloseTo(-90, 1);
  });

  it('caps at maximum zoom and still covers the frame', () => {
    const t0 = initialTransform(src, out);
    const t = panWithZoomAssist({ ...t0, tx: 1e6 }, src, out);
    expect(t.scale).toBeCloseTo(minCoverScale(src, out, 0) * 8, 6);
    expect(isCovered(t, src, out)).toBe(true);
  });
});
