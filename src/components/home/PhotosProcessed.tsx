'use client';

import { useEffect, useState } from 'react';
import { Images } from 'lucide-react';
import { PHOTOS_PROCESSED_BASE, fetchPhotosProcessed, formatCount } from '@/lib/photoCounter';

const REFRESH_MS = 30_000;

/**
 * Live "Free Photos Processed" figure in the hero. The static page shows the starting figure; once
 * loaded it reads the counter and refreshes every 30 s while the tab is visible. The number only
 * ever goes up on screen, so a slow or failed refresh never makes it jump back.
 */
export function PhotosProcessed() {
  const [total, setTotal] = useState(PHOTOS_PROCESSED_BASE);

  useEffect(() => {
    const ctrl = new AbortController();
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return;
      const next = await fetchPhotosProcessed(ctrl.signal);
      if (next !== null && !ctrl.signal.aborted) setTotal((t) => Math.max(t, next));
    };
    void refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      ctrl.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return (
    <p
      className="mt-5 inline-flex items-center gap-2 rounded-lg border border-line-200 bg-white px-3 py-2 text-sm text-ink-700"
      data-testid="photos-processed"
    >
      <Images className="h-4 w-4 shrink-0 text-accent-700" aria-hidden="true" />
      <span>
        Free Photos Processed:{' '}
        <strong
          className="text-base font-bold tabular-nums text-ink-900"
          data-testid="photos-processed-count"
        >
          {formatCount(total)}
        </strong>
      </span>
    </p>
  );
}
