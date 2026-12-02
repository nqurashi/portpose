import { getProfile } from '@/lib/profiles';
import type { Profile, ProfileId } from '@/lib/profiles/schema';
import { clampTransform, initialTransform, type Size, type Transform } from '@/lib/photo/geometry';

export type Step = 'format' | 'photo' | 'adjust' | 'review';
export const STEPS: { id: Step; label: string }[] = [
  { id: 'format', label: 'Format' },
  { id: 'photo', label: 'Photo' },
  { id: 'adjust', label: 'Adjust' },
  { id: 'review', label: 'Check & download' },
];

export interface ToolState {
  step: Step;
  profileId: ProfileId;
  customSize: Size;
  /** Size of the decoded, upright working photo (pixels live outside React state). */
  photoSize: Size | null;
  /** Incremented every time a new photo is loaded, so derived data can be discarded. */
  photoVersion: number;
  transform: Transform | null;
  /** User changed framing since the photo loaded (used to confirm before discarding). */
  edited: boolean;
  child: boolean;
  /** White background copy active (Custom only). */
  backgroundReplaced: boolean;
}

export type ToolAction =
  | { type: 'selectProfile'; id: ProfileId }
  | { type: 'setCustomSize'; size: Size }
  | { type: 'goto'; step: Step }
  | { type: 'photoLoaded'; size: Size }
  | { type: 'clearPhoto' }
  | { type: 'setTransform'; transform: Transform; byUser?: boolean }
  | { type: 'resetFraming' }
  | { type: 'setChild'; child: boolean }
  | { type: 'setBackgroundReplaced'; on: boolean }
  | { type: 'makeCustomCopy' };

export function outputSize(s: Pick<ToolState, 'profileId' | 'customSize'>): Size {
  const p = getProfile(s.profileId);
  return p.id === 'custom' ? s.customSize : { w: p.output.widthPx, h: p.output.heightPx };
}

export function activeProfile(s: Pick<ToolState, 'profileId'>): Profile {
  return getProfile(s.profileId);
}

export function initialState(profileId: ProfileId | null): ToolState {
  return {
    step: profileId ? 'photo' : 'format',
    profileId: profileId ?? 'us-visa',
    customSize: { w: 600, h: 600 },
    photoSize: null,
    photoVersion: 0,
    transform: null,
    edited: false,
    child: false,
    backgroundReplaced: false,
  };
}

function freshTransform(s: ToolState): Transform | null {
  return s.photoSize ? initialTransform(s.photoSize, outputSize(s)) : null;
}

export function reducer(s: ToolState, a: ToolAction): ToolState {
  switch (a.type) {
    case 'selectProfile': {
      if (a.id === s.profileId) return s;
      // Switching to a U.S. profile always restores the original background and needs a fresh review.
      const next: ToolState = { ...s, profileId: a.id, backgroundReplaced: false, edited: false };
      return { ...next, transform: freshTransform(next), step: s.step === 'review' ? 'adjust' : s.step };
    }
    case 'setCustomSize': {
      const next = { ...s, customSize: a.size };
      return { ...next, transform: freshTransform(next), edited: false };
    }
    case 'makeCustomCopy': {
      // Explicit switch from a U.S. profile to Custom, keeping the pixel size and framing.
      const out = outputSize(s);
      // Keeps the framing the user already has (marked as edited so it is not auto-repositioned).
      const next: ToolState = { ...s, profileId: 'custom', customSize: out, edited: true };
      return {
        ...next,
        transform:
          s.transform && s.photoSize ? clampTransform(s.transform, s.photoSize, out) : freshTransform(next),
      };
    }
    case 'goto':
      if (a.step !== 'format' && a.step !== 'photo' && !s.photoSize) return { ...s, step: 'photo' };
      return { ...s, step: a.step };
    case 'photoLoaded': {
      const next: ToolState = {
        ...s,
        photoSize: a.size,
        photoVersion: s.photoVersion + 1,
        edited: false,
        backgroundReplaced: false,
        step: 'adjust',
      };
      return { ...next, transform: freshTransform(next) };
    }
    case 'clearPhoto':
      return {
        ...s,
        photoSize: null,
        transform: null,
        edited: false,
        backgroundReplaced: false,
        step: 'photo',
      };
    case 'setTransform':
      if (!s.photoSize) return s;
      return {
        ...s,
        transform: clampTransform(a.transform, s.photoSize, outputSize(s)),
        edited: s.edited || !!a.byUser,
      };
    case 'resetFraming':
      return { ...s, transform: freshTransform(s), edited: false };
    case 'setChild':
      return { ...s, child: a.child };
    case 'setBackgroundReplaced':
      if (a.on && !activeProfile(s).background.replacementAllowed) return s;
      return { ...s, backgroundReplaced: a.on };
    default:
      return s;
  }
}
