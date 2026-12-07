import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PROFILES, framingGuidesPx, minBytesForRatio } from '@/lib/profiles';
import { pageMeta } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata = pageMeta({
  title: 'U.S. passport and visa photo sizes',
  description:
    'Compare the 2 x 2 inch U.S. passport print with a digital DS-160 visa photo. See PortPose’s output dimensions, file size limits and official photo requirements.',
  path: '/photo-sizes/',
});

const nf = new Intl.NumberFormat('en-US');

export default function PhotoSizesPage() {
  return (
    <>
      <PageHeader
        title="U.S. passport and visa photo sizes"
        intro="A paper U.S. passport application needs a 2 x 2 inch print. A DS-160 visa application asks for a square digital JPEG. Choose the guide for your application, or enter custom dimensions in the photo tool."
      />
      <div className="container-page py-10">
        <nav aria-label="Photo size guides" className="mb-6 flex flex-wrap gap-3">
          <Link href="/photo-sizes/us-passport/" className="btn btn-secondary">
            U.S. passport print guide
          </Link>
          <Link href="/photo-sizes/us-visa/" className="btn btn-secondary">
            DS-160 photo upload guide
          </Link>
        </nav>
        <div className="grid gap-6">
          {PROFILES.map((p) => {
            const g = framingGuidesPx(p);
            const minBytes = minBytesForRatio(
              p.output.widthPx,
              p.output.heightPx,
              p.output.maxCompressionRatio,
            );
            const rows: [string, string][] = [];
            if (p.id === 'custom' && p.customLimits) {
              rows.push([
                'Size',
                `${p.customLimits.minPx} to ${nf.format(p.customLimits.maxPx)} px per side, at most ${p.customLimits.maxPixels / 1e6} million pixels`,
              ]);
            } else {
              rows.push(['PortPose output size', `${p.output.widthPx} x ${p.output.heightPx} px`]);
            }
            rows.push(['File type', 'JPEG, 24-bit sRGB colour']);
            if (p.output.maxBytes)
              rows.push([
                'Largest file',
                `${nf.format(p.output.maxBytes)} bytes (PortPose's conservative ceiling)`,
              ]);
            if (minBytes)
              rows.push([
                'Smallest PortPose export',
                `${nf.format(minBytes)} bytes, calculated from this image’s dimensions and the ${p.output.maxCompressionRatio}:1 compression limit.`,
              ]);
            if (p.output.densityPpi)
              rows.push([
                'Density',
                `${p.output.densityPpi} ppi written in the file, for a 2 x 2 inch (50.8 mm) print. Your printer settings still control the final size.`,
              ]);
            if (g)
              rows.push([
                'Head height',
                `${p.framing?.headMinPct}% to ${p.framing?.headMaxPct}% of the image (${g.headMinPx} to ${g.headMaxPx} px), chin to top of head including hair`,
              ]);
            if (g) rows.push(['Eye line', `${g.eyeFromTopMinPx} to ${g.eyeFromTopMaxPx} px from the top`]);
            rows.push(['Background', p.background.note]);
            return (
              <section key={p.id} className="card p-5 sm:p-6" aria-labelledby={`h-${p.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 id={`h-${p.id}`} className="text-xl font-semibold text-ink-900">
                      {p.publicLabel}
                    </h2>
                    <p className="mt-1 text-sm text-ink-600">{p.scopeNotice}</p>
                  </div>
                  <Link href={`/create/?format=${p.id}`} className="btn btn-primary">
                    Use this format
                  </Link>
                </div>
                <dl className="mt-5 divide-y divide-line-200 border-y border-line-200">
                  {rows.map(([k, v]) => (
                    <div
                      key={k}
                      className="grid gap-1 py-3 md:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] md:gap-4"
                    >
                      <dt className="text-sm font-semibold text-ink-900">{k}</dt>
                      <dd className="tabular text-sm text-ink-700">{v}</dd>
                    </div>
                  ))}
                </dl>
                {p.sources.length > 0 && (
                  <div className="mt-4">
                    <h3 className="text-sm font-semibold text-ink-900">Official sources</h3>
                    <ul className="mt-2 space-y-1">
                      {p.sources.map((s) => (
                        <li key={s.ref}>
                          <a
                            href={s.url}
                            rel="noopener noreferrer"
                            target="_blank"
                            className="inline-flex items-center gap-1 text-sm text-brand-600 underline underline-offset-2 hover:text-brand-700"
                          >
                            {s.title}
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="sr-only">(opens in a new tab)</span>
                          </a>
                          <span className="ml-2 text-xs text-ink-500">checked {s.checkedOn}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="mt-4 text-xs text-ink-500">
                  Rule version {p.version}, last checked {p.verifiedOn}.
                </p>
              </section>
            );
          })}
        </div>
        <div className="prose-page mt-10">
          <h2>About background changes</h2>
          <p>
            For both U.S. formats PortPose keeps your original background. Cropping the outer image for
            framing is different from cutting the person out. If you need a white background for another
            purpose, the Custom format can make a separate copy with the background replaced by solid white.
            That copy is labelled as edited and has no government requirements applied.
          </p>
          <p>
            Rules change. PortPose last checked these sources on {SITE.lastRulesCheck}. Always confirm the
            current requirements with the official source before you apply.
          </p>
        </div>
      </div>
    </>
  );
}
