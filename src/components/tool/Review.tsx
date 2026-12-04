'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { SaveActions } from './SaveActions';
import type { Profile } from '@/lib/profiles/schema';
import type { ExportResult } from '@/lib/photo/export';
import { formatBytes, type ExactCheck } from '@/lib/photo/verify';
import { StatusBadge } from '@/components/ui/Status';
import type { Size } from '@/lib/photo/geometry';

const CHECK_NAMES: Record<ExactCheck['id'], string> = {
  decodes: 'File opens',
  mime: 'File type',
  dimensions: 'Pixel size',
  maxBytes: 'File size limit',
  compressionRatio: 'Compression guard',
  density: 'Print density',
  metadata: 'Location and camera data',
};

const retryable = (r: Extract<ExportResult, { ok: false }>) =>
  r.reason === 'verify-failed' && !r.checks?.length;

/**
 * Preview while the file is not released: drawn on a canvas, so the browser offers no
 * "Save image" or iPhone "Save to Photos" for the unchecked file. No object URL exists yet.
 */
function LockedPreview({ bytes, out }: { bytes: Uint8Array; out: Size }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    let bmp: ImageBitmap | null = null;
    createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }))
      .then((b) => {
        bmp = b;
        const c = ref.current;
        if (cancelled || !c) return;
        c.width = b.width;
        c.height = b.height;
        c.getContext('2d')?.drawImage(b, 0, 0);
      })
      .catch(() => undefined)
      .finally(() => {
        if (cancelled) bmp?.close();
      });
    return () => {
      cancelled = true;
      bmp?.close();
    };
  }, [bytes]);
  return (
    <canvas
      ref={ref}
      width={out.w}
      height={out.h}
      role="img"
      aria-label="Preview of your photo. Not ready for submission."
      onContextMenu={(e) => e.preventDefault()}
      className="mx-auto block h-auto w-full max-w-[min(100%,32rem)] bg-white shadow-lifted"
      data-testid="locked-preview"
    />
  );
}

export function Review({
  profile,
  out,
  result,
  busy,
  onRetry,
  onDownloaded,
  canRelease,
  releaseGuard,
  status,
  extra,
  after,
}: {
  profile: Profile;
  out: Size;
  result: ExportResult | null;
  busy: boolean;
  onRetry: () => void;
  onDownloaded?: () => void;
  /** The shared export decision for this exact file. */
  canRelease: boolean;
  /** Re-evaluated at the moment of every save action (download, share). */
  releaseGuard: () => boolean;
  status?: React.ReactNode;
  extra?: React.ReactNode;
  after?: React.ReactNode;
}) {
  const [url, setUrl] = useState<string | null>(null);

  // Object URL for the exact final bytes, created only once the file is released; revoked
  // whenever the result or the decision changes, or the view unmounts.
  useEffect(() => {
    if (!result?.ok || !canRelease) return;
    const u = URL.createObjectURL(
      new Blob([result.bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URL lifecycle is tied to this effect
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [result, canRelease]);

  if (busy || !result) {
    return (
      <p className="flex items-center gap-2 py-10 text-ink-700" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        Creating and checking your JPEG…
      </p>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div>
        <div className="rounded-xl bg-editor-bg p-3 sm:p-5">
          {result.ok && !canRelease ? (
            <LockedPreview bytes={result.bytes} out={out} />
          ) : result.ok && url ? (
            // eslint-disable-next-line @next/next/no-img-element -- blob URL of the exact downloadable file
            <img
              src={url}
              alt="Preview of your final photo file"
              width={out.w}
              height={out.h}
              className="mx-auto h-auto w-full max-w-[min(100%,32rem)] bg-white shadow-lifted"
              data-testid="final-preview"
            />
          ) : (
            <div className="flex aspect-square items-center justify-center text-sm text-slate-300">
              No file was created
            </div>
          )}
        </div>
        {result.ok && (
          <dl className="tabular mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm" data-testid="file-facts">
            <dt className="text-ink-600">Pixels</dt>
            <dd className="text-ink-900">
              {result.facts.width} x {result.facts.height}
            </dd>
            <dt className="text-ink-600">File size</dt>
            <dd className="text-ink-900">{formatBytes(result.facts.bytes)}</dd>
            {profile.output.densityPpi && (
              <>
                <dt className="text-ink-600">Density</dt>
                <dd className="text-ink-900">{result.facts.densityPpi ?? 'not set'} ppi</dd>
              </>
            )}
            <dt className="text-ink-600">File name</dt>
            <dd className="break-all text-ink-900">{result.filename}</dd>
          </dl>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <section aria-labelledby="exact-checks" className="card p-4 sm:p-5">
          <h3 id="exact-checks" className="font-semibold text-ink-900">
            File checks (measured on the final JPEG)
          </h3>
          {!result.ok && !result.checks?.length && (
            // A failure without measured checks (transparency, size window) still carries the label.
            <div className="mt-3" data-testid="export-blocked">
              <StatusBadge status="blocked" />
            </div>
          )}
          {!result.ok && (
            <p
              role="alert"
              className="mt-3 rounded-md bg-blocked-bg px-3 py-2 text-sm text-blocked-fg"
              data-testid="export-error"
            >
              {result.message}
            </p>
          )}
          {(result.ok ? result.checks : (result.checks ?? [])).length > 0 && (
            <ul className="mt-3 divide-y divide-line-200" data-testid="exact-checks-list">
              {(result.ok ? result.checks : (result.checks ?? [])).map((c) => (
                <li
                  key={c.id}
                  className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink-900">{CHECK_NAMES[c.id]}</p>
                    <p className="tabular text-xs text-ink-600">
                      {c.measured} · required: {c.expected}
                    </p>
                  </div>
                  <StatusBadge status={c.status === 'pass' ? 'meets' : 'blocked'} />
                </li>
              ))}
            </ul>
          )}
          {!result.ok &&
            // Only a browser encoding failure can succeed on a second attempt; the other
            // failures depend on the photo or framing, so retrying would give the same result.
            (retryable(result) ? (
              <button type="button" className="btn btn-secondary mt-3" onClick={onRetry}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </button>
            ) : (
              <p className="mt-3 text-sm text-ink-700" data-testid="export-fix-hint">
                Adjust the framing, or choose another photo.
              </p>
            ))}
        </section>

        {extra}

        {result.ok && (
          <div className="card order-first p-4 sm:p-5" data-testid="release-card">
            {status}
            {canRelease && url && (
              <>
                <p className="mt-3 mb-3 text-sm text-ink-700" data-testid="checks-summary">
                  {result.checks.length} of {result.checks.length} file checks met
                </p>
                <SaveActions
                  bytes={result.bytes}
                  url={url}
                  filename={result.filename}
                  onSaved={onDownloaded}
                  releaseGuard={releaseGuard}
                />
                <p className="mt-2 text-xs text-ink-600">
                  Free, no watermark. PortPose checked this file on your device; the issuing authority still makes
                  the final acceptance decision.
                </p>
              </>
            )}
          </div>
        )}
        {after}
      </div>
    </div>
  );
}
