import { useEffect, useRef } from "react";
import { ArrowUpRight, GalleryHorizontal } from "lucide-react";
import { projects } from "../data";
import { projectCover } from "../projectCovers";
import ProjectDetails from "./ProjectDetails";
import "./projects.css";

export default function ProjectGrid({ onOpenProject }: { onOpenProject: (index: number) => void }) {
  const grid = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!grid.current || !("IntersectionObserver" in window)) return;

    // Observe the stationary tiles, independent of the animated clipping region.
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.15) entry.target.classList.add("revealed");
        else if (!entry.isIntersecting) entry.target.classList.remove("revealed");
      }
    }, { threshold: [0, 0.15] });
    const list = grid.current;
    list.classList.add("observed");
    Array.from(list.children).forEach((tile) => observer.observe(tile));
    return () => {
      observer.disconnect();
      list.classList.remove("observed");
    };
  }, []);

  return (
    <section id="projects" aria-labelledby="projects-heading" className="py-16 md:py-24 xl:py-32">
      <div className="mb-9 flex flex-wrap items-center justify-between gap-6 md:mb-16">
        <h2 id="projects-heading" className="display-title">
          Selected projects<sup className="relative top-0 ml-2 align-top text-base font-normal tracking-normal text-accent sm:ml-3 sm:text-xl">
            ({String(projects.length).padStart(2, "0")})
          </sup>
        </h2>
        <button
          type="button"
          onClick={() => onOpenProject(0)}
          aria-haspopup="dialog"
          className="pill"
        >
          <GalleryHorizontal aria-hidden="true" className="size-4" />
          Open carousel
        </button>
      </div>
      <ul ref={grid} className="project-grid">
        {projects.map((project, index) => (
          <li key={project.title}>
            {/* Native disclosure keeps the full project accessible before hydration and without JS. */}
            <details>
              <summary
                aria-haspopup="dialog"
                onClick={(event) => {
                  if (event.currentTarget.parentElement?.hasAttribute("open")) return;
                  if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;
                  event.preventDefault();
                  onOpenProject(index);
                }}
                className="group block cursor-pointer list-none"
              >
                <span className="project-window block aspect-square overflow-hidden bg-surface">
                  <img src={projectCover(project.cover)} alt="" width="508" height="508" loading="lazy" decoding="async"
                    className="size-full object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-[1.04]" />
                </span>
                <span className="mt-4 flex items-start justify-between gap-2">
                  <span>
                    <span className="block text-xl font-semibold leading-tight tracking-tight lg:text-2xl">{project.title}</span>
                    <span className="mt-1 block text-sm text-muted">{project.category}</span>
                  </span>
                  <ArrowUpRight aria-hidden="true" className="mt-1 size-5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5" />
                </span>
              </summary>
              <ProjectDetails project={project} />
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
