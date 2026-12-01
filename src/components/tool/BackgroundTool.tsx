'use client';

import { Eraser, Loader2, Undo2, X } from 'lucide-react';
import type { Profile } from '@/lib/profiles/schema';

export type BgStatus = 'idle' | 'loading' | 'ready' | 'failed';

/**
 * White background tool (v3 section 4). Custom only. From a U.S. profile it explains the
 * limitation and offers an explicit switch to a custom edited copy.
 */
export function BackgroundTool({
  profile,
  status,
  replaced,
  error,
  onCustomCopy,
  onReplace,
  onCancel,
  onRestore,
}: {
  profile: Profile;
  status: BgStatus;
  replaced: boolean;
  error: string | null;
  onCustomCopy: () => void;
  onReplace: () => void;
  onCancel: () => void;
  onRestore: () => void;
}) {
  if (!profile.background.replacementAllowed) {
    return (
      <section className="card p-4 sm:p-5" aria-labelledby="bg-us" data-testid="bg-tool">
        <h3 id="bg-us" className="font-semibold text-ink-900">
          Need a white background?
        </h3>
        <p className="mt-1 text-sm text-ink-700">{profile.background.note}</p>
        <p className="mt-2 text-sm text-ink-700">
          You can make a separate custom copy with a white background. It will be labelled as edited and no
          government requirements will be applied to it.
        </p>
        <button
          type="button"
          className="btn btn-secondary mt-3"
          onClick={onCustomCopy}
          data-testid="make-custom-copy"
        >
          Create a custom edited copy
        </button>
      </section>
    );
  }

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="bg-custom" data-testid="bg-tool">
      <h3 id="bg-custom" className="font-semibold text-ink-900">
        Background
      </h3>
      {replaced ? (
        <>
          <p className="mt-1 text-sm font-semibold text-attn-fg" data-testid="edited-label">
            Custom photo: background replaced. Government photo requirements have not been verified for this
            edited output.
          </p>
          <p className="mt-2 text-sm text-ink-700">
            Zoom in and check hair, ears, head coverings, shoulders and clothing. If edges look wrong or parts
            of you are missing, restore the original or retake the photo against a plain wall.
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-3"
            onClick={onRestore}
            data-testid="restore-bg"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            Restore original background
          </button>
        </>
      ) : status === 'loading' ? (
        <div className="mt-2" role="status">
          <p className="flex items-center gap-2 text-sm text-ink-700">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Separating you from the background on this device…
          </p>
          <button type="button" className="btn btn-ghost mt-2 -ml-3" onClick={onCancel}>
            <X className="h-4 w-4" aria-hidden="true" />
            Cancel
          </button>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-700">
            Optionally replace the background with solid white. Your own pixels are kept; nothing about you is
            changed.
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-3"
            onClick={onReplace}
            data-testid="replace-bg"
          >
            <Eraser className="h-4 w-4" aria-hidden="true" />
            Replace background with white
          </button>
        </>
      )}
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-md bg-attn-bg px-3 py-2 text-sm text-attn-fg"
          data-testid="bg-error"
        >
          {error}
        </p>
      )}
    </section>
  );
}
