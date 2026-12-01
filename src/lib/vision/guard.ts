'use client';
/**
 * Same-origin network guard. PortPose never needs to contact another origin from script,
 * so any cross-origin fetch or beacon is refused. This disables third-party telemetry in
 * bundled libraries (MediaPipe posts usage metrics to a Google endpoint by default) in
 * addition to the CSP `connect-src 'self'` header. Installed before any model loads.
 */
let installed = false;

export function isSameOrigin(input: string, origin: string): boolean {
  try {
    const u = new URL(input, origin);
    return u.origin === origin || u.protocol === 'blob:' || u.protocol === 'data:';
  } catch {
    return false;
  }
}

export function installNetworkGuard() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const origin = window.location.origin;
  const realFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!isSameOrigin(url, origin))
      return Promise.reject(new TypeError('Blocked by PortPose: cross-origin request'));
    return realFetch(input, init);
  };
  if (navigator.sendBeacon) {
    const realBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) =>
      isSameOrigin(String(url), origin) ? realBeacon(url, data) : false;
  }
}
