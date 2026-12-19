import { useEffect, useState } from "react";
import { ThemeProvider } from "./theme";
import Header from "./components/Header";
import Hero from "./components/Hero";
import Content from "./components/Content";
import SiteFooter from "./components/SiteFooter";
import ProjectCarousel from "./components/ProjectCarousel";

export default function App() {
  const [projectIndex, setProjectIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ project: string }>();
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let cleanup: (() => void) | undefined;
    let disposed = false;
    const sync = async () => {
      if (motion.matches) {
        cleanup?.();
        cleanup = undefined;
      } else if (!document.documentElement.dataset.intro) {
        // Leave the decoder alone during the film. Native scrolling is also
        // the fallback if the optional animation chunk cannot be fetched.
        const module = await import("./motion").catch(() => null);
        if (!disposed && !motion.matches && module) cleanup ??= module.startMotion();
      }
    };
    void sync();
    motion.addEventListener("change", sync);
    window.addEventListener("introend", sync);
    return () => {
      disposed = true;
      cleanup?.();
      motion.removeEventListener("change", sync);
      window.removeEventListener("introend", sync);
    };
  }, []);
  const openProject = (index: number) => {
    if (typeof HTMLDialogElement === "undefined" || typeof HTMLDialogElement.prototype.showModal !== "function") {
      window.location.hash = "projects";
      return;
    }
    setProjectIndex(index);
  };

  return (
    <ThemeProvider>
      <a
        href="#projects"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:px-3 focus:py-2 focus:rounded focus:bg-fg focus:text-bg"
      >
        Skip to content
      </a>
      <Header />
      <Hero onViewProjects={() => openProject(0)} />
      <Content onOpenProject={openProject} />
      <SiteFooter feedback={feedback} />
      {projectIndex !== null && (
        <ProjectCarousel
          index={projectIndex}
          onSelect={setProjectIndex}
          onClose={() => setProjectIndex(null)}
          onFeedback={project => {
            setProjectIndex(null);
            setFeedback({ project });
          }}
        />
      )}
    </ThemeProvider>
  );
}
