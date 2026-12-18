import { ArrowUpRight } from "lucide-react";
import type { Project } from "../data";

export default function ProjectDetails({ project }: { project: Project }) {
  return (
    <>
      <p className="mt-3 text-lg leading-snug text-fg/80">{project.at}</p>
      <ul className="mt-6 list-disc space-y-2 pl-4 text-sm leading-relaxed text-fg/75 marker:text-accent lg:text-base">
        {project.points.map((point) => <li key={point}>{point}</li>)}
      </ul>
      <p className="mt-6 max-w-[62ch] border-t border-line pt-4 text-sm leading-relaxed text-muted">
        <span className="sr-only">Built with </span>{project.stack.join(", ")}
      </p>
      {project.link && (
        <a href={project.link.href} target="_blank" rel="noreferrer" className="text-link mt-6">
          {project.link.label}
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </a>
      )}
    </>
  );
}
