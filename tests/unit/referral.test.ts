import { describe, expect, it } from 'vitest';
import { referralUrl, REFERRAL_LINK_PROPS } from '@/lib/referral';

describe('referral links', () => {
  it('uses fixed UTM values only', () => {
    const u = new URL(referralUrl('home_hero'));
    expect(u.origin).toBe('https://f1visaexperts.com');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      utm_source: 'portpose',
      utm_medium: 'referral',
      utm_campaign: 'free_photo_tool',
      utm_content: 'home_hero',
    });
    expect(new URL(referralUrl('photo_result')).searchParams.get('utm_content')).toBe('photo_result');
  });

  it('opens in a new tab with opener protection', () => {
    expect(REFERRAL_LINK_PROPS.target).toBe('_blank');
    expect(REFERRAL_LINK_PROPS.rel).toContain('noopener');
  });
});
