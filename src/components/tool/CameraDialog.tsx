'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';

/**
 * Webcam capture for computers (v3 section 3: offer camera input where supported,
 * without requiring camera permission to use the editor). Phones use the native
 * camera through the file input instead. The stream stays in this tab, is never
 * recorded or uploaded, and is stopped as soon as the dialog closes. The captured
 * frame is handed to the same flow as a chosen file.
 */
export function CameraDialog({ onClose, onCapture }: { onClose: () => void; onCapture: (f: File) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<'starting' | 'live' | 'error'>('starting');
  const [error, setError] = useState('');

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (dlg && !dlg.open) dlg.showModal();
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const v = videoRef.current;
        if (!v) return;
        // Enable Capture only once a frame is available, so an early click is never lost.
        const ready = () => {
          if (!cancelled && v.videoWidth > 0) setState('live');
        };
        v.addEventListener('loadeddata', ready, { once: true });
        v.srcObject = stream;
        void v.play().catch(() => undefined);
        if (v.readyState >= 2) ready();
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const name = e instanceof DOMException ? e.name : '';
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Camera access was not allowed. You can allow it in your browser settings, or choose a photo file instead.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No camera was found on this device. Choose a photo file instead.'
              : 'The camera could not be started. Close other apps using it, or choose a photo file instead.',
        );
        setState('error');
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, [stop]);

  const close = () => {
    stop();
    onClose();
  };

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    // The preview is mirrored like a mirror; the saved photo is not.
    ctx.drawImage(v, 0, 0);
    c.toBlob(
      (blob) => {
        c.width = c.height = 0;
        if (!blob) return;
        stop();
        onCapture(new File([blob], 'camera-photo.jpg', { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.95,
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="camera-title"
      className="m-auto w-[min(44rem,calc(100vw-2rem))] rounded-xl border border-line-300 bg-surface p-0 text-ink-900 shadow-raised backdrop:bg-ink-900/60"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      data-testid="camera-dialog"
    >
      <div className="flex items-center justify-between border-b border-line-200 px-4 py-3">
        <h2 id="camera-title" className="font-semibold">
          Take a photo with your camera
        </h2>
        <button type="button" className="btn btn-ghost px-3" onClick={close}>
          <X className="h-5 w-5" aria-hidden="true" />
          <span className="sr-only">Close camera</span>
        </button>
      </div>
      <div className="p-4">
        {state === 'error' ? (
          <p role="alert" className="rounded-md border border-line-300 bg-canvas p-4 text-sm text-ink-700">
            {error}
          </p>
        ) : (
          <div className="relative overflow-hidden rounded-lg bg-ink-900">
            <video
              ref={videoRef}
              playsInline
              muted
              aria-label="Camera preview"
              className="block aspect-video w-full -scale-x-100 object-cover"
            />
            {state === 'starting' && (
              <p
                role="status"
                className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-white"
              >
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                Starting camera…
              </p>
            )}
          </div>
        )}
        <p className="mt-3 text-xs text-ink-500">
          Face the camera with a plain, light background behind you. The video stays on this device and is not
          recorded or uploaded.
        </p>
        <div className="mt-4 flex flex-col-reverse gap-3 xs:flex-row xs:justify-end">
          <button type="button" className="btn btn-secondary" onClick={close}>
            Cancel
          </button>
          {state !== 'error' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={capture}
              disabled={state !== 'live'}
              data-testid="camera-capture"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Capture photo
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
