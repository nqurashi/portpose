'use client';

import { useEffect, useState } from 'react';
import { Download, Share } from 'lucide-react';

/**
 * Direct download plus, on phones that support sharing files, the system share sheet
 * (iPhone: "Save Image" puts it in Photos). We never promise automatic saving to the photo library.
 */
export function SaveActions({
  bytes,
  url,
  filename,
  onSaved,
  releaseGuard,
}: {
  bytes: Uint8Array;
  url: string;
  filename: string;
  onSaved?: () => void;
  /** Shared export decision, checked again at the moment of every save. */
  releaseGuard: () => boolean;
}) {
  const [canShare, setCanShare] = useState(false);
  const [ios, setIos] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const file = new File([bytes as Uint8Array<ArrayBuffer>], filename, { type: 'image/jpeg' });
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- capability detection after mount
      setCanShare(
        coarse && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }),
      );
    } catch {
      setCanShare(false);
    }
    setIos(
      /iP(hone|ad|od)/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    );
  }, [bytes, filename]);

  const share = async () => {
    setShareError(null);
    if (!releaseGuard()) return;
    try {
      const file = new File([bytes as Uint8Array<ArrayBuffer>], filename, { type: 'image/jpeg' });
      await navigator.share({ files: [file] });
      onSaved?.();
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError')
        setShareError('Sharing did not work. Use Download JPEG instead.');
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <a
        href={url}
        download={filename}
        className="btn btn-primary h-12 w-full text-base"
        onClick={(e) => {
          if (!releaseGuard()) {
            e.preventDefault();
            return;
          }
          onSaved?.();
        }}
        data-testid="download"
      >
        <Download className="h-5 w-5" aria-hidden="true" />
        Download JPEG
      </a>
      {canShare && (
        <button type="button" className="btn btn-secondary h-12 w-full" onClick={share} data-testid="share">
          <Share className="h-5 w-5" aria-hidden="true" />
          Save to Photos or share
        </button>
      )}
      {ios && (
        <p className="text-xs text-ink-600">
          On iPhone, Download saves to the Files app (Downloads). To add it to Photos, use Save to Photos or
          share, then Save Image.
        </p>
      )}
      {shareError && (
        <p role="alert" className="text-xs text-blocked-fg">
          {shareError}
        </p>
      )}
    </div>
  );
}
