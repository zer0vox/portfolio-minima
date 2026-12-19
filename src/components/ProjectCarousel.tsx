import { useLayoutEffect, useRef } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { projects } from "../data";
import { projectCover } from "../projectCovers";
import ProjectDetails from "./ProjectDetails";

type Props = {
  index: number;
  onSelect: (index: number) => void;
  onClose: () => void;
  onFeedback: (project: string) => void;
};

export default function ProjectCarousel({ index, onSelect, onClose, onFeedback }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const touch = useRef<React.Touch | null>(null);
  const project = projects[index];
  const step = (delta: number) => onSelect((index + delta + projects.length) % projects.length);

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    const opener = document.activeElement;
    modal.showModal();
    return () => {
      modal.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const area = content.current;
    if (!area) return;
    area.scrollTop = 0;
    touch.current = null;
  }, [index]);

  return (
    <dialog
      ref={dialog}
      data-lenis-prevent=""
      aria-label="Project carousel"
      onCancel={onClose}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          if (content.current?.contains(event.target as Node)) content.current.focus({ preventScroll: true });
          step(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}
      className="project-carousel fixed inset-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-bg text-fg"
    >
      <div className="mx-auto flex h-full max-w-7xl flex-col px-5 sm:px-10">
        <div className="flex shrink-0 items-center justify-between border-b border-line py-3 sm:py-5">
          <div className="eyebrow flex items-center gap-3">
            Projects
            <span className="ml-1 tabular-nums text-accent">
              {String(index + 1).padStart(2, "0")} / {String(projects.length).padStart(2, "0")}
            </span>
          </div>
          <button type="button" aria-label="Close project carousel" onClick={onClose}
            className="flex min-h-11 cursor-pointer items-center gap-2 text-sm hover:text-accent">
            Close <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div
          ref={content}
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label="Selected projects"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] focus-visible:-outline-offset-2"
          onTouchStart={({ touches }) => { touch.current = touches.length === 1 ? touches[0] : null; }}
          onTouchCancel={() => { touch.current = null; }}
          onTouchEnd={({ changedTouches }) => {
            if (!touch.current) return;
            const dx = changedTouches[0].clientX - touch.current.clientX;
            const dy = changedTouches[0].clientY - touch.current.clientY;
            touch.current = null;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
          }}
        >
          <article key={index} className="revealed grid min-h-full content-center items-center gap-7 py-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] md:gap-[5vw] md:py-10">
            <div className="project-window mx-auto aspect-square w-full max-w-[min(508px,42dvh)] md:max-w-[min(508px,65dvh)]">
              <img src={projectCover(project.cover)} alt="" width="508" height="508" className="size-full" />
            </div>
            <div className="min-w-0 pr-1 [overflow-wrap:anywhere]">
              <h2 className="text-4xl font-semibold leading-none tracking-tight text-balance lg:text-5xl xl:text-6xl">
                {project.title}
              </h2>
              <ProjectDetails project={project} />
              <button type="button" className={`text-link mt-6 ${project.link ? "ml-6" : ""}`}
                onClick={() => onFeedback(project.title)}>Leave feedback</button>
            </div>
          </article>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line py-4 sm:py-5">
          <button type="button" className="carousel-arrow" aria-label="Previous project" onClick={() => step(-1)}>
            <ArrowLeft aria-hidden="true" className="size-5" />
          </button>
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            {projects.map((item, i) => (
              <button
                key={item.title}
                type="button"
                aria-label={item.title}
                aria-current={i === index ? "true" : undefined}
                onClick={() => onSelect(i)}
                className="min-h-11 min-w-0 w-10 cursor-pointer sm:w-14"
              >
                <img src={projectCover(item.cover)} alt="" width="56" height="56" decoding="async"
                  className={i === index ? "border-2 border-accent" : "opacity-55 transition-opacity hover:opacity-100"} />
              </button>
            ))}
          </div>
          <button type="button" className="carousel-arrow" aria-label="Next project" onClick={() => step(1)}>
            <ArrowRight aria-hidden="true" className="size-5" />
          </button>
        </div>
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {project.title}, project {index + 1} of {projects.length}
        </span>
      </div>
    </dialog>
  );
}
