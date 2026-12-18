import { useState } from "react";
import { ThemeProvider } from "./theme";
import Header from "./components/Header";
import Hero from "./components/Hero";
import Content from "./components/Content";
import SiteFooter from "./components/SiteFooter";
import ProjectCarousel from "./components/ProjectCarousel";

export default function App() {
  const [projectIndex, setProjectIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ project: string }>();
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
