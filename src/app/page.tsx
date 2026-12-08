import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Crop,
  Download,
  ImageUp,
  LayoutList,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { F1Banner } from '@/components/home/F1Banner';
import { FormatCards } from '@/components/home/FormatCards';
import { PhotosProcessed } from '@/components/home/PhotosProcessed';
import { pageMeta } from '@/lib/seo';
import { JsonLd } from '@/components/ui/JsonLd';
import { SITE } from '@/lib/site';

export const metadata = {
  ...pageMeta({
    title: `${SITE.name}: free U.S. passport and visa photo files`,
    description: SITE.description,
    path: '/',
  }),
  title: { absolute: `${SITE.name}: free U.S. passport and visa photo files` },
};

const STEPS = [
  {
    icon: LayoutList,
    title: 'Choose a format',
    text: 'U.S. visa, U.S. passport 2 x 2 in, or your own size.',
  },
  { icon: ImageUp, title: 'Add your photo', text: 'Pick a JPEG or PNG, or take one with your camera.' },
  { icon: Crop, title: 'Adjust the framing', text: 'Head and eye guides help you position and straighten.' },
  { icon: Download, title: 'Check and download', text: 'See exact file checks, then save your JPEG.' },
];

const TRUST = [
  { icon: Lock, text: 'Your photo never leaves this device' },
  { icon: BadgeCheck, text: 'Free. No sign-up, no watermark' },
  { icon: ShieldCheck, text: 'Exact size and file checks' },
];

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Organization',
              '@id': `${SITE.url}/#organization`,
              name: SITE.operator.name,
              url: SITE.url,
              logo: `${SITE.url}/icon-192.png`,
            },
            {
              '@type': 'WebSite',
              '@id': `${SITE.url}/#website`,
              name: SITE.name,
              url: `${SITE.url}/`,
              publisher: { '@id': `${SITE.url}/#organization` },
            },
          ],
        }}
      />
      <section className="border-b border-line-200 bg-gradient-to-b from-white to-canvas">
        <div className="container-page grid gap-8 py-8 sm:py-12 lg:grid-cols-[1.25fr_1fr] lg:items-center lg:gap-12 lg:py-16">
          <div>
            <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[0.8125rem] font-semibold text-brand-700">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Free photo file tool
            </p>
            <h1 className="text-[1.75rem] font-bold leading-[2.125rem] text-ink-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[3.25rem]">
              U.S. passport and visa photo files, made in your browser
            </h1>
            <p className="mt-4 max-w-xl text-[1.0625rem] text-ink-600">
              Crop your photo to the right size, check the file, and download a JPEG. Everything runs on your
              phone or computer. Nothing is uploaded.
            </p>
            <div className="mt-6 flex flex-col gap-3 xs:flex-row xs:flex-wrap">
              <Link
                href="/create/"
                className="btn btn-primary min-h-12 px-6 text-base"
                data-testid="hero-cta"
              >
                Create photo
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/photo-sizes/" className="btn btn-secondary min-h-12 px-6 text-base">
                See photo sizes
              </Link>
            </div>
            <PhotosProcessed />
            <ul className="mt-6 grid gap-2 text-sm text-ink-700 sm:grid-cols-3 sm:gap-3">
              {TRUST.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0 text-accent-700" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <F1Banner />
        </div>
      </section>

      <section className="container-page py-12 sm:py-16" aria-labelledby="formats-heading">
        <div className="mb-6 max-w-2xl">
          <h2 id="formats-heading" className="text-2xl font-bold text-ink-900">
            Choose your format
          </h2>
          <p className="mt-2 text-ink-600">
            For a paper passport application, see the{' '}
            <Link href="/photo-sizes/us-passport/" className="text-brand-700 underline">
              2 × 2 inch passport photo guide
            </Link>
            . For a digital visa application, check the{' '}
            <Link href="/photo-sizes/us-visa/" className="text-brand-700 underline">
              DS-160 photo requirements
            </Link>
            .
          </p>
        </div>
        <FormatCards />
      </section>

      <section className="border-y border-line-200 bg-surface" aria-labelledby="how-heading">
        <div className="container-page py-12 sm:py-16">
          <h2 id="how-heading" className="text-2xl font-bold text-ink-900">
            How it works
          </h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative rounded-lg border border-line-200 bg-canvas p-5">
                <span className="mb-3 flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                    {i + 1}
                  </span>
                  <Icon className="h-5 w-5 text-brand-700" aria-hidden="true" />
                </span>
                <h3 className="font-semibold text-ink-900">{title}</h3>
                <p className="mt-1 text-sm text-ink-600">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        className="container-page grid gap-6 py-12 sm:py-16 md:grid-cols-2"
        aria-labelledby="privacy-heading"
      >
        <div>
          <h2 id="privacy-heading" className="text-2xl font-bold text-ink-900">
            Private by design
          </h2>
          <p className="mt-3 text-ink-600">
            PortPose has no upload server. Your photo is opened, framed and saved by your own browser. We do
            not store photos, face measurements or file names, and the site loads no ad networks, trackers or
            analytics.
          </p>
          <Link href="/privacy/" className="btn btn-ghost mt-3 -ml-3">
            Read the privacy notice
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900">What PortPose does not do</h3>
          <ul className="mt-3 space-y-2 text-sm text-ink-700">
            <li>It does not change your face, skin, lighting or clothing.</li>
            <li>It does not submit applications or print photos.</li>
            <li>It does not promise that an authority will accept your photo.</li>
            <li>It never adds a watermark or asks you to pay or click an ad.</li>
          </ul>
        </div>
      </section>
    </>
  );
}
