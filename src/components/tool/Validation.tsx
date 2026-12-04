'use client';

import { useId } from 'react';
import { ArrowLeft, CheckCircle2, ImagePlus, Loader2, RefreshCw, XOctagon } from 'lucide-react';
import type { CheckId, Profile } from '@/lib/profiles/schema';
import {
  DECLARATIONS,
  OVERALL_TEXT,
  REVIEW_LABELS,
  declarationIds,
  requiresPhotoChecks,
  statusFor,
  type Analysis,
  type CheckResult,
  type Decision,
} from '@/lib/validation';
import { StatusBadge } from '@/components/ui/Status';

/** Overall state with the next action; shown first, above the checks. */
export function ValidationStatus({
  decision,
  busy,
  onRetry,
  onAdjust,
  onNewPhoto,
}: {
  decision: Decision;
  busy: boolean;
  onRetry: () => void;
  onAdjust: () => void;
  onNewPhoto: () => void;
}) {
  const overall = busy ? 'checking' : decision.overall;
  const text = OVERALL_TEXT[overall];
  const passed = overall === 'passed';
  const Icon = overall === 'checking' ? Loader2 : passed ? CheckCircle2 : XOctagon;
  return (
    <div data-testid="overall-status" data-overall={overall}>
      <p
        role="status"
        className={`flex items-start gap-2 text-sm font-semibold ${passed ? 'text-meets-fg' : overall === 'checking' ? 'text-ink-900' : 'text-blocked-fg'}`}
      >
        <Icon
          className={`mt-0.5 h-4 w-4 shrink-0 ${overall === 'checking' ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>
          {text.title}
          {!passed && overall !== 'checking' && <span className="sr-only">. Download is locked.</span>}
        </span>
      </p>
      {text.action && <p className="mt-1 text-sm text-ink-700">{text.action}</p>}
      {!passed && overall !== 'checking' && overall !== 'file' && (
        <p className="mt-1 text-xs text-ink-600" data-testid="download-locked">
          Download is locked until every required check is complete for this exact file.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {overall === 'unverified' && (
          <button type="button" className="btn btn-primary" onClick={onRetry} data-testid="retry-checks">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry the check
          </button>
        )}
        {overall === 'adjust' && (
          <button type="button" className="btn btn-primary" onClick={onAdjust} data-testid="go-adjust">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Adjust framing
          </button>
        )}
        {(overall === 'retake' || overall === 'unverified') && (
          <button type="button" className="btn btn-secondary" onClick={onNewPhoto} data-testid="retake">
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            Use a new photo
          </button>
        )}
      </div>
    </div>
  );
}

function how(r: CheckResult, reviewed: ReadonlySet<CheckId>): string | null {
  if (r.outcome === 'exception') return 'Resolved by a supported exception';
  if (r.outcome === 'pass') return 'Checked automatically';
  if (r.reviewable && reviewed.has(r.id)) return 'You confirmed this after checking the photo';
  return null;
}

export function Validation({
  profile,
  analysis,
  results,
  reviewed,
  declared,
  onReview,
  onDeclare,
}: {
  profile: Profile;
  analysis: Analysis;
  results: CheckResult[];
  reviewed: ReadonlySet<CheckId>;
  declared: ReadonlySet<CheckId>;
  onReview: (id: CheckId, on: boolean) => void;
  onDeclare: (id: CheckId, on: boolean) => void;
}) {
  const base = useId();
  const required = requiresPhotoChecks(profile);
  const decl = declarationIds(profile);
  return (
    <>
      <section className="card p-4 sm:p-5" aria-labelledby={`${base}-auto`} data-testid="photo-checks">
        <h3 id={`${base}-auto`} className="font-semibold text-ink-900">
          {required ? 'Photo checks (automatic, on this exact file)' : 'Photo guidance (not required)'}
        </h3>
        <p className="mt-1 text-xs text-ink-600">
          {required
            ? 'Measured on your device. Estimates that are not certain are never counted as met. The issuing authority makes the final decision.'
            : 'Custom files follow no government rules. These estimates are for guidance only.'}
        </p>
        {analysis.state === 'pending' ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-ink-700" data-testid="checks-pending">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Checking this photo on your device…
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line-200">
            {results.map((r) => {
              const h = how(r, reviewed);
              const label = REVIEW_LABELS[r.id];
              return (
                <li key={r.id} className="py-2.5" data-check={r.id} data-outcome={r.outcome}>
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-900">{r.title}</p>
                      <p className="text-xs text-ink-700">{r.detail}</p>
                      {h && <p className="mt-0.5 text-xs text-ink-600">{h}</p>}
                    </div>
                    <StatusBadge status={statusFor(r)} />
                  </div>
                  {r.reviewable && label && (
                    <label className="mt-2 flex min-h-11 cursor-pointer items-start gap-3 rounded-md bg-canvas px-2 py-2">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600"
                        checked={reviewed.has(r.id)}
                        onChange={(e) => onReview(r.id, e.target.checked)}
                        data-testid={`review-${r.id}`}
                      />
                      <span className="text-sm text-ink-700">{label}</span>
                    </label>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {decl.length > 0 && (
        <section className="card p-4 sm:p-5" aria-labelledby={`${base}-decl`} data-testid="declarations">
          <h3 id={`${base}-decl`} className="font-semibold text-ink-900">
            Your confirmations (provided by you)
          </h3>
          <p className="mt-1 text-xs text-ink-600">
            A photo cannot show these facts, so PortPose asks you. Required before download.{' '}
            {decl.filter((id) => declared.has(id)).length} of {decl.length} confirmed.
          </p>
          <ul className="mt-2 space-y-1">
            {decl.map((id) => (
              <li key={id}>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-1 py-2 hover:bg-canvas">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600"
                    checked={declared.has(id)}
                    onChange={(e) => onDeclare(id, e.target.checked)}
                    data-testid={`declare-${id}`}
                  />
                  <span className="text-sm text-ink-700">{DECLARATIONS[id]}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
