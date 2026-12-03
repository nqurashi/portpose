import type { Profile, CheckId } from '@/lib/profiles/schema';
import type { FaceGeometry } from '@/lib/vision/face';
import { sourceToOutput, type Size, type Transform } from '@/lib/photo/geometry';
import { STAT_THRESHOLDS, type ImageStats } from '@/lib/photo/analysis';
import type { CheckStatus } from '@/components/ui/Status';

export interface Finding {
  id: CheckId;
  status: CheckStatus;
  title: string;
  detail: string;
}

export const ESTIMATE_TITLES: Partial<Record<CheckId, string>> = {
  singleFace: 'One person',
  headHeight: 'Head size',
  eyeLine: 'Eye position',
  tilt: 'Head straight',
  sharpness: 'Sharpness',
  exposure: 'Lighting',
};

export interface EstimateInput {
  profile: Profile;
  out: Size;
  src: Size;
  transform: Transform;
  /** null = face guidance unavailable (model failed or not loaded) */
  faces: FaceGeometry[] | null;
  stats: ImageStats | null;
  child: boolean;
}

const f1 = (n: number) => n.toFixed(0);

/** The face whose eye centre is inside the output, nearest the centre. */
export function facesInFrame(faces: FaceGeometry[], t: Transform, src: Size, out: Size) {
  return faces
    .map((f) => ({ f, c: sourceToOutput({ x: f.centerX, y: f.eyeY }, t, src, out) }))
    .filter(({ c }) => c.x >= 0 && c.x <= out.w && c.y >= 0 && c.y <= out.h)
    .sort(
      (a, b) =>
        Math.hypot(a.c.x - out.w / 2, a.c.y - out.h / 2) - Math.hypot(b.c.x - out.w / 2, b.c.y - out.h / 2),
    )
    .map(({ f }) => f);
}

export interface FaceMeasure {
  headPct: number;
  eyeFromBottomPct: number;
  tiltDeg: number;
  crownCut: boolean;
  chinCut: boolean;
  centerOffsetPct: number;
}

export function measureFace(f: FaceGeometry, t: Transform, src: Size, out: Size): FaceMeasure {
  const map = (x: number, y: number) => sourceToOutput({ x, y }, t, src, out);
  const crown = map(f.centerX, f.crownY);
  const chin = map(f.centerX, f.chinY);
  const el = map(f.eyeLeft.x, f.eyeLeft.y);
  const er = map(f.eyeRight.x, f.eyeRight.y);
  const eyeY = (el.y + er.y) / 2;
  return {
    headPct: (Math.hypot(chin.x - crown.x, chin.y - crown.y) / out.h) * 100,
    eyeFromBottomPct: ((out.h - eyeY) / out.h) * 100,
    tiltDeg: (Math.atan2(er.y - el.y, er.x - el.x) * 180) / Math.PI,
    crownCut: crown.y < 0,
    chinCut: chin.y > out.h,
    centerOffsetPct: (((el.x + er.x) / 2 - out.w / 2) / out.w) * 100,
  };
}

export function estimateFindings(i: EstimateInput): Finding[] {
  const ids = i.profile.checks.filter((c) => c.class === 'estimate').map((c) => c.id);
  const out: Finding[] = [];
  const inFrame = i.faces ? facesInFrame(i.faces, i.transform, i.src, i.out) : null;
  const face = inFrame?.[0] ?? null;
  const m = face ? measureFace(face, i.transform, i.src, i.out) : null;
  const fr = i.profile.framing;
  const noFace = (id: CheckId): Finding => ({
    id,
    status: 'unable',
    title: ESTIMATE_TITLES[id] ?? id,
    detail:
      i.faces === null
        ? 'Face guidance is unavailable. Check this yourself against the guides.'
        : 'No face was found. Check this yourself against the guides.',
  });

  for (const id of ids) {
    const title = ESTIMATE_TITLES[id] ?? id;
    switch (id) {
      case 'singleFace': {
        if (!inFrame) out.push(noFace(id));
        else if (inFrame.length === 0)
          out.push({
            id,
            status: 'unable',
            title,
            detail: 'No face was found in the frame. Make sure your face is visible and well lit.',
          });
        else if (inFrame.length > 1)
          out.push({
            id,
            status: 'attention',
            title,
            detail:
              'More than one face may be in the frame. Use a photo of one person, or crop so only you are visible.',
          });
        else out.push({ id, status: 'meets', title, detail: 'One face found in the frame (estimate).' });
        break;
      }
      case 'headHeight': {
        if (!fr) break;
        if (!m) {
          out.push(noFace(id));
          break;
        }
        if (m.crownCut || m.chinCut) {
          out.push({
            id,
            status: 'attention',
            title,
            detail: `Part of your ${m.crownCut ? 'head' : 'chin'} is outside the photo. Zoom out or move the photo. If it cannot fit, retake with more space around you.`,
          });
          break;
        }
        const ok = m.headPct >= fr.headMinPct && m.headPct <= fr.headMaxPct;
        out.push({
          id,
          status: ok ? 'meets' : 'attention',
          title,
          detail: `About ${f1(m.headPct)}% of the photo height; aim for ${fr.headMinPct} to ${fr.headMaxPct}%. The top of hair is estimated, so check it against the ovals.${ok ? '' : m.headPct < fr.headMinPct ? ' Zoom in.' : ' Zoom out.'}`,
        });
        break;
      }
      case 'eyeLine': {
        if (!fr) break;
        if (!m) {
          out.push(noFace(id));
          break;
        }
        const ok =
          m.eyeFromBottomPct >= fr.eyeFromBottomMinPct && m.eyeFromBottomPct <= fr.eyeFromBottomMaxPct;
        const centred = Math.abs(m.centerOffsetPct) <= 5;
        out.push({
          id,
          status: ok && centred ? 'meets' : 'attention',
          title,
          detail: ok
            ? centred
              ? 'Eyes are inside the guide band (estimate).'
              : 'Eyes are in the band, but your face is off centre. Move the photo sideways.'
            : `Eyes are about ${f1(m.eyeFromBottomPct)}% from the bottom; aim for ${fr.eyeFromBottomMinPct} to ${fr.eyeFromBottomMaxPct}%. Move the photo ${m.eyeFromBottomPct < fr.eyeFromBottomMinPct ? 'up' : 'down'}.`,
        });
        break;
      }
      case 'tilt': {
        if (!m) {
          out.push(noFace(id));
          break;
        }
        const ok = Math.abs(m.tiltDeg) <= 3;
        out.push({
          id,
          status: ok ? 'meets' : 'attention',
          title,
          detail: ok
            ? 'Your head looks level (estimate).'
            : `Your head looks tilted about ${Math.abs(m.tiltDeg).toFixed(1)}°. Use Straighten, or retake facing the camera.`,
        });
        break;
      }
      case 'sharpness': {
        if (!i.stats) {
          out.push({
            id,
            status: 'unable',
            title,
            detail: 'Could not measure sharpness. Check that the photo is in focus.',
          });
          break;
        }
        const ok = i.stats.sharpness >= STAT_THRESHOLDS.sharpnessLow;
        out.push({
          id,
          status: ok ? 'meets' : 'attention',
          title,
          detail: ok
            ? 'Fine detail looks sufficient (estimate).'
            : 'The photo may be blurry or low in detail. Retake in good light with the camera held steady.',
        });
        break;
      }
      case 'exposure': {
        if (!i.stats) {
          out.push({ id, status: 'unable', title, detail: 'Could not measure lighting.' });
          break;
        }
        const s = i.stats;
        const issue =
          s.meanLuma < STAT_THRESHOLDS.darkMean || s.clippedLow > STAT_THRESHOLDS.clippedLow
            ? 'The face looks dark. Face a window or soft light and retake.'
            : s.meanLuma > STAT_THRESHOLDS.brightMean || s.clippedHigh > STAT_THRESHOLDS.clippedHigh
              ? 'Parts of the face look overexposed. Avoid direct flash or strong light.'
              : null;
        out.push({
          id,
          status: issue ? 'attention' : 'meets',
          title,
          detail: issue ?? 'Face brightness looks even (estimate).',
        });
        break;
      }
      default:
        break;
    }
  }
  return out;
}

export const CONFIRM_ITEMS: Partial<Record<CheckId, { label: string; childNote?: string }>> = {
  background: { label: 'Plain white or off-white background with no pattern, objects or shadows' },
  eyewear: { label: 'No glasses, unless you have a medical statement' },
  expression: {
    label: 'Facing the camera, neutral expression or natural smile, both eyes open',
    childNote:
      'For babies, guidance on open eyes differs between visa and passport photos. Check the official source.',
  },
  shadows: { label: 'No shadows on the face, no glare or red eyes' },
  recency: { label: 'Taken in the last 6 months and looks like you today' },
  noEdits: { label: 'Not changed with filters, beauty modes or background edits' },
};

export function confirmIds(profile: Profile): CheckId[] {
  return profile.checks.filter((c) => c.class === 'confirm').map((c) => c.id);
}
