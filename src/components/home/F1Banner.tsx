import { ArrowUpRight } from 'lucide-react';
import { referralUrl, REFERRAL_LINK_PROPS } from '@/lib/referral';

/**
 * Required hero advertisement (v3 section 6). Owner-supplied F1VisaExperts banner
 * artwork (self-hosted in public/ads), clearly labelled, normal outbound link with
 * fixed UTM values, new tab, no preload, no tracking pixel. The whole banner and the
 * Visit button both open https://f1visaexperts.com/.
 */
export function F1Banner() {
  const href = referralUrl('home_hero');
  return (
    <aside aria-label="Advertisement" className="w-full" data-testid="hero-ad">
      <p className="mb-2 inline-flex items-center rounded-sm border border-line-300 bg-white px-2 py-0.5 text-[0.75rem] font-semibold tracking-wide text-ink-600">
        Advertisement: F1VisaExperts.com
      </p>
      <a
        href={href}
        {...REFERRAL_LINK_PROPS}
        className="group block overflow-hidden rounded-xl border border-line-300 shadow-raised transition-shadow hover:shadow-lg focus-visible:outline-offset-4"
        data-testid="hero-ad-image-link"
      >
        <picture>
          <source
            type="image/webp"
            srcSet="/ads/f1visaexperts-banner-800.webp 800w, /ads/f1visaexperts-banner-1600.webp 1600w"
            sizes="(min-width: 80rem) 74rem, 100vw"
          />
          <img
            src="/ads/f1visaexperts-banner-1600.jpg"
            width={1600}
            height={589}
            decoding="async"
            className="block h-auto w-full transition-transform duration-300 group-hover:scale-[1.01] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            alt="F1VisaExperts.com: Study in the USA. Your AI-powered admissions and F-1 visa companion: university comparison, scholarship finder, SOP and LOR assistance, document review, DS-160 guidance and visa interview preparation. Start your journey for free."
          />
        </picture>
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-500">
          Independent service. Not affiliated with any government agency. No outcome is guaranteed.
        </p>
        <a
          href={href}
          {...REFERRAL_LINK_PROPS}
          className="btn w-full shrink-0 border border-navy-800 bg-white text-navy-800 hover:bg-navy-800 hover:text-white sm:w-auto"
        >
          Visit F1VisaExperts
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
    </aside>
  );
}
