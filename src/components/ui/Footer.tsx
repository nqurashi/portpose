import Link from 'next/link';
import { NAV_FOOTER, NAV_MAIN, SITE } from '@/lib/site';
import { Wordmark } from './Wordmark';
import { ContactDetails } from './ContactDetails';
import pkg from '../../../package.json';

export function Footer() {
  return (
    <footer className="on-navy mt-16 border-t border-navy-700 bg-navy-900 text-white">
      <div className="container-page grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div className="space-y-3">
          <Wordmark inverse />
          <p className="max-w-sm text-sm text-white/80">
            Free photo file preparation in your browser. PortPose is an independent service and is not
            affiliated with the U.S. Department of State or any government agency.
          </p>
        </div>
        <nav aria-label="Tool">
          <h2 className="mb-2 text-sm font-semibold text-white">Tool</h2>
          <ul className="space-y-1">
            {NAV_MAIN.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-9 items-center text-sm text-white/80 hover:text-white hover:underline"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Company">
          <h2 className="mb-2 text-sm font-semibold text-white">PortPose</h2>
          <ul className="space-y-1">
            {NAV_FOOTER.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-9 items-center text-sm text-white/80 hover:text-white hover:underline"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h2 className="mb-2 text-sm font-semibold text-white">Contact</h2>
          <ContactDetails inverse />
        </div>
      </div>
      <div className="border-t border-white/15">
        <p className="container-page py-4 text-xs text-white/75">
          © {new Date().getFullYear()} {SITE.name}. Version {pkg.version}. Photo rules last checked{' '}
          {SITE.lastRulesCheck}. Always confirm current requirements with the official source.
        </p>
      </div>
    </footer>
  );
}
