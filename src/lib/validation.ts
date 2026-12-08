/**
 * Photo validation policy (owner document "PortPose Photo Validation Policy", Dec 3 2026).
 *
 * One pure decision for every export path: the final file is released only when the file
 * checks pass, every required photo check on that exact file passed (or a supported exception
 * resolved it, or an uncertain estimate was reviewed by the user), and every required
 * declaration was given. Failed, pending, unavailable and uncertain results never count as a pass.
 */
import type { CheckId, Profile } from '@/lib/profiles/schema';
import type { CheckStatus } from '@/components/ui/Status';
import { STAT_THRESHOLDS } from '@/lib/photo/analysis';
import type { CandidateMeasures, FaceMeasures } from '@/lib/vision/candidate';
import { THRESHOLDS, eyesVerdict, poseDeviation, poseVerdict } from '@/lib/vision/measure';

export type Analysis =
  | { state: 'pending' }
  | { state: 'failed'; message: string }
  | { state: 'done'; measures: CandidateMeasures };

export type Outcome = 'pass' | 'fail' | 'uncertain' | 'unavailable' | 'exception';
export type Fix = 'adjust' | 'retake' | 'retry';

export interface CheckResult {
  id: CheckId;
  title: string;
  outcome: Outcome;
  /** What resolves a failure: change the framing, take a new photo, or run the check again. */
  fix: Fix | null;
  detail: string;
  /** Uncertain estimate the user may resolve by checking the photo themselves. */
  reviewable: boolean;
  /** Blocks export until resolved (profile severity "block"). */
  required: boolean;
}

export const CHECK_TITLES: Partial<Record<CheckId, string>> = {
  singleFace: 'One person, face visible',
  headHeight: 'Head size',
  eyeLine: 'Eye position and centring',
  tilt: 'Head level',
  pose: 'Facing the camera',
  eyesOpen: 'Eyes open and visible',
  expression: 'Neutral expression, mouth closed',
  eyewear: 'No glasses',
  background: 'Plain white or off-white background',
  shadows: 'Even lighting on the face',
  sharpness: 'Sharp, in focus',
  exposure: 'Exposure',
};

/** Wording for the user's own review of an uncertain estimate. */
export const REVIEW_LABELS: Partial<Record<CheckId, string>> = {
  pose: 'I checked: I am facing the camera directly, head not turned or tilted.',
  eyesOpen: 'I checked: both eyes are fully open and looking at the camera.',
  expression: 'I checked: my mouth is closed and my expression is neutral or a natural smile.',
  eyewear: 'I checked: I am not wearing glasses in this photo.',
  background: 'I checked: the background is plain white or off-white, with no objects, patterns or shadows.',
  shadows: 'I checked: there are no shadows on my face.',
};

/** Facts pixels cannot establish. Always shown as provided by the user. */
export const DECLARATIONS: Partial<Record<CheckId, string>> = {
  recency: 'This photo was taken in the last 6 months and shows how I look today.',
  noEdits: 'The photo has not been changed with filters, beauty modes, retouching or background edits.',
  headwear:
    'I am not wearing a hat or head covering, or I wear it daily for religious or medical reasons, it hides no part of my face, and I will include any statement the official guidance asks for.',
};

export const RETRY_MESSAGE = 'The photo check could not finish. Please retry.';

const pct = (n: number) => n.toFixed(0);

function result(
  profile: Profile,
  id: CheckId,
  outcome: Outcome,
  detail: string,
  fix: Fix | null = null,
  reviewable = false,
): CheckResult {
  const c = profile.checks.find((x) => x.id === id);
  return {
    id,
    title: CHECK_TITLES[id] ?? id,
    outcome,
    fix: outcome === 'pass' || outcome === 'exception' ? null : fix,
    detail,
    reviewable: outcome === 'uncertain' && reviewable,
    required: c?.severity === 'block',
  };
}

function faceCheck(profile: Profile, id: CheckId, f: FaceMeasures, child: boolean): CheckResult | null {
  const fr = profile.framing;
  const r = (o: Outcome, d: string, fix: Fix | null = null, rev = false) => result(profile, id, o, d, fix, rev);
  switch (id) {
    case 'headHeight': {
      if (!fr) return null;
      if (f.crownCut || f.chinCut)
        return r(
          'fail',
          `Part of your ${f.crownCut ? 'head' : 'chin'} is outside the photo. Zoom out in Adjust. If it still does not fit, retake with more space around your head.`,
          'adjust',
        );
      const ok = f.headPct >= fr.headMinPct && f.headPct <= fr.headMaxPct;
      const range = `required ${fr.headMinPct} to ${fr.headMaxPct}%`;
      return ok
        ? r('pass', `Chin to top of hair is about ${pct(f.headPct)}% of the photo height (${range}).`)
        : r(
            'fail',
            `Chin to top of hair is about ${pct(f.headPct)}% of the photo height (${range}). ${f.headPct < fr.headMinPct ? 'Zoom in' : 'Zoom out'} in Adjust.`,
            'adjust',
          );
    }
    case 'eyeLine': {
      if (!fr) return null;
      const inBand =
        f.eyeFromBottomPct >= fr.eyeFromBottomMinPct && f.eyeFromBottomPct <= fr.eyeFromBottomMaxPct;
      if (!inBand)
        return r(
          'fail',
          `Your eyes are about ${pct(f.eyeFromBottomPct)}% up from the bottom (required ${fr.eyeFromBottomMinPct} to ${fr.eyeFromBottomMaxPct}%). Move the photo ${f.eyeFromBottomPct < fr.eyeFromBottomMinPct ? 'up' : 'down'} in Adjust. If it cannot move far enough, retake with more space ${f.eyeFromBottomPct < fr.eyeFromBottomMinPct ? 'below your chin' : 'above your head'}.`,
          'adjust',
        );
      if (Math.abs(f.centerOffsetPct) > 5)
        return r('fail', 'Your face is off centre. Move the photo sideways in Adjust.', 'adjust');
      return r('pass', 'Eyes are inside the required band and your face is centred.');
    }
    case 'tilt':
      return Math.abs(f.rollDeg) > THRESHOLDS.roll.passDeg
        ? r(
            'fail',
            `Your head is tilted about ${Math.abs(f.rollDeg).toFixed(0)}°. Use Straighten in Adjust, or retake with your head level.`,
            'adjust',
          )
        : r('pass', 'Your eyes are level.');
    case 'pose': {
      if (!f.pose) return r('unavailable', RETRY_MESSAGE, 'retry');
      const v = poseVerdict(f.pose);
      const dev = poseDeviation(f.pose);
      const deg = Math.max(dev.yaw, dev.pitch).toFixed(0);
      if (v === 'fail')
        return r(
          'fail',
          `Your head is turned or tilted up or down (about ${deg}°). Retake looking straight at the camera, with the camera at eye level.`,
          'retake',
        );
      if (v === 'uncertain')
        return r(
          'uncertain',
          'Your head may not face the camera directly. Hold the camera at eye level and look straight at it, or check and confirm below.',
          'retake',
          true,
        );
      return r('pass', 'You are facing the camera.');
    }
    case 'eyesOpen': {
      if (!f.eyes) return r('unavailable', RETRY_MESSAGE, 'retry');
      const v = eyesVerdict(f.eyes);
      // Child rules come from the profile: passport allows a baby's eyes to be partly open (not
      // closed); visa requires open eyes for babies and toddlers, so the toggle unlocks nothing there.
      const partly = f.eyes.blink > THRESHOLDS.eyes.openBelow;
      const infant = profile.exceptions.find((e) => e.check === 'eyesOpen' && e.when === 'infant' && e.supported);
      if (child && infant && partly) {
        if (f.eyes.blink <= THRESHOLDS.eyes.infantClosedAbove && f.eyes.gaze <= THRESHOLDS.eyes.gazeAbove)
          return r('exception', `Baby exception: ${infant.text}`);
        if (f.eyes.blink > THRESHOLDS.eyes.infantClosedAbove)
          return r(
            'fail',
            "Your baby's eyes look closed. A baby's eyes may be partly open, but not closed. Retake when the eyes are open.",
            'retake',
          );
      }
      const childRule = child
        ? profile.exceptions.find((e) => e.check === 'eyesOpen' && e.when === 'child' && !e.supported)
        : undefined;
      // Frames and lens reflections make the eye measurement unreliable: say so, never "closed".
      if (f.glasses?.level === 'detected')
        return r(
          'uncertain',
          'Glasses or reflections prevent us from checking both eyes. Remove your glasses and retake.',
          'retake',
        );
      if (v === 'fail')
        return r(
          'fail',
          `Your eyes look closed or partly closed. Retake with both eyes open, looking at the camera.${childRule ? ` ${childRule.text}` : ''}`,
          'retake',
        );
      if (v === 'uncertain')
        return r(
          'uncertain',
          'Your eyes may be partly closed or looking away from the camera. Retake, or check and confirm below.',
          'retake',
          true,
        );
      return r('pass', 'Both eyes look open.');
    }
    case 'expression': {
      if (!f.mouth) return r('unavailable', RETRY_MESSAGE, 'retry');
      if (f.mouth.verdict === 'fail')
        return r(
          'fail',
          'Your mouth looks open. Retake with a neutral expression or a natural smile, mouth closed.',
          'retake',
        );
      if (f.mouth.verdict === 'uncertain')
        return r('uncertain', 'Your mouth may be open. Retake, or check and confirm below.', 'retake', true);
      return r('pass', 'Mouth closed.');
    }
    case 'eyewear': {
      if (!f.glasses) return r('unavailable', RETRY_MESSAGE, 'retry');
      const medical = profile.exceptions.find((e) => e.check === 'eyewear' && e.when === 'medical');
      if (f.glasses.level === 'detected')
        return r(
          'fail',
          `Glasses appear to be visible. Remove your glasses and retake the photo.${medical && !medical.supported ? ` ${medical.text}` : ''}`,
          'retake',
        );
      if (f.glasses.level === 'possible')
        return r(
          'uncertain',
          'A line like a glasses frame may be visible across your nose. If you are wearing glasses, remove them and retake.',
          'retake',
          true,
        );
      return r('pass', 'No glasses detected.');
    }
    case 'shadows': {
      if (!f.lighting) return r('unavailable', RETRY_MESSAGE, 'retry');
      if (f.lighting.verdict === 'fail')
        return r(
          'fail',
          'One side of your face is much darker than the other. Retake facing a window or soft, even light.',
          'retake',
        );
      if (f.lighting.verdict === 'uncertain')
        return r(
          'uncertain',
          'There may be a shadow on one side of your face. Retake in even light, or check and confirm below.',
          'retake',
          true,
        );
      return r('pass', 'Lighting on your face looks even.');
    }
    case 'sharpness':
      return f.stats.sharpness >= STAT_THRESHOLDS.sharpnessLow
        ? r('pass', 'Fine detail looks sharp.')
        : r(
            'fail',
            'The photo looks blurry or low in detail. Retake in good light with the camera held steady. Enlarging a small photo does not add detail.',
            'retake',
          );
    case 'exposure': {
      const s = f.stats;
      if (s.meanLuma < STAT_THRESHOLDS.darkMean || s.clippedLow > STAT_THRESHOLDS.clippedLow)
        return r('fail', 'Your face looks too dark. Face a window or soft light and retake.', 'retake');
      if (s.meanLuma > STAT_THRESHOLDS.brightMean || s.clippedHigh > STAT_THRESHOLDS.clippedHigh)
        return r(
          'fail',
          'Parts of your face look overexposed. Avoid flash and strong direct light, then retake.',
          'retake',
        );
      return r('pass', 'Face brightness looks right.');
    }
    default:
      return null;
  }
}

/** Results for the profile's automatic photo checks, in profile order. */
export function evaluatePhoto(profile: Profile, analysis: Analysis, opts: { child: boolean }): CheckResult[] {
  const ids = profile.checks.filter((c) => c.class === 'estimate').map((c) => c.id);
  if (analysis.state === 'pending') return [];
  if (analysis.state === 'failed')
    return ids.map((id) => result(profile, id, 'unavailable', analysis.message || RETRY_MESSAGE, 'retry'));
  const m = analysis.measures;
  const out: CheckResult[] = [];
  for (const id of ids) {
    if (id === 'singleFace') {
      out.push(
        m.faceCount === 0
          ? result(
              profile,
              id,
              'fail',
              'No face was found. Retake facing the camera in good light, with your whole face visible.',
              'retake',
            )
          : m.faceCount > 1
            ? result(profile, id, 'fail', 'More than one face is visible. Retake so only you are in the photo.', 'retake')
            : result(profile, id, 'pass', 'One face found.'),
      );
      continue;
    }
    if (id === 'background') {
      const b = m.background;
      if (!b) out.push(result(profile, id, 'unavailable', 'The background check could not run. Please retry.', 'retry'));
      else if (b.verdict === 'pass') out.push(result(profile, id, 'pass', 'Plain, light background.'));
      else if (b.verdict === 'fail') {
        const passport = profile.id === 'us-passport-2in' ? ' Passport rules ask for a new photo, not an edited background.' : '';
        out.push(
          result(
            profile,
            id,
            'fail',
            b.reason === 'objects'
              ? `Objects, patterns or shadows are visible behind you. Retake against a plain white or off-white wall with nothing behind you.${passport}`
              : `The background is not plain white or off-white. Retake against a plain white or off-white wall.${passport}`,
            'retake',
          ),
        );
      } else
        out.push(
          result(
            profile,
            id,
            'uncertain',
            b.reason === 'too-little'
              ? 'Too little background is visible to check it. Zoom out in Adjust, or retake with more space around you.'
              : 'The background may not be plain white or off-white, or may have shadows. Retake against a plain white wall, or check and confirm below.',
            b.reason === 'too-little' ? 'adjust' : 'retake',
            b.reason !== 'too-little',
          ),
        );
      continue;
    }
    if (!m.face) {
      if (profile.framing || !['headHeight', 'eyeLine'].includes(id))
        out.push(result(profile, id, 'uncertain', 'Cannot be checked until one face is found.', 'retake'));
      continue;
    }
    const r = faceCheck(profile, id, m.face, opts.child);
    if (r) out.push(r);
  }
  return out;
}

export type Overall = 'checking' | 'file' | 'retake' | 'unverified' | 'adjust' | 'confirm' | 'passed';

export interface Decision {
  overall: Overall;
  /** The only gate for every export path (download, share). */
  canRelease: boolean;
  /** Required checks still blocking, after reviews and exceptions. */
  blocking: CheckResult[];
  pendingReviews: CheckId[];
  pendingDeclarations: CheckId[];
}

export interface DecisionInput {
  profile: Profile;
  /** null while the file is being built, then whether every file check passed. */
  fileOk: boolean | null;
  analysis: Analysis;
  results: CheckResult[];
  reviewed: ReadonlySet<CheckId>;
  declared: ReadonlySet<CheckId>;
}

export function declarationIds(profile: Profile): CheckId[] {
  return profile.checks.filter((c) => c.class === 'confirm' && c.severity === 'block').map((c) => c.id);
}

export function requiresPhotoChecks(profile: Profile): boolean {
  return profile.checks.some((c) => c.class !== 'exact' && c.severity === 'block');
}

export function decide(i: DecisionInput): Decision {
  const none: Decision = { overall: 'checking', canRelease: false, blocking: [], pendingReviews: [], pendingDeclarations: [] };
  if (i.fileOk === null) return none;
  if (!i.fileOk) return { ...none, overall: 'file' };
  // Custom files follow no government rules: photo checks are guidance only.
  if (!requiresPhotoChecks(i.profile)) return { ...none, overall: 'passed', canRelease: true };
  if (i.analysis.state === 'pending') return none;

  const blocking = i.results.filter(
    (r) =>
      r.required &&
      r.outcome !== 'pass' &&
      r.outcome !== 'exception' &&
      !(r.reviewable && i.reviewed.has(r.id)),
  );
  // Every required automatic check must have produced a result for this file.
  const expected = i.profile.checks.filter((c) => c.class === 'estimate' && c.severity === 'block').map((c) => c.id);
  const missing = expected.filter((id) => !i.results.some((r) => r.id === id));
  const pendingReviews = blocking.filter((r) => r.reviewable).map((r) => r.id);
  const pendingDeclarations = declarationIds(i.profile).filter((id) => !i.declared.has(id));
  const base = { canRelease: false, blocking, pendingReviews, pendingDeclarations };

  if (blocking.some((r) => !r.reviewable && r.fix === 'retake')) return { ...base, overall: 'retake' };
  if (i.analysis.state === 'failed' || missing.length || blocking.some((r) => r.outcome === 'unavailable'))
    return { ...base, overall: 'unverified' };
  if (blocking.some((r) => !r.reviewable)) return { ...base, overall: 'adjust' };
  if (pendingReviews.length || pendingDeclarations.length) return { ...base, overall: 'confirm' };
  return { ...base, overall: 'passed', canRelease: true };
}

export const OVERALL_TEXT: Record<Overall, { title: string; action: string }> = {
  checking: { title: 'Checking photo', action: 'Please wait while PortPose checks this exact file on your device.' },
  file: { title: 'File problem', action: 'The final file did not pass its file checks. See the file checks below.' },
  retake: { title: 'Retake required', action: 'Follow the instructions below, take a new photo, then load it here.' },
  unverified: { title: 'Could not verify', action: 'Some checks could not finish. Retry, or use another photo or browser.' },
  adjust: { title: 'Adjustment required', action: 'Change the framing in Adjust; the photo is checked again automatically.' },
  confirm: { title: 'Your confirmation needed', action: 'Review the items marked below. Download unlocks when every item is complete.' },
  passed: { title: 'Required PortPose checks passed. Ready to download.', action: '' },
};

/** Label shown for a result, after the user's review or an exception. */
export function statusFor(r: CheckResult): CheckStatus {
  switch (r.outcome) {
    case 'pass':
    case 'exception':
      return 'meets';
    case 'unavailable':
    case 'uncertain':
      return 'unable';
    case 'fail':
      return r.fix === 'adjust' ? 'attention' : 'blocked';
  }
}
