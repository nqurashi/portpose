'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, ImageUp, Loader2, Lightbulb } from 'lucide-react';
import type { Profile } from '@/lib/profiles/schema';
import { CameraDialog } from './CameraDialog';

const ACCEPT = 'image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.heic,.heif';

const GUIDANCE: Record<Profile['id'], string[]> = {
  'us-visa': [
    'Plain white or off-white background, no shadows',
    'Face the camera, neutral expression, eyes open, no glasses',
    'Leave space above your head and include your shoulders',
  ],
  'us-passport-2in': [
    'Plain white or off-white background, no shadows',
    'Face the camera, neutral expression or natural smile, no glasses',
    'Leave space above your head and include your shoulders',
  ],
  custom: ['Use a sharp, well-lit original photo', 'Leave space around your head and shoulders'],
};

export function StepPhoto({
  profile,
  busy,
  error,
  onFile,
}: {
  profile: Profile;
  busy: boolean;
  error: string | null;
  onFile: (f: File) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [touch, setTouch] = useState(false);
  const [webcam, setWebcam] = useState(false);
  const [camOpen, setCamOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a browser capability once after mount
    setTouch(mq.matches);
    // Computers: offer the webcam only when the browser can use one and a camera exists.
    // Listing device kinds does not ask for camera permission.
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!mq.matches && md?.getUserMedia && md.enumerateDevices && window.isSecureContext) {
      md.enumerateDevices()
        .then((ds) => setWebcam(ds.some((d) => d.kind === 'videoinput')))
        .catch(() => setWebcam(false));
    }
  }, []);

  const pick = (f: File | undefined | null) => {
    if (f) onFile(f);
  };

  return (
    <section aria-labelledby="step-photo-title">
      <h2 id="step-photo-title" className="text-xl font-semibold text-ink-900">
        Add your photo
      </h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            pick(e.dataTransfer.files?.[0]);
          }}
          className={`flex min-h-64 flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            drag ? 'border-brand-600 bg-brand-50' : 'border-line-300 bg-surface'
          }`}
          data-testid="dropzone"
        >
          {busy ? (
            <p className="flex items-center gap-2 text-ink-700" role="status">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Opening your photo on this device…
            </p>
          ) : (
            <>
              <ImageUp className="h-10 w-10 text-brand-600" aria-hidden="true" />
              <p className="mt-3 font-semibold text-ink-900">
                {touch || webcam ? 'Choose a JPEG or PNG photo, or take one now' : 'Choose a JPEG or PNG photo'}
              </p>
              <p className="mt-1 text-sm text-ink-600">
                Up to 20 MB. {touch ? '' : 'You can also drag a photo here.'}
              </p>
              <div className="mt-5 flex w-full flex-col gap-3 xs:w-auto xs:flex-row">
                <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}>
                  <ImageUp className="h-4 w-4" aria-hidden="true" />
                  Choose photo
                </button>
                {(touch || webcam) && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => (touch ? camRef.current?.click() : setCamOpen(true))}
                    data-testid="take-photo"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    Take photo
                  </button>
                )}
              </div>
              <p className="mt-4 text-xs text-ink-500">
                Your photo is opened by this browser and never uploaded.
              </p>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose photo file"
            data-testid="file-input"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={camRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {camOpen && (
            <CameraDialog
              onClose={() => setCamOpen(false)}
              onCapture={(f) => {
                setCamOpen(false);
                pick(f);
              }}
            />
          )}
        </div>
        <aside className="card p-5" aria-labelledby="capture-tips">
          <h3 id="capture-tips" className="flex items-center gap-2 font-semibold text-ink-900">
            <Lightbulb className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Before you start
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-ink-700">
            {GUIDANCE[profile.id].map((g) => (
              <li key={g} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
                {g}
              </li>
            ))}
          </ul>
          <a
            href="/photo-tips/"
            className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline underline-offset-2"
          >
            More photo tips
          </a>
        </aside>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-blocked-fg/30 bg-blocked-bg px-4 py-3 text-sm text-blocked-fg"
          data-testid="photo-error"
        >
          {error}
        </p>
      )}
    </section>
  );
}
