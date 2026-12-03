import { PageHeader } from '@/components/ui/PageHeader';
import { pageMeta } from '@/lib/seo';
import { FAQS } from '@/content/faqs';

export const metadata = pageMeta({
  title: 'Frequently asked questions',
  description:
    'Answers about PortPose: supported files, free use, privacy, downloads on phones, white background copies and what the automated checks can and cannot tell you.',
  path: '/faq/',
});

export default function FaqPage() {
  return (
    <>
      <PageHeader title="Frequently asked questions" />
      <div className="container-page py-10">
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
            </details>
          ))}
        </div>
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: FAQS.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: { '@type': 'Answer', text: f.a },
            })),
            // Escape "<" so text can never close the script element early.
          }).replace(/</g, '\\u003c'),
        }}
      />
    </>
  );
}
