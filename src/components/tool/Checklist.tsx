'use client';

import { useId } from 'react';
import type { CheckId, Profile } from '@/lib/profiles/schema';
import { CONFIRM_ITEMS, confirmIds } from '@/lib/checks';

export function Checklist({
  profile,
  checked,
  onToggle,
  child,
}: {
  profile: Profile;
  checked: Set<CheckId>;
  onToggle: (id: CheckId) => void;
  child: boolean;
}) {
  const ids = confirmIds(profile);
  const base = useId();
  if (ids.length === 0) return null;
  return (
    <section className="card p-4 sm:p-5" aria-labelledby={`${base}-t`} data-testid="checklist">
      <h3 id={`${base}-t`} className="font-semibold text-ink-900">
        Your review (not measured)
      </h3>
      <p className="mt-1 text-xs text-ink-600">
        PortPose cannot measure these. Tick each item you have checked yourself. {checked.size} of{' '}
        {ids.length} reviewed.
      </p>
      <ul className="mt-2 space-y-1">
        {ids.map((id) => {
          const item = CONFIRM_ITEMS[id];
          if (!item) return null;
          return (
            <li key={id}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-1 py-2 hover:bg-canvas">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600"
                  checked={checked.has(id)}
                  onChange={() => onToggle(id)}
                />
                <span className="text-sm text-ink-700">
                  {item.label}
                  {child && item.childNote && (
                    <span className="mt-1 block text-xs text-ink-600">{item.childNote}</span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
