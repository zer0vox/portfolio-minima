import type { ReactNode } from "react";

type Props = { id: string; label: string; children: ReactNode };

export default function Section({ id, label, children }: Props) {
  return (
    <section id={id} className="chapter">
      <h2>{label}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function Chips({ items }: { items: string[] }) {
  return (
    <ul className="mt-5 flex flex-wrap gap-2">
      {items.map((s) => (
        <li key={s} className="rounded-full border border-line px-3 py-1.5 text-xs text-fg/80">
          {s}
        </li>
      ))}
    </ul>
  );
}
