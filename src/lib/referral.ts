/**
 * F1VisaExperts referral links. Fixed parameters only: no photo data, face
 * measurements, filenames or user input may ever be added here.
 */
export const REFERRAL_BASE = 'https://f1visaexperts.com/';

export type ReferralPlacement = 'home_hero' | 'photo_result';

export function referralUrl(placement: ReferralPlacement): string {
  const u = new URL(REFERRAL_BASE);
  u.searchParams.set('utm_source', 'portpose');
  u.searchParams.set('utm_medium', 'referral');
  u.searchParams.set('utm_campaign', 'free_photo_tool');
  u.searchParams.set('utm_content', placement);
  return u.toString();
}

/** Attributes for every outbound referral anchor. */
export const REFERRAL_LINK_PROPS = {
  target: '_blank',
  rel: 'noopener sponsored',
} as const;
