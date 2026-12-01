import { PageHeader } from './PageHeader';

export function ProsePage({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} intro={intro} />
      <div className="container-page py-10">
        <div className="prose-page">{children}</div>
      </div>
    </>
  );
}

export function PlaceholderNote({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="rounded-md border border-attn-fg/30 bg-attn-bg px-3 py-2 text-sm text-attn-fg"
      data-placeholder="owner"
    >
      {children}
    </p>
  );
}
