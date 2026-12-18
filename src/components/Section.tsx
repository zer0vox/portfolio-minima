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
