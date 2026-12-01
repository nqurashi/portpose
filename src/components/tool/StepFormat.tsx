'use client';

import { useId, useState } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import { PROFILES, getProfile } from '@/lib/profiles';
import type { ProfileId } from '@/lib/profiles/schema';
import { validateCustomSize } from '@/lib/photo/export';
import type { Size } from '@/lib/photo/geometry';

export function StepFormat({
  profileId,
  customSize,
  hasPhoto,
  onSelect,
  onCustomSize,
  onContinue,
}: {
  profileId: ProfileId;
  customSize: Size;
  hasPhoto: boolean;
  onSelect: (id: ProfileId) => void;
  onCustomSize: (s: Size) => void;
  onContinue: () => void;
}) {
  const name = useId();
  const [w, setW] = useState(String(customSize.w));
  const [h, setH] = useState(String(customSize.h));
  const custom = getProfile('custom');
  const wn = Number(w);
  const hn = Number(h);
  const sizeError = profileId === 'custom' ? validateCustomSize(custom, wn, hn) : null;
  const selected = getProfile(profileId);

  const commit = (nw: string, nh: string) => {
    const a = Number(nw);
    const b = Number(nh);
    if (!validateCustomSize(custom, a, b)) onCustomSize({ w: a, h: b });
  };

  return (
    <section aria-labelledby="step-format-title">
      <h2 id="step-format-title" className="text-xl font-semibold text-ink-900">
        Choose a format
      </h2>
      <fieldset className="mt-4">
        <legend className="sr-only">Photo format</legend>
        <div className="grid gap-3 md:grid-cols-3">
          {PROFILES.map((p) => {
            const checked = p.id === profileId;
            return (
              <label
                key={p.id}
                className={`card relative flex cursor-pointer flex-col p-4 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600 ${
                  checked ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'hover:border-ink-500'
                }`}
                data-testid={`format-option-${p.id}`}
              >
                <span className="flex items-start gap-3">
                  <input
                    type="radio"
                    name={name}
                    value={p.id}
                    checked={checked}
                    onChange={() => onSelect(p.id)}
                    className="mt-1 h-5 w-5 accent-brand-600"
                  />
                  <span>
                    <span className="block font-semibold text-ink-900">{p.publicLabel}</span>
                    <span className="mt-1 block text-sm text-ink-600">{p.summary}</span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {profileId === 'custom' && (
        <div className="mt-4 card p-4">
          <div className="flex flex-wrap items-end gap-3">
            <SizeInput
              label="Width (px)"
              value={w}
              onChange={(v) => {
                setW(v);
                commit(v, h);
              }}
              invalid={!!sizeError}
            />
            <span className="pb-3 text-ink-500" aria-hidden="true">
              x
            </span>
            <SizeInput
              label="Height (px)"
              value={h}
              onChange={(v) => {
                setH(v);
                commit(w, v);
              }}
              invalid={!!sizeError}
            />
          </div>
          <p
            className={`mt-2 text-sm ${sizeError ? 'text-blocked-fg' : 'text-ink-600'}`}
            role={sizeError ? 'alert' : undefined}
            id="custom-size-help"
          >
            {sizeError ??
              '100 to 4,096 px per side, at most 16 million pixels. The photo is cropped to this shape, never stretched.'}
          </p>
        </div>
      )}

      <p className="mt-4 flex items-start gap-2 rounded-md bg-brand-50 px-3 py-2.5 text-sm text-ink-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />
        <span data-testid="scope-notice">{selected.scopeNotice}</span>
      </p>

      <div className="mt-6 flex">
        <button
          type="button"
          className="btn btn-primary w-full sm:w-auto"
          disabled={!!sizeError}
          onClick={onContinue}
        >
          {hasPhoto ? 'Continue with this format' : 'Continue'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

function SizeInput({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink-900">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={100}
        max={4096}
        step={1}
        value={value}
        aria-invalid={invalid}
        aria-describedby="custom-size-help"
        onChange={(e) => onChange(e.target.value)}
        className="tabular mt-1 h-11 w-32 rounded-md border border-line-300 bg-white px-3 text-base aria-[invalid=true]:border-blocked-fg"
      />
    </div>
  );
}
