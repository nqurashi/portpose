import { ArrowUpRight } from 'lucide-react';
import { referralUrl, REFERRAL_LINK_PROPS } from '@/lib/referral';

/**
 * Required hero advertisement (v3 section 6). Clearly labelled, normal outbound
 * link with fixed UTM values, new tab, no preload, no tracking pixel.
 * Copy is pending owner approval (TASKS.md).
 */
export function F1Banner() {
  return (
    <aside
      aria-label="Advertisement"
      className="relative overflow-hidden rounded-xl border border-accent-700/25 bg-gradient-to-br from-accent-50 via-white to-brand-50 p-5 shadow-raised sm:p-6"
      data-testid="hero-ad"
    >
      <p className="mb-3 inline-flex items-center rounded-sm border border-line-300 bg-white/80 px-2 py-0.5 text-[0.75rem] font-semibold tracking-wide text-ink-600">
        Advertisement — F1VisaExperts.com
      </p>
      <div className="flex items-start gap-4">
        <CapArt />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-snug text-ink-900 sm:text-xl">
            Planning to study in the U.S.?
          </h2>
          <p className="mt-1.5 text-sm text-ink-700 sm:text-[0.9375rem]">
            F1VisaExperts offers university admissions guidance and F-1 student visa interview preparation.
          </p>
        </div>
      </div>
      <a
        href={referralUrl('home_hero')}
        {...REFERRAL_LINK_PROPS}
        className="btn mt-4 w-full border border-accent-700 bg-white text-accent-700 hover:bg-accent-700 hover:text-white sm:w-auto"
      >
        Visit F1VisaExperts
        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      <p className="mt-3 text-xs text-ink-500">
        Independent service. Not affiliated with any government agency. No outcome is guaranteed.
      </p>
    </aside>
  );
}

function CapArt() {
  return (
    <svg
      viewBox="0 0 56 56"
      className="h-12 w-12 shrink-0 sm:h-14 sm:w-14"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="56" height="56" rx="14" fill="#0F766E" />
      <path d="M28 15 9 23.5 28 32l19-8.5L28 15Z" fill="#fff" />
      <path d="M17 28v7.5c0 2.8 5 5.5 11 5.5s11-2.7 11-5.5V28l-11 5-11-5Z" fill="#CCFBF1" />
      <path d="M44 24.5V34" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <circle cx="44" cy="35.5" r="2" fill="#fff" />
    </svg>
  );
}
