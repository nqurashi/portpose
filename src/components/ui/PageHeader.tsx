export function PageHeader({ title, intro, eyebrow }: { title: string; intro?: string; eyebrow?: string }) {
  return (
    <div className="border-b border-line-200 bg-gradient-to-b from-white to-canvas">
      <div className="container-page py-8 sm:py-12">
        {eyebrow && <p className="mb-2 text-sm font-semibold text-brand-700">{eyebrow}</p>}
        <h1 className="text-2xl font-bold text-ink-900 sm:text-[2rem] sm:leading-10">{title}</h1>
        {intro && <p className="mt-3 max-w-2xl text-[1.0625rem] text-ink-600">{intro}</p>}
      </div>
    </div>
  );
}
