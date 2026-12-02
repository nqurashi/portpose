'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { NAV_MAIN } from '@/lib/site';
import { Wordmark } from './Wordmark';
import { ShareLinks } from './ShareLinks';

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // Escape closes the menu and returns focus to the toggle (the focused link unmounts).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname === href.replace(/\/$/, '');

  return (
    <>
      <div className="on-sky border-b border-white/40 bg-skyband">
        <ShareLinks className="container-page flex-wrap justify-center py-1.5 sm:justify-end" />
      </div>
      <header className="sticky top-0 z-40 border-b border-skyband-line bg-skyband text-navy-900 on-sky">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Link href="/" className="rounded-md" aria-label="PortPose home">
            <Wordmark />
          </Link>
          <nav aria-label="Main" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {NAV_MAIN.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive(item.href) ? 'page' : undefined}
                    className={`inline-flex min-h-11 items-center rounded-md px-3 text-[0.9375rem] font-medium transition-colors ${
                      isActive(item.href) ? 'bg-white/55 text-navy-900' : 'text-navy-900 hover:bg-white/35'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <button
            ref={toggleRef}
            type="button"
            className="btn -mr-2 px-3 text-navy-900 hover:bg-white/35 md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
            <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
          </button>
        </div>
        {open && (
          <nav
            id="mobile-nav"
            aria-label="Main"
            className="border-t border-skyband-line bg-skyband md:hidden"
          >
            <ul className="container-page flex flex-col py-2">
              {NAV_MAIN.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(item.href) ? 'page' : undefined}
                    className={`flex min-h-12 items-center rounded-md px-3 font-medium ${
                      isActive(item.href) ? 'bg-white/55 text-navy-900' : 'text-navy-900 hover:bg-white/35'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
    </>
  );
}
