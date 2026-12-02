'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import type { Profile } from '@/lib/profiles/schema';
import { framingGuidesPx } from '@/lib/profiles';
import {
  MAX_FINE_DEG,
  MAX_ZOOM,
  minCoverScale,
  panWithZoomAssist,
  totalRadians,
  type Size,
  type Transform,
} from '@/lib/photo/geometry';
import { ctx2d, drawInto, scaleTransform } from '@/lib/photo/browser';

interface Props {
  bitmap: ImageBitmap;
  out: Size;
  transform: Transform;
  profile: Profile;
  mask?: CanvasImageSource | null;
  onChange: (t: Transform) => void;
  onReset: () => void;
}

/** Zoom keeping output point (px, py) fixed. */
function zoomAt(t: Transform, factor: number, px: number, py: number, out: Size): Transform {
  const cx = out.w / 2;
  const cy = out.h / 2;
  return {
    ...t,
    scale: t.scale * factor,
    tx: px - cx - factor * (px - cx - t.tx),
    ty: py - cy - factor * (py - cy - t.ty),
  };
}

export function Editor({ bitmap, out, transform, profile, mask, onChange, onReset }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [displayW, setDisplayW] = useState(0);
  const [guides, setGuides] = useState(true);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const tRef = useRef(transform);
  useLayoutEffect(() => {
    tRef.current = transform;
  }, [transform]);
  const helpId = useId();

  const src = { w: bitmap.width, h: bitmap.height };
  const minS = minCoverScale(src, out, totalRadians(transform));
  const zoom = transform.scale / minS;

  // Track display size
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setDisplayW(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Draw preview from the preserved original on every change
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !displayW) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const k = Math.min(1, (displayW * dpr) / out.w);
    const pw = Math.max(1, Math.round(out.w * k));
    const ph = Math.max(1, Math.round(out.h * k));
    const raf = requestAnimationFrame(() => {
      if (c.width !== pw) c.width = pw;
      if (c.height !== ph) c.height = ph;
      drawInto(
        ctx2d(c),
        bitmap,
        scaleTransform(transform, pw / out.w),
        { w: pw, h: ph },
        { whiteBackgroundMask: mask ?? null },
      );
    });
    return () => cancelAnimationFrame(raf);
  }, [bitmap, transform, out.w, out.h, displayW, mask]);

  /** CSS px -> output px */
  const ratio = displayW ? out.w / displayW : 1;

  const toOut = useCallback(
    (clientX: number, clientY: number) => {
      const r = wrapRef.current?.getBoundingClientRect();
      if (!r) return { x: out.w / 2, y: out.h / 2 };
      return { x: ((clientX - r.left) / r.width) * out.w, y: ((clientY - r.top) / r.height) * out.h };
    },
    [out.w, out.h],
  );

  // Wheel zoom (non-passive so the page does not scroll while zooming the photo)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = toOut(e.clientX, e.clientY);
      const factor = Math.exp(-e.deltaY * 0.0015);
      onChange(zoomAt(tRef.current, factor, p.x, p.y, out));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onChange, out, toOut]);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const pts = [...pointers.current.entries()];
    if (pts.length === 1) {
      const t = tRef.current;
      onChange(
        panWithZoomAssist(
          { ...t, tx: t.tx + (e.clientX - prev.x) * ratio, ty: t.ty + (e.clientY - prev.y) * ratio },
          src,
          out,
        ),
      );
    } else if (pts.length === 2) {
      const other = pts.find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
        const d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (d0 > 0) {
          const mid = toOut((e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
          onChange(zoomAt(tRef.current, d1 / d0, mid.x, mid.y, out));
        }
      }
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const t = tRef.current;
    const step = (e.shiftKey ? 0.05 : 0.01) * Math.max(out.w, out.h);
    const map: Record<string, () => Transform> = {
      ArrowLeft: () => panWithZoomAssist({ ...t, tx: t.tx - step }, src, out),
      ArrowRight: () => panWithZoomAssist({ ...t, tx: t.tx + step }, src, out),
      ArrowUp: () => panWithZoomAssist({ ...t, ty: t.ty - step }, src, out),
      ArrowDown: () => panWithZoomAssist({ ...t, ty: t.ty + step }, src, out),
      '+': () => zoomAt(t, 1.05, out.w / 2, out.h / 2, out),
      '=': () => zoomAt(t, 1.05, out.w / 2, out.h / 2, out),
      '-': () => zoomAt(t, 1 / 1.05, out.w / 2, out.h / 2, out),
      '[': () => ({ ...t, fineDeg: t.fineDeg - 0.5 }),
      ']': () => ({ ...t, fineDeg: t.fineDeg + 0.5 }),
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      onChange(fn());
    }
  };

  const setZoom = (z: number) =>
    onChange(zoomAt(transform, (z * minS) / transform.scale, out.w / 2, out.h / 2, out));
  const turn = (d: 1 | -1) =>
    onChange({
      ...transform,
      quarterTurns: ((((transform.quarterTurns + d) % 4) + 4) % 4) as Transform['quarterTurns'],
      scale: 0,
      tx: 0,
      ty: 0,
    });

  const g = framingGuidesPx(profile, out.h);

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl bg-editor-bg p-3 sm:p-5">
        <div
          ref={wrapRef}
          role="group"
          aria-label="Photo framing area. Drag to move, pinch or scroll to zoom."
          aria-describedby={helpId}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="relative mx-auto w-full max-w-[min(100%,32rem)] cursor-grab touch-none select-none overflow-hidden bg-white shadow-lifted active:cursor-grabbing"
          style={{ aspectRatio: `${out.w} / ${out.h}` }}
          data-testid="editor-canvas"
        >
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
          {guides && <Guides out={out} g={g} />}
        </div>
        <p id={helpId} className="mt-3 text-center text-xs text-slate-300">
          Drag to move any way (at the photo edge it zooms in slightly) · Pinch or scroll to zoom · Keyboard:
          arrows move, + and − zoom, [ and ] straighten
        </p>
      </div>

      <div className="card grid gap-4 p-4 sm:grid-cols-2">
        <Slider
          label="Zoom"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          display={`${Math.round(zoom * 100)}%`}
          onChange={setZoom}
          testId="zoom"
        />
        <Slider
          label="Straighten"
          min={-MAX_FINE_DEG}
          max={MAX_FINE_DEG}
          step={0.5}
          value={transform.fineDeg}
          display={`${transform.fineDeg > 0 ? '+' : ''}${transform.fineDeg.toFixed(1)}°`}
          onChange={(v) => onChange({ ...transform, fineDeg: v })}
          testId="straighten"
        />
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button type="button" className="btn btn-secondary" onClick={() => turn(-1)}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Rotate left
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => turn(1)}>
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            Rotate right
          </button>
          <button type="button" className="btn btn-ghost" onClick={onReset}>
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            Reset framing
          </button>
          <label className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-ink-700">
            <input
              type="checkbox"
              checked={guides}
              onChange={(e) => setGuides(e.target.checked)}
              className="h-5 w-5 accent-brand-600"
            />
            Show guides
          </label>
        </div>
      </div>
    </div>
  );
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  display,
  onChange,
  testId,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  onChange: (v: number) => void;
  testId: string;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-semibold text-ink-900">
          {label}
        </label>
        <span className="tabular text-sm text-ink-600">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-11 w-full cursor-pointer accent-brand-600"
        data-testid={`slider-${testId}`}
      />
    </div>
  );
}

function Guides({ out, g }: { out: Size; g: ReturnType<typeof framingGuidesPx> }) {
  const sw = Math.max(1.5, out.w / 300);
  if (!g) {
    return (
      <svg
        viewBox={`0 0 ${out.w} ${out.h}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <line
          x1={out.w / 2}
          y1={0}
          x2={out.w / 2}
          y2={out.h}
          stroke="#38BDF8"
          strokeWidth={sw}
          strokeDasharray={`${sw * 4} ${sw * 4}`}
          opacity={0.8}
        />
      </svg>
    );
  }
  const eyeMid = (g.eyeFromTopMinPx + g.eyeFromTopMaxPx) / 2;
  const oval = (head: number) => ({ cx: out.w / 2, cy: eyeMid + head * 0.03, rx: head * 0.37, ry: head / 2 });
  const o1 = oval(g.headMinPx);
  const o2 = oval(g.headMaxPx);
  return (
    <svg
      viewBox={`0 0 ${out.w} ${out.h}`}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
      data-testid="guides"
    >
      <rect
        x={0}
        y={g.eyeFromTopMinPx}
        width={out.w}
        height={g.eyeFromTopMaxPx - g.eyeFromTopMinPx}
        fill="#38BDF8"
        opacity={0.16}
      />
      {[g.eyeFromTopMinPx, g.eyeFromTopMaxPx].map((y) => (
        <line
          key={y}
          x1={0}
          x2={out.w}
          y1={y}
          y2={y}
          stroke="#0F172A"
          strokeOpacity={0.35}
          strokeWidth={sw * 2}
        />
      ))}
      {[g.eyeFromTopMinPx, g.eyeFromTopMaxPx].map((y) => (
        <line
          key={`l${y}`}
          x1={0}
          x2={out.w}
          y1={y}
          y2={y}
          stroke="#38BDF8"
          strokeWidth={sw}
          strokeDasharray={`${sw * 5} ${sw * 3}`}
        />
      ))}
      <line
        x1={out.w / 2}
        y1={0}
        x2={out.w / 2}
        y2={out.h}
        stroke="#38BDF8"
        strokeWidth={sw}
        strokeDasharray={`${sw * 2} ${sw * 4}`}
        opacity={0.7}
      />
      {[o1, o2].map((o, i) => (
        <g key={i}>
          <ellipse {...o} fill="none" stroke="#0F172A" strokeOpacity={0.35} strokeWidth={sw * 2} />
          <ellipse
            {...o}
            fill="none"
            stroke="#38BDF8"
            strokeWidth={sw}
            strokeDasharray={i ? undefined : `${sw * 4} ${sw * 3}`}
          />
        </g>
      ))}
      <g transform={`translate(${sw * 4} ${g.eyeFromTopMinPx - out.w / 18})`}>
        <rect width={out.w / 3.6} height={out.w / 22} rx={out.w / 120} fill="#0F172A" opacity={0.72} />
        <text x={out.w / 60} y={out.w / 31} fill="#fff" fontSize={out.w / 34} fontWeight={600}>
          Eyes in this band
        </text>
      </g>
    </svg>
  );
}
