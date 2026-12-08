import { describe, expect, it } from 'vitest';
import { getProfile } from '@/lib/profiles';
import type { CheckId } from '@/lib/profiles/schema';
import {
  alignedPatch,
  backgroundMeasure,
  crownFromMask,
  eyesVerdict,
  glassesMeasure,
  headPose,
  lightingMeasure,
  mouthVerdict,
  poseVerdict,
  type PersonMask,
} from '@/lib/vision/measure';
import { cannedMeasures } from '@/lib/vision/testSeam';
import type { CandidateMeasures } from '@/lib/vision/candidate';
import { decide, declarationIds, evaluatePhoto, statusFor, type Analysis } from '@/lib/validation';

const visa = getProfile('us-visa');
const passport = getProfile('us-passport-2in');
const custom = getProfile('custom');
const SIZE = { w: 600, h: 600 };

function rgba(w: number, h: number, fill: (x: number, y: number) => [number, number, number]) {
  const d = new Uint8ClampedArray(w * h * 4);
  let seed = 7;
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5) * 4;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fill(x, y);
      const n = noise();
      d.set([r + n, g + n, b + n, 255], (y * w + x) * 4);
    }
  return { data: d, width: w, height: h };
}

/** Person = ellipse in the middle; background = everything else. */
function ellipseMask(w: number, h: number): PersonMask {
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = ((x - w / 2) / (w * 0.28)) ** 2 + ((y - h * 0.6) / (h * 0.45)) ** 2;
      data[y * w + x] = v < 1 ? 255 : 0;
    }
  return { data, width: w, height: h };
}

const done = (m: CandidateMeasures): Analysis => ({ state: 'done', measures: m });
const all = (p = visa) => new Set(declarationIds(p));
const none = new Set<CheckId>();

function decision(
  m: Analysis,
  opts: { p?: typeof visa; reviewed?: Set<CheckId>; declared?: Set<CheckId>; child?: boolean; fileOk?: boolean | null } = {},
) {
  const p = opts.p ?? visa;
  const results = evaluatePhoto(p, m, { child: !!opts.child });
  return {
    results,
    d: decide({
      profile: p,
      fileOk: opts.fileOk === undefined ? true : opts.fileOk,
      analysis: m,
      results,
      reviewed: opts.reviewed ?? none,
      declared: opts.declared ?? all(p),
    }),
  };
}

describe('measurements', () => {
  it('reads head pose from the facial transformation matrix', () => {
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const z = headPose(identity)!;
    for (const v of [z.pitchDeg, z.yawDeg, z.rollDeg]) expect(v).toBeCloseTo(0, 9);
    const a = (20 * Math.PI) / 180; // yaw 20 degrees (rotation about y)
    const yaw = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1];
    const p = headPose(yaw)!;
    expect(Math.abs(p.yawDeg)).toBeCloseTo(20, 5);
    expect(poseVerdict(p)).toBe('fail');
    // Pitch is measured from the model's +3 degree bias: camera below the face reads negative.
    expect(poseVerdict({ pitchDeg: -10, yawDeg: 0, rollDeg: 0 })).toBe('uncertain');
    expect(poseVerdict({ pitchDeg: -14, yawDeg: 0, rollDeg: 0 })).toBe('fail');
    expect(poseVerdict({ pitchDeg: 12, yawDeg: 0, rollDeg: 0 })).toBe('pass');
    expect(poseVerdict({ pitchDeg: 4, yawDeg: -6, rollDeg: 0 })).toBe('pass');
    expect(headPose([1, 2])).toBeNull();
  });

  it('classifies eyes and mouth from blendshapes', () => {
    expect(eyesVerdict({ blink: 0.1, gaze: 0.1 })).toBe('pass');
    expect(eyesVerdict({ blink: 0.45, gaze: 0.5 })).toBe('uncertain');
    expect(eyesVerdict({ blink: 0.1, gaze: 0.7 })).toBe('uncertain');
    expect(eyesVerdict({ blink: 0.8, gaze: 0.1 })).toBe('fail');
    expect(mouthVerdict({ jawOpen: 0.05 }).verdict).toBe('pass');
    expect(mouthVerdict({ jawOpen: 0.25 }).verdict).toBe('uncertain');
    expect(mouthVerdict({ jawOpen: 0.5 }).verdict).toBe('fail');
  });

  it('detects a thin frame line across the nose bridge and ignores plain skin', () => {
    const eyeL = { x: 150, y: 200 };
    const eyeR = { x: 250, y: 200 };
    const skin = rgba(400, 400, () => [200, 160, 140]);
    expect(glassesMeasure(alignedPatch(skin, eyeL, eyeR)!).level).toBe('none');
    // 2 px bright metal bridge just above the eye line, as in the owner's reference photo
    const framed = rgba(400, 400, (x, y) => (y >= 193 && y <= 194 && x > 110 && x < 290 ? [250, 230, 160] : [200, 160, 140]));
    const g = glassesMeasure(alignedPatch(framed, eyeL, eyeR)!);
    expect(g.level).toBe('detected');
    expect(alignedPatch(skin, eyeL, { x: 152, y: 200 })).toBeNull();
  });

  it('passes a plain white background and fails a dark one or local objects', () => {
    const mask = ellipseMask(300, 300);
    const white = backgroundMeasure(rgba(300, 300, () => [240, 240, 238]), mask);
    expect(white.verdict).toBe('pass');
    const cabinets = backgroundMeasure(rgba(300, 300, () => [90, 60, 45]), mask);
    expect(cabinets).toMatchObject({ verdict: 'fail', reason: 'not-white' });
    const shelf = backgroundMeasure(
      rgba(300, 300, (x, y) => (x < 50 && y < 100 ? (x % 8 < 4 ? [40, 80, 160] : [200, 40, 40]) : [240, 240, 238])),
      mask,
    );
    expect(shelf).toMatchObject({ verdict: 'fail', reason: 'objects' });
    const full: PersonMask = { data: new Uint8Array(300 * 300).fill(255), width: 300, height: 300 };
    expect(backgroundMeasure(rgba(300, 300, () => [240, 240, 240]), full)).toMatchObject({
      verdict: 'uncertain',
      reason: 'too-little',
    });
  });

  it('finds side shadows by comparing cheeks', () => {
    const even = rgba(400, 400, () => [180, 150, 130]);
    expect(lightingMeasure(even, { x: 150, y: 200 }, { x: 250, y: 200 })!.verdict).toBe('pass');
    const half = rgba(400, 400, (x) => (x < 200 ? [60, 50, 40] : [190, 160, 140]));
    expect(lightingMeasure(half, { x: 150, y: 200 }, { x: 250, y: 200 })!.verdict).toBe('fail');
  });

  it('uses the mask for the top of the hair, and falls back when it touches the edge', () => {
    const m = ellipseMask(300, 300); // top of ellipse at y = 0.6h - 0.45h = 0.15h = 45
    const crown = crownFromMask(m, { w: 300, h: 300 }, 150, 40, 120, 120);
    expect(crown).toBeGreaterThan(40);
    expect(crown).toBeLessThan(50);
    const full: PersonMask = { data: new Uint8Array(300 * 300).fill(255), width: 300, height: 300 };
    expect(crownFromMask(full, { w: 300, h: 300 }, 150, 40, 120, 120)).toBeNull();
  });
});

describe('export decision (validation policy)', () => {
  it('reference case PP-CASE-001: glasses and objects behind blocks with retake guidance', () => {
    const m = cannedMeasures('glasses', SIZE);
    m.background = cannedMeasures('background', SIZE).background;
    const { d, results } = decision(done(m));
    expect(d.overall).toBe('retake');
    expect(d.canRelease).toBe(false);
    const eyewear = results.find((r) => r.id === 'eyewear')!;
    expect(eyewear.outcome).toBe('fail');
    expect(eyewear.reviewable).toBe(false);
    expect(statusFor(eyewear)).toBe('blocked');
    expect(results.find((r) => r.id === 'background')!.outcome).toBe('fail');
    // Reflections: eyes are reported as uncertain, never as "closed"
    const eyes = results.find((r) => r.id === 'eyesOpen')!;
    expect(eyes.outcome).toBe('uncertain');
    expect(eyes.detail).not.toMatch(/closed/i);
    // A confirmation can never override a failed visual check
    const forced = decision(done(m), { reviewed: new Set<CheckId>(['eyewear', 'background', 'eyesOpen']) });
    expect(forced.d.canRelease).toBe(false);
  });

  it('a compliant photo still needs the declarations, then releases', () => {
    const m = done(cannedMeasures('compliant', SIZE));
    expect(decision(m, { declared: none }).d).toMatchObject({ overall: 'confirm', canRelease: false });
    expect(decision(m, { declared: none }).d.pendingDeclarations).toEqual(['recency', 'noEdits', 'headwear']);
    const ok = decision(m);
    expect(ok.d).toMatchObject({ overall: 'passed', canRelease: true });
    expect(ok.results.every((r) => r.outcome === 'pass')).toBe(true);
  });

  it('every required automatic check of both U.S. profiles produces a result', () => {
    for (const p of [visa, passport]) {
      const ids = p.checks.filter((c) => c.class === 'estimate').map((c) => c.id);
      const res = evaluatePhoto(p, done(cannedMeasures('compliant', SIZE)), { child: false });
      expect(res.map((r) => r.id)).toEqual(ids);
      expect(res.every((r) => r.required)).toBe(true);
    }
  });

  it('an uncertain estimate needs the user to review it, bound to the user review only', () => {
    const m = done(cannedMeasures('possible-glasses', SIZE));
    const blocked = decision(m);
    expect(blocked.d).toMatchObject({ overall: 'confirm', canRelease: false, pendingReviews: ['eyewear'] });
    expect(statusFor(blocked.results.find((r) => r.id === 'eyewear')!)).toBe('unable');
    expect(decision(m, { reviewed: new Set<CheckId>(['eyewear']) }).d.canRelease).toBe(true);
  });

  it('pending, failed and missing analysis never pass (AT03, AT04)', () => {
    expect(decision({ state: 'pending' }).d).toMatchObject({ overall: 'checking', canRelease: false });
    const failed = decision({ state: 'failed', message: 'x' });
    expect(failed.d).toMatchObject({ overall: 'unverified', canRelease: false });
    expect(failed.results.every((r) => r.outcome === 'unavailable' && r.fix === 'retry')).toBe(true);
    const noBg = cannedMeasures('compliant', SIZE);
    noBg.background = null;
    expect(decision(done(noBg)).d).toMatchObject({ overall: 'unverified', canRelease: false });
    // A result list that lacks a required check is treated as unverified
    const m = done(cannedMeasures('compliant', SIZE));
    const results = evaluatePhoto(visa, m, { child: false }).filter((r) => r.id !== 'background');
    expect(
      decide({ profile: visa, fileOk: true, analysis: m, results, reviewed: none, declared: all() }).canRelease,
    ).toBe(false);
  });

  it('file problems and files still being built block release', () => {
    const m = done(cannedMeasures('compliant', SIZE));
    expect(decision(m, { fileOk: null }).d.overall).toBe('checking');
    expect(decision(m, { fileOk: false }).d).toMatchObject({ overall: 'file', canRelease: false });
  });

  it('no face blocks with retake; framing problems ask for an adjustment', () => {
    expect(decision(done(cannedMeasures('no-face', SIZE))).d.overall).toBe('retake');
    const small = cannedMeasures('compliant', SIZE);
    small.face!.headPct = 40;
    const { d, results } = decision(done(small));
    expect(d.overall).toBe('adjust');
    const head = results.find((r) => r.id === 'headHeight')!;
    expect(head.fix).toBe('adjust');
    expect(statusFor(head)).toBe('attention');
    expect(head.detail).toMatch(/Zoom in/);
  });

  describe('child eyes rule', () => {
    const eyes = (o: Parameters<typeof decision>[1]) => {
      const res = decision(done(o?.p === passport ? partly() : closed()), o);
      return { ...res, eyes: res.results.find((r) => r.id === 'eyesOpen')! };
    };
    const closed = () => cannedMeasures('eyes-closed', SIZE);
    const partly = () => cannedMeasures('eyes-partly', SIZE);

    it('visa: selecting child cannot unlock closed eyes', () => {
      const { d, eyes: e } = eyes({ child: true });
      expect(e.outcome).toBe('fail');
      expect(e.detail).toMatch(/babies and toddlers/);
      expect(d.overall).toBe('retake');
      expect(d.canRelease).toBe(false);
      // Partly open eyes are not waived either
      const p = decision(done(partly()), { child: true });
      expect(p.results.find((r) => r.id === 'eyesOpen')!.outcome).toBe('fail');
      expect(p.d.canRelease).toBe(false);
    });

    it('passport: a baby with partly open eyes is resolved by the infant exception only', () => {
      expect(decision(done(partly()), { p: passport }).d.canRelease).toBe(false);
      const { d, eyes: e } = eyes({ p: passport, child: true });
      expect(e.outcome).toBe('exception');
      expect(e.detail).toMatch(/partly open/);
      expect(d.canRelease).toBe(true);
      // The exception clears no other check
      const m = partly();
      m.background = cannedMeasures('background', SIZE).background;
      expect(decision(done(m), { p: passport, child: true }).d.canRelease).toBe(false);
    });

    it('passport: a baby with closed eyes stays blocked', () => {
      const r = decision(done(closed()), { p: passport, child: true });
      const e = r.results.find((x) => x.id === 'eyesOpen')!;
      expect(e.outcome).toBe('fail');
      expect(e.detail).toMatch(/not closed/);
      expect(r.d.canRelease).toBe(false);
    });

    it('profiles: visa has no supported child exception, passport limits it to babies', () => {
      expect(visa.exceptions.some((e) => e.check === 'eyesOpen' && e.supported)).toBe(false);
      expect(passport.exceptions.find((e) => e.check === 'eyesOpen' && e.supported)!.when).toBe('infant');
    });
  });

  it('custom files are not blocked by photo guidance', () => {
    const m = done(cannedMeasures('glasses', SIZE));
    const { d, results } = decision(m, { p: custom, declared: none });
    expect(d).toMatchObject({ overall: 'passed', canRelease: true });
    expect(results.every((r) => !r.required)).toBe(true);
    expect(decision({ state: 'pending' }, { p: custom }).d.canRelease).toBe(true);
    expect(decision(m, { p: custom, fileOk: false }).d.canRelease).toBe(false);
  });
});
