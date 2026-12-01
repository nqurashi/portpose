import type { Profile } from '@/lib/profiles/schema';
import { minBytesForRatio } from '@/lib/profiles';
import { finalizeJpeg } from './jpeg';
import { searchQuality, type EncodeFn } from './encode';
import { verifyOutput, type ExactCheck, type FileFacts } from './verify';

export interface ExportRequest {
  profile: Profile;
  widthPx: number;
  heightPx: number;
  /** True when the background was replaced (Custom only). */
  backgroundReplaced: boolean;
}

export type ExportResult =
  | {
      ok: true;
      bytes: Uint8Array;
      filename: string;
      quality: number;
      facts: FileFacts;
      checks: ExactCheck[];
    }
  | {
      ok: false;
      reason: 'too-detailed' | 'too-flat' | 'window-missed' | 'verify-failed' | 'policy';
      message: string;
      checks?: ExactCheck[];
    };

export function exportFilename(
  req: Pick<ExportRequest, 'profile' | 'widthPx' | 'heightPx' | 'backgroundReplaced'>,
) {
  const stem = req.backgroundReplaced ? 'portpose-custom-white-background' : req.profile.output.filenameStem;
  return `${stem}-${req.widthPx}x${req.heightPx}.jpg`;
}

export const EXPORT_MESSAGES = {
  'too-detailed':
    'PortPose could not make this photo small enough for its chosen file limit without losing too much detail. Try a photo with a plainer background or less fine texture.',
  'too-flat':
    'PortPose could not reach its chosen minimum file size for this photo, which usually means the source has very little detail. Try a sharper, well-lit original.',
  'window-missed':
    'PortPose could not meet its chosen export settings for this photo. Try another original photo.',
  'verify-failed': 'The final file did not pass its technical checks, so it was not offered for download.',
  policy: 'A replaced background can only be exported as a Custom photo.',
} as const;

/**
 * Encode, finalize (metadata strip + density) and verify. `encodeRaw` encodes the
 * already-rendered pixels at a given quality; `decode` independently decodes the
 * final bytes and returns false on failure.
 */
export async function exportJpeg(
  req: ExportRequest,
  encodeRaw: EncodeFn,
  decode: (bytes: Uint8Array) => Promise<boolean>,
): Promise<ExportResult> {
  const { profile } = req;
  // Release blocker guard: an edited background is never exported under a U.S. profile.
  if (req.backgroundReplaced && !profile.background.replacementAllowed) {
    return { ok: false, reason: 'policy', message: EXPORT_MESSAGES.policy };
  }
  const out = profile.output;
  const encode: EncodeFn = async (q) => finalizeJpeg(await encodeRaw(q), { densityPpi: out.densityPpi });
  const result = await searchQuality(encode, {
    maxBytes: out.maxBytes,
    minBytes: minBytesForRatio(req.widthPx, req.heightPx, out.maxCompressionRatio),
  });
  if (!result.ok) return { ok: false, reason: result.reason, message: EXPORT_MESSAGES[result.reason] };
  const decodedOk = await decode(result.bytes);
  const v = verifyOutput(result.bytes, profile, { widthPx: req.widthPx, heightPx: req.heightPx }, decodedOk);
  if (v.blocked) {
    return {
      ok: false,
      reason: 'verify-failed',
      message: EXPORT_MESSAGES['verify-failed'],
      checks: v.checks,
    };
  }
  return {
    ok: true,
    bytes: result.bytes,
    filename: exportFilename(req),
    quality: result.quality,
    facts: v.facts,
    checks: v.checks,
  };
}

/** Validates Custom dimensions against the profile limits. */
export function validateCustomSize(profile: Profile, w: number, h: number): string | null {
  const lim = profile.customLimits;
  if (!lim) return null;
  if (!Number.isInteger(w) || !Number.isInteger(h)) return 'Use whole pixels for width and height.';
  if (w < lim.minPx || h < lim.minPx) return `Width and height must be at least ${lim.minPx} px.`;
  if (w > lim.maxPx || h > lim.maxPx)
    return `Width and height must be at most ${lim.maxPx.toLocaleString('en-US')} px.`;
  if (w * h > lim.maxPixels)
    return `Width x height must be at most ${(lim.maxPixels / 1e6).toFixed(0)} million pixels.`;
  return null;
}
