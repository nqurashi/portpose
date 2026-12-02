import Link from 'next/link';
import { NAV_FOOTER, NAV_MAIN, SITE } from '@/lib/site';
import { Wordmark } from './Wordmark';
import pkg from '../../../package.json';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line-200 bg-surface">
      <div className="container-page grid gap-8 py-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Wordmark />
          <p className="max-w-sm text-sm text-ink-600">
            Free photo file preparation in your browser. PortPose is an independent service and is not
            affiliated with the U.S. Department of State or any government agency.
          </p>
        </div>
        <nav aria-label="Tool">
          <h2 className="mb-2 text-sm font-semibold text-ink-900">Tool</h2>
          <ul className="space-y-1">
            {NAV_MAIN.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-9 items-center text-sm text-ink-600 hover:text-brand-700"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Company">
          <h2 className="mb-2 text-sm font-semibold text-ink-900">PortPose</h2>
          <ul className="space-y-1">
            {NAV_FOOTER.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-9 items-center text-sm text-ink-600 hover:text-brand-700"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-line-200">
        <p className="container-page py-4 text-xs text-ink-500">
          © {new Date().getFullYear()} {SITE.name}. Version {pkg.version}. Photo rules last checked{' '}
          {SITE.lastRulesCheck}. Always confirm current requirements with the official source.
        </p>
      </div>
    </footer>
  );
}
