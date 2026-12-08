import { z } from 'zod';

// The strict CSP has no 'unsafe-eval'. Without this, Zod probes `Function('')` and the
// browser reports a blocked eval on every page that validates profiles.
z.config({ jitless: true });

export const CHECK_IDS = [
  'decodes',
  'mime',
  'dimensions',
  'maxBytes',
  'compressionRatio',
  'density',
  'opaque',
  'singleFace',
  'headHeight',
  'eyeLine',
  'tilt',
  'pose',
  'eyesOpen',
  'sharpness',
  'exposure',
  'background',
  'eyewear',
  'expression',
  'shadows',
  'recency',
  'noEdits',
  'headwear',
] as const;

export const OPERATIONS = [
  'orient',
  'crop',
  'scale-proportional',
  'rotate-small',
  'encode',
  'background-white',
] as const;

const semver = z.string().regex(/^\d+\.\d+\.\d+$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const pct = z.number().min(0).max(100);

export const profileSchema = z
  .object({
    id: z.enum(['us-visa', 'us-passport-2in', 'custom']),
    version: semver,
    status: z.enum(['supported', 'preview', 'unverified']),
    issuingAuthority: z.string().nullable(),
    document: z.string().nullable(),
    photoFormat: z.enum(['digital', 'print-file', 'custom']),
    publicLabel: z.string().min(1),
    shortLabel: z.string().min(1),
    summary: z.string().min(1),
    scopeNotice: z.string().min(1),
    output: z.object({
      widthPx: z.number().int().min(100).max(4096),
      heightPx: z.number().int().min(100).max(4096),
      mime: z.literal('image/jpeg'),
      colorSpace: z.literal('srgb'),
      maxBytes: z.number().int().positive().nullable(),
      maxCompressionRatio: z.number().positive().nullable(),
      densityPpi: z.number().int().positive().nullable(),
      filenameStem: z.string().regex(/^[a-z0-9-]+$/),
    }),
    customLimits: z
      .object({
        minPx: z.number().int().positive(),
        maxPx: z.number().int().positive(),
        maxPixels: z.number().int().positive(),
      })
      .optional(),
    framing: z
      .object({
        measuredFrom: z.literal('chin-to-crown-incl-hair'),
        headMinPct: pct,
        headMaxPct: pct,
        eyeFromBottomMinPct: pct,
        eyeFromBottomMaxPct: pct,
      })
      .nullable(),
    background: z.object({
      policy: z.enum(['keep-original', 'replacement-optional']),
      replacementAllowed: z.boolean(),
      note: z.string().min(1),
    }),
    permittedOperations: z.array(z.enum(OPERATIONS)).min(1),
    checks: z
      .array(
        z.object({
          id: z.enum(CHECK_IDS),
          class: z.enum(['exact', 'estimate', 'confirm']),
          severity: z.enum(['block', 'advise']),
        }),
      )
      .min(1),
    /**
     * Official exceptions. A supported exception resolves only its own check; an unsupported one
     * is explained and the check stays blocking.
     */
    exceptions: z
      .array(
        z.object({
          check: z.enum(CHECK_IDS),
          when: z.enum(['child', 'infant', 'medical']),
          supported: z.boolean(),
          text: z.string().min(1),
        }),
      )
      .default([]),
    audienceNotes: z.array(
      z.object({
        audience: z.enum(['child', 'accommodation']),
        text: z.string().min(1),
        /** Label of the review-step toggle for this audience (child only). */
        label: z.string().min(1).optional(),
      }),
    ),
    sources: z.array(
      z.object({
        ref: z.string().regex(/^S\d+$/),
        title: z.string().min(1),
        url: z.string().url().startsWith('https://'),
        checkedOn: isoDate,
      }),
    ),
    verifiedOn: isoDate,
  })
  .superRefine((p, ctx) => {
    if (p.framing && p.framing.headMinPct > p.framing.headMaxPct) {
      ctx.addIssue({ code: 'custom', message: 'headMinPct > headMaxPct' });
    }
    if (p.framing && p.framing.eyeFromBottomMinPct > p.framing.eyeFromBottomMaxPct) {
      ctx.addIssue({ code: 'custom', message: 'eye range inverted' });
    }
    const bgOp = p.permittedOperations.includes('background-white');
    if (bgOp !== p.background.replacementAllowed) {
      ctx.addIssue({ code: 'custom', message: 'background-white operation must match replacementAllowed' });
    }
    if (p.id !== 'custom' && p.background.replacementAllowed) {
      ctx.addIssue({ code: 'custom', message: 'U.S. profiles must keep the original background' });
    }
    if (p.id === 'custom' && !p.customLimits) {
      ctx.addIssue({ code: 'custom', message: 'custom profile requires customLimits' });
    }
    if (p.status === 'supported' && p.id !== 'custom' && p.sources.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'supported government profile needs sources' });
    }
    if (p.output.maxCompressionRatio !== null && !p.checks.some((c) => c.id === 'compressionRatio')) {
      ctx.addIssue({ code: 'custom', message: 'compression ratio limit requires compressionRatio check' });
    }
    if (p.id !== 'custom' && p.status === 'supported' && p.checks.some((c) => c.severity !== 'block')) {
      ctx.addIssue({ code: 'custom', message: 'every check of a supported U.S. profile must block export' });
    }
    for (const e of p.exceptions) {
      if (!p.checks.some((c) => c.id === e.check)) {
        ctx.addIssue({ code: 'custom', message: `exception for missing check ${e.check}` });
      }
    }
    if (p.output.densityPpi !== null && !p.checks.some((c) => c.id === 'density')) {
      ctx.addIssue({ code: 'custom', message: 'density requires density check' });
    }
  });

export type Profile = z.infer<typeof profileSchema>;
export type ProfileId = Profile['id'];
export type CheckId = (typeof CHECK_IDS)[number];
