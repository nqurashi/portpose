/**
 * Deterministic candidate measurements for end-to-end tests. Only used when a Playwright init
 * script sets `__PORTPOSE_E2E_VISION__`; the app never sets it, so real photos always go
 * through the models. Committed fixtures are synthetic (no real people), so the models would
 * correctly find no face in them.
 */
import { ANALYSIS_VERSION } from './measure';
import type { CandidateMeasures, FaceMeasures } from './candidate';

export type CannedKind =
  | 'compliant'
  | 'glasses'
  | 'possible-glasses'
  | 'background'
  | 'no-face'
  | 'eyes-closed'
  | 'eyes-partly'
  | 'error';

export function cannedMeasures(kind: Exclude<CannedKind, 'error'>, size: { w: number; h: number }): CandidateMeasures {
  const face: FaceMeasures = {
    headPct: 60,
    eyeFromBottomPct: 62,
    rollDeg: 0,
    centerOffsetPct: 0,
    crownCut: false,
    chinCut: false,
    crownFrom: 'mask',
    pose: { pitchDeg: 2, yawDeg: 1, rollDeg: 0 },
    eyes: { blink: 0.1, gaze: 0.1 },
    mouth: { jawOpen: 0.02, verdict: 'pass' },
    glasses: { bridge: 10, texture: 10, level: 'none' },
    lighting: { sideRatio: 0.95, verdict: 'pass' },
    stats: { meanLuma: 140, clippedHigh: 0, clippedLow: 0, sharpness: 200 },
  };
  if (kind === 'glasses') face.glasses = { bridge: 80, texture: 30, level: 'detected' };
  if (kind === 'possible-glasses') face.glasses = { bridge: 33, texture: 40, level: 'possible' };
  if (kind === 'eyes-closed') face.eyes = { blink: 0.95, gaze: 0.1 };
  if (kind === 'eyes-partly') face.eyes = { blink: 0.7, gaze: 0.1 };
  const clean = kind !== 'background';
  return {
    version: ANALYSIS_VERSION,
    width: size.w,
    height: size.h,
    faceCount: kind === 'no-face' ? 0 : 1,
    face: kind === 'no-face' ? null : face,
    background: {
      fraction: 0.35,
      meanLuma: clean ? 238 : 92,
      whiteShare: clean ? 0.99 : 0.05,
      edgeShare: clean ? 0.002 : 0.2,
      worstCell: clean ? 0.97 : 0.01,
      verdict: clean ? 'pass' : 'fail',
      reason: clean ? 'none' : 'not-white',
    },
  };
}
