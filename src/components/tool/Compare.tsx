'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ctx2d, drawInto, scaleTransform } from '@/lib/photo/browser';
import type { Size, Transform } from '@/lib/photo/geometry';

/** Zoomable before/after wipe comparison of the original and the white-background copy. */
export function Compare({
  bitmap,
  transform,
  out,
  mask,
}: {
  bitmap: ImageBitmap;
  transform: Transform;
  out: Size;
  mask: HTMLCanvasElement;
}) {
  const beforeRef = useRef<HTMLCanvasElement>(null);
  const afterRef = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(50);
  const [zoom, setZoom] = useState(1);
  const id = useId();

  useEffect(() => {
    // Render at up to 2x display density of a ~512 px box, times zoom (capped at output size).
    const k = Math.min(1, (1024 * zoom) / Math.max(out.w, out.h));
    const w = Math.round(out.w * k);
    const h = Math.round(out.h * k);
    const t = scaleTransform(transform, k);
    for (const [ref, m] of [
      [beforeRef, null],
      [afterRef, mask],
    ] as const) {
      const c = ref.current;
      if (!c) continue;
      c.width = w;
      c.height = h;
      drawInto(ctx2d(c), bitmap, t, { w, h }, { whiteBackgroundMask: m });
    }
  }, [bitmap, transform, out.w, out.h, mask, zoom]);

  return (
    <section className="card p-4 sm:p-5" aria-labelledby={`${id}-t`} data-testid="compare">
      <h3 id={`${id}-t`} className="font-semibold text-ink-900">
        Before and after
      </h3>
      <div
        className="mt-3 max-h-[28rem] overflow-auto rounded-md border border-line-200 bg-editor-bg"
        tabIndex={0}
        aria-label="Comparison view. Scroll to pan when zoomed."
      >
        <div className="relative" style={{ width: `${zoom * 100}%`, aspectRatio: `${out.w} / ${out.h}` }}>
          <canvas ref={afterRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
          <canvas
            ref={beforeRef}
            className="absolute inset-0 h-full w-full"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-y-0 w-0.5 bg-guide"
            style={{ left: `${split}%` }}
            aria-hidden="true"
          />
          <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">
            Original
          </span>
          <span className="absolute right-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">
            White background
          </span>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label htmlFor={`${id}-s`} className="text-sm font-semibold text-ink-900">
            Compare
          </label>
          <input
            id={`${id}-s`}
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-valuetext={`${split}% original`}
            className="h-11 w-full accent-brand-600"
          />
        </div>
        <div role="group" aria-label="Zoom" className="flex gap-1">
          {[1, 2, 3].map((z) => (
            <button
              key={z}
              type="button"
              aria-pressed={zoom === z}
              onClick={() => setZoom(z)}
              className={`btn min-w-11 px-3 ${zoom === z ? 'btn-primary' : 'btn-secondary'}`}
            >
              {z}x
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
