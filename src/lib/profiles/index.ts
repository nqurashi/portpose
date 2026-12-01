import usVisa from '@profiles/us-visa.json';
import usPassport from '@profiles/us-passport-2in.json';
import custom from '@profiles/custom.json';
import { profileSchema, type Profile, type ProfileId } from './schema';

/** Parsed at module load: an invalid profile fails the build and the tests. */
export const PROFILES: readonly Profile[] = [usVisa, usPassport, custom].map((p) => profileSchema.parse(p));

export const PROFILE_IDS = PROFILES.map((p) => p.id) as ProfileId[];

export function getProfile(id: ProfileId): Profile {
  const p = PROFILES.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown profile ${id}`);
  return p;
}

export function isProfileId(v: unknown): v is ProfileId {
  return typeof v === 'string' && (PROFILE_IDS as string[]).includes(v);
}

/** Pixel guide bands for a square/rect output, measured from the top edge. */
export function framingGuidesPx(p: Profile, heightPx = p.output.heightPx) {
  if (!p.framing) return null;
  const f = p.framing;
  return {
    headMinPx: Math.round((f.headMinPct / 100) * heightPx),
    headMaxPx: Math.round((f.headMaxPct / 100) * heightPx),
    eyeFromTopMinPx: Math.round(heightPx - (f.eyeFromBottomMaxPct / 100) * heightPx),
    eyeFromTopMaxPx: Math.round(heightPx - (f.eyeFromBottomMinPct / 100) * heightPx),
  };
}

/** Minimum encoded size implied by a max compression ratio (24-bit RGB). */
export function minBytesForRatio(widthPx: number, heightPx: number, maxRatio: number | null): number | null {
  if (maxRatio === null) return null;
  return Math.ceil((widthPx * heightPx * 3) / maxRatio);
}

export type { Profile, ProfileId };
