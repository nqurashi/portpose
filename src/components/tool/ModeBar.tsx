import { activeProfile, outputSize, type ToolState } from './state';

/** Always-visible summary of the active mode, the intended output size and edit status (v3 section 3). */
export function ModeBar({ state }: { state: ToolState }) {
  const p = activeProfile(state);
  const size = outputSize(state);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="mode-bar">
      <span className="inline-flex items-center rounded-md bg-brand-50 px-2.5 py-1 font-semibold text-brand-700">
        {p.shortLabel}
      </span>
      <span className="tabular inline-flex items-center rounded-md border border-line-200 bg-surface px-2.5 py-1 text-ink-700">
        {size.w} x {size.h} px{p.output.densityPpi ? ` · ${p.output.densityPpi} ppi` : ''}
      </span>
      {state.backgroundReplaced ? (
        <span
          className="inline-flex items-center rounded-md bg-attn-bg px-2.5 py-1 font-semibold text-attn-fg"
          data-testid="edited-badge"
        >
          Custom photo — background replaced
        </span>
      ) : (
        <span className="inline-flex items-center rounded-md border border-line-200 bg-surface px-2.5 py-1 text-ink-600">
          Original background
        </span>
      )}
    </div>
  );
}
