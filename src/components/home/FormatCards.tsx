import Link from 'next/link';
import { ArrowRight, FileImage, Printer, SlidersHorizontal } from 'lucide-react';
import { PROFILES } from '@/lib/profiles';
import type { ProfileId } from '@/lib/profiles/schema';

const ICONS: Record<ProfileId, typeof FileImage> = {
  'us-visa': FileImage,
  'us-passport-2in': Printer,
  custom: SlidersHorizontal,
};

const FACTS: Record<ProfileId, string[]> = {
  'us-visa': ['600 x 600 px JPEG', 'Up to 240,000 bytes', 'Head and eye guides'],
  'us-passport-2in': ['600 x 600 px JPEG', '300 ppi for 2 x 2 in', 'Head and eye guides'],
  custom: ['100 to 4,096 px per side', 'Optional white background', 'No government rules applied'],
};

export function FormatCards({ headingLevel = 'h3' }: { headingLevel?: 'h2' | 'h3' }) {
  const H = headingLevel;
  return (
    <ul className="grid gap-4 md:grid-cols-3" role="list">
      {PROFILES.map((p) => {
        const Icon = ICONS[p.id];
        return (
          <li key={p.id}>
            <Link
              href={`/create/?format=${p.id}`}
              className="card group flex h-full flex-col p-5 transition-shadow hover:border-brand-600/40 hover:shadow-lifted"
              data-testid={`format-card-${p.id}`}
            >
              <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <H className="text-[1.0625rem] font-semibold text-ink-900">{p.publicLabel}</H>
              <p className="mt-1 text-sm text-ink-600">{p.summary}</p>
              <ul className="mt-4 space-y-1.5 text-sm text-ink-700">
                {FACTS[p.id].map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600"
                      aria-hidden="true"
                    />
                    <span className="tabular">{f}</span>
                  </li>
                ))}
              </ul>
              <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-semibold text-brand-700">
                Start with this format
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
