import { ArrowUpRight } from 'lucide-react';
import { referralUrl, REFERRAL_LINK_PROPS } from '@/lib/referral';

/** Optional post-download invitation (v3 section 6). Never blocks or interrupts the download. */
export function ResultInvite() {
  return (
    <aside
      aria-label="Advertisement"
      className="rounded-lg border border-accent-700/25 bg-accent-50 p-4"
      data-testid="result-ad"
    >
      <p className="text-xs font-semibold text-ink-600">Advertisement: F1VisaExperts.com</p>
      <p className="mt-1 text-sm text-ink-700">
        Applying to study in the U.S.? Get help with admissions and F-1 visa interview preparation.
      </p>
      <a
        href={referralUrl('photo_result')}
        {...REFERRAL_LINK_PROPS}
        className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent-700 underline underline-offset-2"
      >
        Visit F1VisaExperts
        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </aside>
  );
}
