/**
 * Owner-supplied PortPose mark (teal P, Dec 2 2026), cut out of the supplied artwork
 * with real transparency and self-hosted in public/brand. Decorative: the wordmark
 * text next to it carries the name.
 */
export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized asset
    <img
      src="/brand/portpose-mark-64.png"
      srcSet="/brand/portpose-mark-64.png 1x, /brand/portpose-mark-128.png 2x"
      width={36}
      height={36}
      alt=""
      aria-hidden="true"
      decoding="async"
      className={`${className} shrink-0 scale-125`}
    />
  );
}

/** `inverse` renders the name in white for dark backgrounds. */
export function Wordmark({ className = '', inverse = false }: { className?: string; inverse?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className={`text-[1.25rem] font-bold tracking-tight ${inverse ? 'text-white' : 'text-ink-900'}`}>
        PortPose
      </span>
    </span>
  );
}
