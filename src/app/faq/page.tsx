import Link from 'next/link';
import { JsonLd } from '@/components/ui/JsonLd';
import { PageHeader } from '@/components/ui/PageHeader';
import { pageMeta } from '@/lib/seo';
import { FAQS } from '@/content/faqs';

export const metadata = pageMeta({
  title: 'U.S. passport and visa photo FAQ',
  description:
    'Find out which photo to use for a DS-160 or a printed passport application, how to take a photo on your phone and what to fix if your download is locked.',
  path: '/faq/',
});

export default function FaqPage() {
  return (
    <>
      <PageHeader title="U.S. passport and visa photo FAQ" />
      <div className="container-page py-10">
        <nav aria-label="Photo requirements by application" className="mb-6 flex flex-wrap gap-3">
          <Link href="/photo-sizes/us-passport/" className="btn btn-secondary">
            U.S. passport print requirements
          </Link>
          <Link href="/photo-sizes/us-visa/" className="btn btn-secondary">
            DS-160 visa photo requirements
          </Link>
        </nav>
        <div className="max-w-3xl divide-y divide-line-200 rounded-xl border border-line-200 bg-surface">
          {FAQS.map((f) => (
            <details key={f.q} className="group px-5 py-1 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold text-ink-900">
                <h2 className="text-base">{f.q}</h2>
                <span
                  aria-hidden="true"
                  className="text-xl text-ink-500 transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="pb-4 text-[0.9375rem] text-ink-700">{f.a}</p>
              {f.source && (
                <p className="pb-4 text-sm">
                  <a href={f.source.href} className="text-brand-600 underline underline-offset-2">
                    {f.source.label}
                  </a>
                </p>
              )}
            </details>
          ))}
        </div>
      </div>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQS.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        }}
      />
    </>
  );
}
