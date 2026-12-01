import Link from 'next/link';

export const metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-start py-20">
      <p className="text-sm font-semibold text-brand-700">404</p>
      <h1 className="mt-2 text-2xl font-bold text-ink-900">Page not found</h1>
      <p className="mt-2 text-ink-600">The page you were looking for does not exist.</p>
      <div className="mt-6 flex gap-3">
        <Link href="/" className="btn btn-primary">
          Go home
        </Link>
        <Link href="/create/" className="btn btn-secondary">
          Create photo
        </Link>
      </div>
    </div>
  );
}
