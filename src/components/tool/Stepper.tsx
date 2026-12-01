import { Check } from 'lucide-react';
import { STEPS, type Step } from './state';

export function Stepper({
  current,
  reachable,
  onGo,
}: {
  current: Step;
  reachable: (s: Step) => boolean;
  onGo: (s: Step) => void;
}) {
  const idx = STEPS.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="flex w-full items-center gap-1 sm:gap-2">
        {STEPS.map((s, i) => {
          const done = i < idx;
          const active = i === idx;
          const canGo = !active && reachable(s.id);
          const content = (
            <>
              <span
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  active
                    ? 'bg-brand-600 text-white'
                    : done
                      ? 'bg-brand-100 text-brand-700'
                      : 'bg-line-200 text-ink-600'
                }`}
              >
                {done ? <Check className="h-4 w-4" aria-hidden="true" /> : i + 1}
              </span>
              <span
                className={`text-sm font-semibold ${active ? 'text-ink-900' : 'text-ink-600'} ${active ? '' : 'sr-only sm:not-sr-only'}`}
              >
                {s.label}
              </span>
            </>
          );
          return (
            <li
              key={s.id}
              className={`flex min-w-0 items-center gap-1 sm:gap-2 ${i < STEPS.length - 1 ? 'flex-1' : ''}`}
            >
              {canGo ? (
                <button
                  type="button"
                  onClick={() => onGo(s.id)}
                  className="flex min-h-11 items-center gap-2 rounded-md px-1 hover:bg-brand-50"
                >
                  {content}
                  {done && <span className="sr-only">(completed)</span>}
                </button>
              ) : (
                <span
                  className="flex min-h-11 items-center gap-2 px-1"
                  aria-current={active ? 'step' : undefined}
                >
                  {content}
                </span>
              )}
              {i < STEPS.length - 1 && (
                <span className="h-px min-w-3 flex-1 bg-line-300" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
