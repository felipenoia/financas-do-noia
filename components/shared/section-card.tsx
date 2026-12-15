import { useId, type ReactNode } from "react";

type SectionCardProps = { title: string; description?: string; children: ReactNode };

export function SectionCard({ title, description, children }: SectionCardProps) {
  // O título nomeia a seção, para leitores de tela navegarem por ela.
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="rounded-2xl border bg-card p-5 md:p-6">
      <h2 id={titleId} className="text-base font-semibold">
        {title}
      </h2>
      {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}
