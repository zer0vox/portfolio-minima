import { useEffect, useRef } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { profile } from "../data";
import poster from "../assets/metal-viper.webp";

function MetalViper() {
  const surface = useRef<HTMLCanvasElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const canvas = surface.current;
    const button = trigger.current;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!canvas || !button || connection?.saveData ||
        !("IntersectionObserver" in window) || !("ResizeObserver" in window) || !("WebGL2RenderingContext" in window)) return;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let controller: AbortController | undefined;
    let dispose: (() => void) | undefined;
    let requested = false;

    function stop() {
      controller?.abort();
      controller = undefined;
      dispose?.();
      dispose = undefined;
    }
    const start = async () => {
      if (motion.matches) return stop();
      if (!requested || controller) return;
      controller = new AbortController();
      const { signal } = controller;
      try {
        const { mountViper, loadViper } = await import("./viperScene");
        if (signal.aborted) return;
        const assets = await loadViper(signal);
        if (signal.aborted) return;
        dispose = mountViper(canvas, button, assets, stop);
        if (!dispose) stop();
      } catch {
        if (!signal.aborted) stop();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      requested = true;
      observer.disconnect();
      void start();
    });
    observer.observe(canvas);
    motion.addEventListener("change", start);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", start);
      stop();
    };
  }, []);

  return (
    <div className="viper">
      <canvas ref={surface} aria-hidden="true" />
      <img src={poster} alt="A coiled silver horned viper, my Metal Snake zodiac sign" width="1152" height="864" />
      <button ref={trigger} type="button" hidden aria-label="Let the viper slip away" />
    </div>
  );
}

export default function Hero({ onViewProjects }: { onViewProjects: () => void }) {
  return (
    <section id="top" className="hero" aria-labelledby="name">
      <div className="hero-stage">
        <MetalViper />
        <h1 id="name">
          <span>{profile.firstName}</span>{" "}
          <span>{profile.lastName}</span>
        </h1>
        <div className="hero-foot">
          <p>{profile.headline}</p>
          <button type="button" className="view-projects" aria-haspopup="dialog" onClick={onViewProjects}>
            View projects <ArrowUpRight size={21} aria-hidden="true" />
          </button>
          <a href="#projects" className="scroll-link" aria-label="Scroll to projects">
            <ChevronDown size={28} strokeWidth={1.6} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
