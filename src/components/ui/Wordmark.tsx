/** Original PortPose mark: a rounded frame with crop corners around a head-and-shoulders outline. */
export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#1F5FAE" />
      <path
        d="M8 12V8h4M20 8h4v4M24 20v4h-4M12 24H8v-4"
        fill="none"
        stroke="#fff"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="14" r="3.25" fill="#fff" />
      <path d="M10.5 22.5c.8-3 2.9-4.5 5.5-4.5s4.7 1.5 5.5 4.5" fill="#fff" />
    </svg>
  );
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className="text-[1.1875rem] font-bold tracking-tight">
        <span className="text-ink-900">Port</span>
        <span className="text-brand-600">Pose</span>
      </span>
    </span>
  );
}
