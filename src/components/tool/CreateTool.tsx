'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, ScanFace, Sparkles } from 'lucide-react';
import { isProfileId } from '@/lib/profiles';
import type { CheckId, ProfileId } from '@/lib/profiles/schema';
import { checkDecodedSize, checkFileSize, checkInput, INPUT_ERROR_MESSAGES } from '@/lib/photo/input';
import {
  allOpaque,
  decodePhoto,
  decodesInBrowser,
  encodeCanvas,
  readPixels,
  releaseCanvas,
  releasePhoto,
  renderOutput,
} from '@/lib/photo/browser';
import { exportJpeg, type ExportResult } from '@/lib/photo/export';
import { suggestTransform } from '@/lib/photo/geometry';
import { estimateFindings } from '@/lib/checks';
import type { FaceGeometry } from '@/lib/vision/face';
import { ANALYSIS_VERSION } from '@/lib/vision/measure';
import { RETRY_MESSAGE, decide, evaluatePhoto, type Analysis } from '@/lib/validation';
import { recordPhotoProcessed } from '@/lib/photoCounter';
import { activeProfile, initialState, outputSize, reducer, type Step } from './state';
import { Stepper } from './Stepper';
import { ModeBar } from './ModeBar';
import { StepFormat } from './StepFormat';
import { StepPhoto } from './StepPhoto';
import { Editor } from './Editor';
import { Review } from './Review';
import { Findings } from './Findings';
import { Validation, ValidationStatus } from './Validation';
import { BackgroundTool, type BgStatus } from './BackgroundTool';
import { Compare } from './Compare';
import { ResultInvite } from './ResultInvite';

type FaceStatus = 'idle' | 'loading' | 'ready' | 'failed';
const EMPTY: ReadonlySet<CheckId> = new Set();
const FRAMING_IDS: CheckId[] = ['singleFace', 'headHeight', 'eyeLine', 'tilt'];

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
  // Job key of the state the current result was built from; a result is shown only while it matches.
  const [resultKey, setResultKey] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  // Automatic photo checks on the final file, tagged with the job key they were run for.
  const [analysis, setAnalysis] = useState<{ key: string | null; value: Analysis }>({
    key: null,
    value: { state: 'pending' },
  });
  // User reviews of uncertain estimates (bound to the exact job) and declarations (bound to
  // the photo, profile and rule version). Anything recorded for other work is ignored.
  const [reviews, setReviews] = useState<{ key: string | null; ids: Set<CheckId> }>({ key: null, ids: new Set() });
  const [declarations, setDeclarations] = useState<{ key: string | null; ids: Set<CheckId> }>({
    key: null,
    ids: new Set(),
  });
  const confirmYesRef = useRef<HTMLButtonElement>(null);

  // Face guidance
  const [faces, setFaces] = useState<FaceGeometry[] | null>(null);
  const [faceStatus, setFaceStatus] = useState<FaceStatus>('idle');
  const [autoNote, setAutoNote] = useState<string | null>(null);

  // White background (Custom only)
  const [mask, setMask] = useState<HTMLCanvasElement | null>(null);
  const [bgStatus, setBgStatus] = useState<BgStatus>('idle');
  const [bgError, setBgError] = useState<string | null>(null);
  const bgToken = useRef(0);
  const [maskRev, setMaskRev] = useState(0);

  // Generation counters: an async photo load or export may only change state while it is
  // still the latest one. Older work that finishes late is discarded.
  const loadGen = useRef(0);
  const exportGen = useRef(0);
  /** Load generation already counted for the homepage figure: each loaded photo counts once. */
  const countedLoad = useRef(-1);

  const profile = activeProfile(state);
  const out = outputSize(state);
  const activeMask = state.backgroundReplaced ? mask : null;

  // Release the working photo when leaving the page.
  useEffect(
    () => () => {
      loadGen.current++;
      exportGen.current++;
      releasePhoto(bitmapRef.current);
    },
    [],
  );

  const go = useCallback((step: Step) => {
    dispatch({ type: 'goto', step });
    requestAnimationFrame(() => document.getElementById('tool-heading')?.focus());
  }, []);

  /** Invalidate any export in flight; its late result or error is ignored. */
  const cancelExports = useCallback(() => {
    exportGen.current++;
    setExporting(false);
  }, []);

  const discardDerived = useCallback(() => {
    bgToken.current++;
    cancelExports();
    setMask((m) => {
      if (m) {
        m.width = 0;
        m.height = 0;
      }
      return null;
    });
    setBgStatus('idle');
    setBgError(null);
    setResult(null);
    setResultKey(null);
    setAnalysis({ key: null, value: { state: 'pending' } });
    setDownloaded(false);
    setReviews({ key: null, ids: new Set() });
    setDeclarations({ key: null, ids: new Set() });
  }, [cancelExports]);

  const clearPhoto = useCallback(() => {
    loadGen.current++;
    setBusy(false);
    releasePhoto(bitmapRef.current);
    bitmapRef.current = null;
    setBitmap(null);
    setFaces(null);
    setFaceStatus('idle');
    setAutoNote(null);
    discardDerived();
    setConfirmReplace(false);
    dispatch({ type: 'clearPhoto' });
  }, [discardDerived]);

  const onFile = useCallback(
    async (file: File) => {
      const gen = ++loadGen.current;
      const current = () => gen === loadGen.current;
      setPhotoError(null);
      // Reject by size before reading, so an oversized file is never loaded into memory.
      const sizeError = checkFileSize(file.size);
      if (sizeError) {
        setBusy(false);
        setPhotoError(INPUT_ERROR_MESSAGES[sizeError]);
        return;
      }
      setBusy(true);
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!current()) return;
        const check = checkInput(bytes);
        if (!check.ok) {
          setPhotoError(INPUT_ERROR_MESSAGES[check.code]);
          return;
        }
        let decoded;
        try {
          decoded = await decodePhoto(file, bytes);
        } catch {
          if (current()) {
            setPhotoError(INPUT_ERROR_MESSAGES[check.type === 'heic' ? 'heic-unsupported' : 'decode-failed']);
          }
          return;
        }
        if (!current()) {
          decoded.bitmap.close();
          return;
        }
        const dimError = checkDecodedSize(decoded.size.w, decoded.size.h);
        if (dimError) {
          decoded.bitmap.close();
          setPhotoError(INPUT_ERROR_MESSAGES[dimError]);
          return;
        }
        releasePhoto(bitmapRef.current);
        bitmapRef.current = decoded.bitmap;
        discardDerived();
        setFaces(null);
        setAutoNote(null);
        setFaceStatus('loading');
        setBitmap(decoded.bitmap);
        dispatch({ type: 'photoLoaded', size: decoded.size });
        requestAnimationFrame(() => document.getElementById('tool-heading')?.focus());
      } catch {
        if (current()) setPhotoError(INPUT_ERROR_MESSAGES['decode-failed']);
      } finally {
        if (current()) setBusy(false);
      }
    },
    [discardDerived],
  );

  // Face detection runs locally, once per photo, after the editor is already usable.
  useEffect(() => {
    if (!bitmap) return;
    let cancelled = false;
    import('@/lib/vision/models')
      .then((m) => m.detectFaces(bitmap))
      .then((r) => {
        if (cancelled) return;
        setFaces(r.faces);
        setFaceStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setFaces(null);
        setFaceStatus('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [bitmap]);

  const mainFace = useMemo(() => {
    if (!faces?.length) return null;
    return [...faces].sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)[0] ?? null;
  }, [faces]);

  const autoPosition = useCallback(() => {
    if (!mainFace || !state.photoSize) return;
    const framing = profile.framing ?? {
      headMinPct: 45,
      headMaxPct: 60,
      eyeFromBottomMinPct: 55,
      eyeFromBottomMaxPct: 65,
    };
    const { transform, feasible } = suggestTransform(mainFace, framing, state.photoSize, out);
    dispatch({ type: 'setTransform', transform });
    setAutoNote(
      feasible
        ? 'Positioned using face guidance. Check the guides and adjust if needed.'
        : 'Your head is too close to the edge of the photo to fit the guides. Adjust manually, or retake with more space around your head and shoulders.',
    );
  }, [mainFace, profile.framing, state.photoSize, out]);

  // Suggest framing when faces arrive or the format changes, unless the user has adjusted it.
  const autoKey = `${state.photoVersion}|${state.profileId}|${out.w}x${out.h}|${faceStatus}`;
  // Latest "edited" flag, read inside the deferred callback so user input always wins a race.
  const editedRef = useRef(state.edited);
  useEffect(() => {
    editedRef.current = state.edited;
  }, [state.edited]);
  useEffect(() => {
    if (faceStatus !== 'ready' || state.edited || !mainFace) return;
    const id = requestAnimationFrame(() => {
      if (!editedRef.current) autoPosition();
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when the key changes
  }, [autoKey]);

  const selectProfile = (id: ProfileId) => {
    if (id !== 'custom') discardDerived();
    dispatch({ type: 'selectProfile', id });
  };

  const replaceBackground = async () => {
    if (!bitmap) return;
    const token = ++bgToken.current;
    setBgError(null);
    setBgStatus('loading');
    try {
      const m = await import('@/lib/vision/models');
      const maskCanvas = await m.segmentPerson(bitmap);
      if (token !== bgToken.current) {
        releaseCanvas(maskCanvas); // cancelled, or the photo changed meanwhile
        return;
      }
      const coverage = m.maskCoverage(maskCanvas);
      if (coverage < 0.03 || coverage > 0.97) {
        releaseCanvas(maskCanvas);
        setBgStatus('failed');
        setBgError(
          'PortPose could not separate a person from the background in this photo. Your original photo is unchanged.',
        );
        return;
      }
      setMask(maskCanvas);
      setMaskRev((n) => n + 1);
      setBgStatus('ready');
      dispatch({ type: 'setBackgroundReplaced', on: true });
    } catch {
      if (token !== bgToken.current) return;
      setBgStatus('failed');
      setBgError(
        'The background tool could not run on this device. You can still frame and download your photo with its original background.',
      );
    }
  };

  const cancelBackground = () => {
    bgToken.current++;
    setBgStatus('idle');
  };

  const restoreBackground = () => {
    discardDerived();
    dispatch({ type: 'setBackgroundReplaced', on: false });
  };

  // Everything the exported bytes and the measured checks depend on. A result is shown,
  // and a pending export is accepted, only while this key still matches.
  const t = state.transform;
  const jobKey = t
    ? [
        state.photoVersion,
        state.profileId,
        profile.version,
        ANALYSIS_VERSION,
        `${out.w}x${out.h}`,
        state.backgroundReplaced ? `bg${maskRev}` : 'orig',
        faceStatus,
        t.scale,
        t.tx,
        t.ty,
        t.quarterTurns,
        t.fineDeg,
      ].join('|')
    : null;

  const runExport = useCallback(async () => {
    const bmp = bitmap;
    const tf = state.transform;
    const key = jobKey;
    if (!bmp || !tf || !key) return;
    const gen = ++exportGen.current;
    const current = () => gen === exportGen.current;
    const accept = (r: ExportResult) => {
      setResult(r);
      setResultKey(key);
    };
    setExporting(true);
    setResult(null);
    setResultKey(null);
    setAnalysis({ key, value: { state: 'pending' } });
    setDownloaded(false);
    let original: HTMLCanvasElement | null = null;
    let composed: HTMLCanvasElement | null = null;
    try {
      // Source opacity is validated on the original pixels, before any white background is
      // composited, so source transparency can never be filled in silently.
      original = renderOutput(bmp, tf, out);
      if (!allOpaque(readPixels(original))) {
        accept({ ok: false, reason: 'policy', message: INPUT_ERROR_MESSAGES.transparent });
        return;
      }
      let canvas = original;
      if (activeMask) {
        composed = renderOutput(bmp, tf, out, { whiteBackgroundMask: activeMask });
        canvas = composed;
        releaseCanvas(original);
        original = null;
      }
      const r = await exportJpeg(
        { profile, widthPx: out.w, heightPx: out.h, backgroundReplaced: state.backgroundReplaced },
        (q) => encodeCanvas(canvas, q),
        decodesInBrowser,
      );
      if (!current()) return; // a newer export, edit or photo replaced this one
      releaseCanvas(original);
      releaseCanvas(composed);
      original = null;
      composed = null;
      accept(r);
      if (!r.ok) return;
      // Every automatic photo check runs on the exact bytes that would be released.
      try {
        const m = await import('@/lib/vision/models');
        const measures = await m.analyzeCandidate(r.bytes);
        if (current()) setAnalysis({ key, value: { state: 'done', measures } });
      } catch {
        if (current()) setAnalysis({ key, value: { state: 'failed', message: RETRY_MESSAGE } });
      }
    } catch {
      if (!current()) return;
      accept({
        ok: false,
        reason: 'verify-failed',
        message: 'This browser could not create the JPEG. Try again, or use another browser.',
      });
    } finally {
      releaseCanvas(original);
      releaseCanvas(composed);
      if (current()) setExporting(false);
    }
  }, [
    bitmap,
    state.transform,
    state.backgroundReplaced,
    out,
    profile,
    activeMask,
    jobKey,
  ]);

  // Build the file whenever the review step is shown, and again if anything it depends on
  // changes while it is shown (always from the original pixels). Leaving review cancels it.
  const exportKey = state.step === 'review' ? jobKey : null;
  useEffect(() => {
    if (exportKey === null) return;
    const id = requestAnimationFrame(() => void runExport());
    return () => {
      cancelAnimationFrame(id);
      cancelExports();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per export key
  }, [exportKey]);

  // Only a result built from the current state is offered for download or checked.
  const shownResult = result && resultKey === jobKey ? result : null;
  const shownAnalysis: Analysis =
    shownResult && analysis.key === jobKey ? analysis.value : { state: 'pending' };
  const declKey = `${state.photoVersion}|${state.profileId}|${profile.version}`;
  const reviewed = reviews.key === jobKey ? reviews.ids : EMPTY;
  const declared = declarations.key === declKey ? declarations.ids : EMPTY;
  const results = evaluatePhoto(profile, shownAnalysis, { child: state.child });
  const decision = decide({
    profile,
    fileOk: shownResult ? shownResult.ok : null,
    analysis: shownAnalysis,
    results,
    reviewed,
    declared,
  });
  const canRelease = !exporting && decision.canRelease;
  // Latest decision for the save handlers: a click is honoured only while it still holds.
  const releaseRef = useRef(false);
  useEffect(() => {
    releaseRef.current = canRelease;
  }, [canRelease]);
  const releaseGuard = useCallback(() => releaseRef.current, []);
  const toggle =
    (set: typeof setReviews, key: string | null) =>
    (id: CheckId, on: boolean) =>
      set((prev) => {
        const ids = new Set(prev.key === key ? prev.ids : []);
        if (on) ids.add(id);
        else ids.delete(id);
        return { key, ids };
      });

  const hasPhoto = !!state.photoSize && !!bitmap;
  const reachable = (s: Step) => s === 'format' || s === 'photo' || hasPhoto;

  const requestNewPhoto = () => {
    if (state.edited || state.step === 'review' || state.backgroundReplaced) setConfirmReplace(true);
    else clearPhoto();
  };

  // The confirmation sits at the top of the page; the retake button that opens it may be far below
  // (review step on a phone). Bring it into view and focus its first action.
  useEffect(() => {
    if (!confirmReplace) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    confirmYesRef.current?.focus({ preventScroll: true });
  }, [confirmReplace]);

  const findingFaces = faceStatus === 'failed' ? null : (faces ?? []);
  const liveFindings =
    state.transform && state.photoSize && faceStatus !== 'loading' && faceStatus !== 'idle'
      ? estimateFindings({
          profile,
          out,
          src: state.photoSize,
          transform: state.transform,
          faces: findingFaces,
          stats: null,
          child: state.child,
        }).filter((f) => FRAMING_IDS.includes(f.id))
      : [];
  const childAudience = profile.audienceNotes.find((n) => n.audience === 'child');
  const childNote = childAudience?.text;

  return (
    <>
      <div className="flex flex-col gap-4">
        <ModeBar state={state} />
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
            Discard this photo and your edits?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              ref={confirmYesRef}
              type="button"
              className="btn btn-primary"
              onClick={clearPhoto}
              data-testid="confirm-replace"
            >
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
            onSelect={selectProfile}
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
                  mask={activeMask}
                  onChange={(t) => dispatch({ type: 'setTransform', transform: t, byUser: true })}
                  onReset={() => {
                    dispatch({ type: 'resetFraming' });
                    setAutoNote(null);
                  }}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-4 self-start">
                <section
                  className="card p-4 sm:p-5"
                  aria-labelledby="face-guidance"
                  data-testid="face-guidance"
                >
                  <h3 id="face-guidance" className="flex items-center gap-2 font-semibold text-ink-900">
                    <ScanFace className="h-4 w-4 text-brand-700" aria-hidden="true" />
                    Position your head
                  </h3>
                  <div aria-live="polite">
                    {faceStatus === 'loading' && (
                      <p
                        className="mt-2 flex items-center gap-2 text-sm text-ink-700"
                        data-testid="face-loading"
                      >
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Finding your face on this device… You can adjust manually meanwhile.
                      </p>
                    )}
                    {faceStatus === 'failed' && (
                      <p className="mt-2 text-sm text-ink-700" data-testid="face-unavailable">
                        Face guidance is unavailable on this device. Use the guides to position your photo
                        manually.
                      </p>
                    )}
                    {faceStatus === 'ready' && !mainFace && (
                      <p className="mt-2 text-sm text-ink-700" data-testid="face-none">
                        No face was found. Check that your face is visible and well lit, or position the photo
                        manually.
                      </p>
                    )}
                    {autoNote && (
                      <p className="mt-2 text-sm text-ink-700" data-testid="auto-note">
                        {autoNote}
                      </p>
                    )}
                  </div>
                  {profile.framing ? (
                    <ul className="mt-2 space-y-1 text-sm text-ink-700">
                      <li>Put your eyes inside the shaded band.</li>
                      <li>Fit your head (chin to top of hair) between the two ovals.</li>
                      <li>Keep your face centred and straight.</li>
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-ink-700">
                      Frame the photo as you need it. No government guides are applied.
                    </p>
                  )}
                  {mainFace && (
                    <button
                      type="button"
                      className="btn btn-ghost mt-2 -ml-3"
                      onClick={autoPosition}
                      data-testid="auto-position"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Auto-position again
                    </button>
                  )}
                </section>
                <Findings findings={liveFindings} title="Framing estimate" testId="live-findings" />
                <BackgroundTool
                  profile={profile}
                  status={bgStatus}
                  replaced={state.backgroundReplaced}
                  error={bgError}
                  onCustomCopy={() => dispatch({ type: 'makeCustomCopy' })}
                  onReplace={() => void replaceBackground()}
                  onCancel={cancelBackground}
                  onRestore={restoreBackground}
                />
              </div>
              <div className="sticky bottom-0 z-10 -mx-4 flex gap-2 border-t border-line-200 bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-5 lg:static lg:col-start-2 lg:mx-0 lg:flex-col lg:self-start lg:border-0 lg:bg-transparent lg:p-0">
                <button
                  type="button"
                  className="btn btn-primary h-12 min-w-0 flex-1 px-3 text-[0.9375rem] sm:px-5 sm:text-base"
                  onClick={() => go('review')}
                  data-testid="to-review"
                >
                  Check and download
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary shrink-0 px-3 sm:px-5 lg:flex-1"
                  onClick={requestNewPhoto}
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
              result={shownResult}
              busy={exporting}
              onRetry={() => void runExport()}
              canRelease={canRelease}
              releaseGuard={releaseGuard}
              status={
                <ValidationStatus
                  decision={decision}
                  busy={exporting}
                  onRetry={() => void runExport()}
                  onAdjust={() => go('adjust')}
                  onNewPhoto={requestNewPhoto}
                />
              }
              onDownloaded={() => {
                setDownloaded(true);
                if (bitmapRef.current && countedLoad.current !== loadGen.current) {
                  countedLoad.current = loadGen.current;
                  recordPhotoProcessed();
                }
              }}
              extra={
                <>
                  {state.backgroundReplaced && (
                    <p
                      className="rounded-md border border-attn-fg/30 bg-attn-bg px-3 py-2.5 text-sm font-semibold text-attn-fg"
                      data-testid="edited-label"
                    >
                      Custom photo: background replaced. Government photo requirements have not been verified
                      for this edited output.
                    </p>
                  )}
                  {state.backgroundReplaced && activeMask && bitmap && state.transform && (
                    <Compare bitmap={bitmap} transform={state.transform} out={out} mask={activeMask} />
                  )}
                  {shownResult?.ok && (
                    <Validation
                      profile={profile}
                      analysis={shownAnalysis}
                      results={results}
                      reviewed={reviewed}
                      declared={declared}
                      onReview={toggle(setReviews, jobKey)}
                      onDeclare={toggle(setDeclarations, declKey)}
                    />
                  )}
                  {profile.framing && (
                    <div className="card p-4 sm:p-5">
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink-900">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-brand-600"
                          checked={state.child}
                          onChange={(e) => dispatch({ type: 'setChild', child: e.target.checked })}
                          data-testid="child-toggle"
                        />
                        {childAudience?.label ?? 'This is a photo of a baby or young child'}
                      </label>
                      {state.child && childNote && (
                        <p className="mt-2 text-sm text-ink-700" data-testid="child-note">
                          {childNote}
                        </p>
                      )}
                    </div>
                  )}
                  <p
                    className="rounded-md bg-brand-50 px-3 py-2.5 text-sm text-ink-700"
                    data-testid="scope-notice"
                  >
                    {profile.scopeNotice}
                  </p>
                </>
              }
              after={
                downloaded ? (
                  <div className="flex flex-col gap-3" data-testid="after-download">
                    <p className="text-sm font-semibold text-meets-fg" role="status">
                      Your JPEG is ready. Check your downloads.
                    </p>
                    <ResultInvite />
                  </div>
                ) : null
              }
            />
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="btn btn-secondary" onClick={() => go('adjust')}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Adjust framing
              </button>
              {state.backgroundReplaced && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={restoreBackground}
                  data-testid="restore-bg-review"
                >
                  Restore original background
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={requestNewPhoto}>
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Choose another photo
              </button>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
