import { describe, expect, it } from 'vitest';
import { PROFILES, framingGuidesPx, getProfile, minBytesForRatio } from '@/lib/profiles';
import { profileSchema } from '@/lib/profiles/schema';

describe('profiles', () => {
  it('loads the three launch profiles', () => {
    expect(PROFILES.map((p) => p.id)).toEqual(['us-visa', 'us-passport-2in', 'custom']);
  });

  it('us-visa matches the owner spec', () => {
    const p = getProfile('us-visa');
    expect(p.output).toMatchObject({
      widthPx: 600,
      heightPx: 600,
      maxBytes: 240000,
      maxCompressionRatio: 20,
      densityPpi: null,
    });
    expect(minBytesForRatio(600, 600, 20)).toBe(54000);
    expect(framingGuidesPx(p)).toEqual({
      headMinPx: 300,
      headMaxPx: 414,
      eyeFromTopMinPx: 186,
      eyeFromTopMaxPx: 264,
    });
    expect(p.background.replacementAllowed).toBe(false);
  });

  it('us-passport-2in is 600x600 at 300 ppi with no byte limit', () => {
    const p = getProfile('us-passport-2in');
    expect(p.output).toMatchObject({ widthPx: 600, heightPx: 600, densityPpi: 300, maxBytes: null });
    expect(framingGuidesPx(p)?.headMinPx).toBe(300);
    expect(framingGuidesPx(p)?.headMaxPx).toBe(413);
    expect(p.scopeNotice).toContain(
      'PortPose supplies an image file only; printing and application services are not provided.',
    );
  });

  it('custom allows background replacement and has limits', () => {
    const p = getProfile('custom');
    expect(p.background.replacementAllowed).toBe(true);
    expect(p.customLimits).toEqual({ minPx: 100, maxPx: 4096, maxPixels: 16000000 });
    expect(p.scopeNotice).toBe('No government requirements applied.');
  });

  it('rejects a U.S. profile that allows background replacement', () => {
    const bad = structuredClone(getProfile('us-visa')) as Record<string, unknown>;
    (bad.background as Record<string, unknown>).replacementAllowed = true;
    (bad.permittedOperations as string[]).push('background-white');
    expect(profileSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects non-https or placeholder sources', () => {
    const bad = structuredClone(getProfile('us-visa'));
    bad.sources[0]!.url = 'TO_VERIFY';
    expect(profileSchema.safeParse(bad).success).toBe(false);
  });
});
