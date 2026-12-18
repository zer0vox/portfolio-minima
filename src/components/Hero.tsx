import { useEffect, useRef } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { profile } from "../data";
import poster from "../assets/metal-viper.webp";
import { connectViper } from "./viperInteraction";

function MetalViper() {
  const surface = useRef<HTMLCanvasElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // The poster is the first pose. Don't compete with the video decoder
    // for GPU time or bandwidth before the interactive hero is revealed.
    let disconnect: (() => void) | undefined;
    const connect = () => {
      if (surface.current && trigger.current) disconnect = connectViper(surface.current, trigger.current);
    };
    if (document.documentElement.hasAttribute("data-intro")) {
      window.addEventListener("introend", connect, { once: true });
    } else connect();
    return () => {
      window.removeEventListener("introend", connect);
      disconnect?.();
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
