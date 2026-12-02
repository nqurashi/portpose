import { AlertTriangle, CheckCircle2, HelpCircle, XOctagon } from 'lucide-react';

export type CheckStatus = 'meets' | 'attention' | 'unable' | 'blocked';

export const STATUS_LABEL: Record<CheckStatus, string> = {
  meets: 'Meets this check',
  attention: 'Needs attention',
  unable: 'Unable to assess reliably',
  blocked: 'Blocked: fix required',
};

const STYLE: Record<CheckStatus, { cls: string; Icon: typeof CheckCircle2 }> = {
  meets: { cls: 'bg-meets-bg text-meets-fg', Icon: CheckCircle2 },
  attention: { cls: 'bg-attn-bg text-attn-fg', Icon: AlertTriangle },
  unable: { cls: 'bg-unable-bg text-unable-fg', Icon: HelpCircle },
  blocked: { cls: 'bg-blocked-bg text-blocked-fg', Icon: XOctagon },
};

/** Status shown with icon + text, never colour alone. */
export function StatusBadge({ status }: { status: CheckStatus }) {
  const { cls, Icon } = STYLE[status];
  return (
    <span
      data-status={status}
      className={`inline-flex shrink-0 items-center gap-1 self-start sm:self-auto rounded-sm px-2 py-0.5 text-xs font-semibold ${cls}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}
