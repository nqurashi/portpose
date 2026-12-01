import type { Finding } from '@/lib/checks';
import { StatusBadge } from '@/components/ui/Status';

export function Findings({
  findings,
  title,
  testId,
}: {
  findings: Finding[];
  title: string;
  testId: string;
}) {
  if (findings.length === 0) return null;
  return (
    <section className="card p-4 sm:p-5" aria-label={title} data-testid={testId}>
      <h3 className="font-semibold text-ink-900">{title}</h3>
      <p className="mt-1 text-xs text-ink-600">
        Estimates from this device. They can be wrong; use them as guidance.
      </p>
      <ul className="mt-2 divide-y divide-line-200">
        {findings.map((f) => (
          <li
            key={f.id}
            className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
            data-check={f.id}
            data-status={f.status}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-900">{f.title}</p>
              <p className="text-xs text-ink-600">{f.detail}</p>
            </div>
            <StatusBadge status={f.status} />
          </li>
        ))}
      </ul>
    </section>
  );
}
