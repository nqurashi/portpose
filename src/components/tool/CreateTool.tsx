'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, ImagePlus } from 'lucide-react';
import { isProfileId } from '@/lib/profiles';
import { checkInput, INPUT_ERROR_MESSAGES } from '@/lib/photo/input';
import {
  decodePhoto,
  decodesInBrowser,
  encodeCanvas,
  isFullyOpaque,
  releasePhoto,
  renderOutput,
} from '@/lib/photo/browser';
import { exportJpeg, type ExportResult } from '@/lib/photo/export';
import { activeProfile, initialState, outputSize, reducer, type Step } from './state';
import { Stepper } from './Stepper';
import { ModeBar } from './ModeBar';
import { StepFormat } from './StepFormat';
import { StepPhoto } from './StepPhoto';
import { Editor } from './Editor';
import { Review } from './Review';

export function CreateTool() {
  const params = useSearchParams();
  const fmt = params.get('format');
  const [state, dispatch] = useReducer(reducer, isProfileId(fmt) ? fmt : null, initialState);
  // The decoded original lives in memory only; the ref mirrors it for cleanup outside render.
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const bitmapRef = useRef<ImageBitmap | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [exporting, setExporting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const profile = activeProfile(state);
  const out = outputSize(state);

  // Release the working photo when leaving the page.
  useEffect(() => () => releasePhoto(bitmapRef.current), []);

  const go = useCallback((step: Step) => {
    dispatch({ type: 'goto', step });
    requestAnimationFrame(() => headingRef.current?.focus());
  }, []);

  const clearPhoto = useCallback(() => {
    releasePhoto(bitmapRef.current);
    bitmapRef.current = null;
    setBitmap(null);
    setResult(null);
    setConfirmReplace(false);
    dispatch({ type: 'clearPhoto' });
  }, []);

  const onFile = useCallback(async (file: File) => {
    setPhotoError(null);
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const check = checkInput(bytes);
      if (!check.ok) {
        setPhotoError(INPUT_ERROR_MESSAGES[check.code]);
        return;
      }
      let decoded;
      try {
        decoded = await decodePhoto(file, bytes);
      } catch {
        setPhotoError(INPUT_ERROR_MESSAGES[check.type === 'heic' ? 'heic-unsupported' : 'decode-failed']);
        return;
      }
      if (decoded.size.w * decoded.size.h > 24_000_000) {
        decoded.bitmap.close();
        setPhotoError(INPUT_ERROR_MESSAGES['too-large-pixels']);
        return;
      }
      releasePhoto(bitmapRef.current);
      bitmapRef.current = decoded.bitmap;
      setBitmap(decoded.bitmap);
      setResult(null);
      dispatch({ type: 'photoLoaded', size: decoded.size });
      requestAnimationFrame(() => headingRef.current?.focus());
    } catch {
      setPhotoError(INPUT_ERROR_MESSAGES['decode-failed']);
    } finally {
      setBusy(false);
    }
  }, []);

  const runExport = useCallback(async () => {
    const bmp = bitmap;
    if (!bmp || !state.transform) return;
    setExporting(true);
    setResult(null);
    try {
      const canvas = renderOutput(bmp, state.transform, out);
      if (!isFullyOpaque(canvas)) {
        setResult({ ok: false, reason: 'policy', message: INPUT_ERROR_MESSAGES.transparent });
        return;
      }
      const r = await exportJpeg(
        { profile, widthPx: out.w, heightPx: out.h, backgroundReplaced: state.backgroundReplaced },
        (q) => encodeCanvas(canvas, q),
        decodesInBrowser,
      );
      canvas.width = 0;
      canvas.height = 0;
      setResult(r);
    } catch {
      setResult({
        ok: false,
        reason: 'verify-failed',
        message: 'This browser could not create the JPEG. Try again, or use another browser.',
      });
    } finally {
      setExporting(false);
    }
  }, [bitmap, state.transform, state.backgroundReplaced, out, profile]);

  // Build the file whenever the review step is shown (always from the original pixels).
  const exportKey = state.step === 'review' ? `${state.photoVersion}` : null;
  useEffect(() => {
    if (exportKey === null) return;
    const id = requestAnimationFrame(() => void runExport());
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per entry into review
  }, [exportKey]);

  const hasPhoto = !!state.photoSize && !!bitmap;
  const reachable = (s: Step) => s === 'format' || s === 'photo' || hasPhoto;

  const requestNewPhoto = () => {
    if (state.edited || state.step === 'review') setConfirmReplace(true);
    else clearPhoto();
  };

  return (
    <div className="container-page py-6 sm:py-10">
      <div className="flex flex-col gap-4">
        <div>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-bold text-ink-900 outline-none sm:text-[1.75rem]"
          >
            Create your photo file
          </h1>
          <div className="mt-2">
            <ModeBar state={state} />
          </div>
        </div>
        <div className="rounded-xl border border-line-200 bg-surface px-3 py-1.5 sm:px-4">
          <Stepper current={state.step} reachable={reachable} onGo={go} />
        </div>
      </div>

      {confirmReplace && (
        <div
          role="alertdialog"
          aria-labelledby="replace-title"
          className="mt-4 rounded-lg border border-attn-fg/30 bg-attn-bg p-4"
        >
          <p id="replace-title" className="font-semibold text-attn-fg">
            Discard this photo and your framing?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={clearPhoto} autoFocus>
              Yes, choose another photo
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmReplace(false)}>
              Keep this photo
            </button>
          </div>
        </div>
      )}

      <div className="mt-6">
        {state.step === 'format' && (
          <StepFormat
            profileId={state.profileId}
            customSize={state.customSize}
            hasPhoto={hasPhoto}
            onSelect={(id) => dispatch({ type: 'selectProfile', id })}
            onCustomSize={(size) => dispatch({ type: 'setCustomSize', size })}
            onContinue={() => go(hasPhoto ? 'adjust' : 'photo')}
          />
        )}

        {state.step === 'photo' && (
          <>
            <StepPhoto profile={profile} busy={busy} error={photoError} onFile={onFile} />
            <div className="mt-6">
              <button type="button" className="btn btn-ghost -ml-3" onClick={() => go('format')}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Change format
              </button>
            </div>
          </>
        )}

        {state.step === 'adjust' && bitmap && state.transform && (
          <section aria-labelledby="adjust-title">
            <h2 id="adjust-title" className="sr-only">
              Adjust the framing
            </h2>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
              <div className="lg:row-span-2">
                <Editor
                  bitmap={bitmap}
                  out={out}
                  transform={state.transform}
                  profile={profile}
                  onChange={(t) => dispatch({ type: 'setTransform', transform: t, byUser: true })}
                  onReset={() => dispatch({ type: 'resetFraming' })}
                />
              </div>
              <div className="card self-start p-4 sm:p-5">
                <h3 className="font-semibold text-ink-900">Position your head</h3>
                {profile.framing ? (
                  <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
                    <li>Put your eyes inside the shaded band.</li>
                    <li>Fit your head (chin to top of hair) between the two ovals.</li>
                    <li>Keep your face centred on the dotted line and straight.</li>
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-ink-700">
                    Frame the photo as you need it. No government guides are applied.
                  </p>
                )}
              </div>
              <div className="sticky bottom-0 z-10 -mx-4 flex gap-2 border-t border-line-200 bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-5 lg:static lg:mx-0 lg:flex-col lg:self-start lg:border-0 lg:bg-transparent lg:p-0">
                <button
                  type="button"
                  className="btn btn-primary h-12 min-w-0 flex-1 text-base"
                  onClick={() => go('review')}
                  data-testid="to-review"
                >
                  Check and download
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary shrink-0 lg:flex-1"
                  onClick={requestNewPhoto}
                  aria-label="Choose another photo"
                >
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  <span className="sm:hidden">New photo</span>
                  <span className="hidden sm:inline">Choose another photo</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {state.step === 'review' && (
          <section aria-labelledby="review-title">
            <h2 id="review-title" className="sr-only">
              Check and download
            </h2>
            <Review
              profile={profile}
              out={out}
              result={result}
              busy={exporting}
              onRetry={() => void runExport()}
              extra={
                <p
                  className="rounded-md bg-brand-50 px-3 py-2.5 text-sm text-ink-700"
                  data-testid="scope-notice"
                >
                  {profile.scopeNotice}
                </p>
              }
            />
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="btn btn-secondary" onClick={() => go('adjust')}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Adjust framing
              </button>
              <button type="button" className="btn btn-ghost" onClick={requestNewPhoto}>
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Choose another photo
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
