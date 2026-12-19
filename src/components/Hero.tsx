import { ArrowUpRight, ChevronDown } from "lucide-react";
import { profile } from "../data";

// The two sets of graduations use a single circle each.
function Instrument() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="hero-landscape" />
      <svg className="hero-dial" viewBox="-400 -400 800 800" fill="none" stroke="currentColor">
        <circle r="381" strokeWidth=".65" />
        <circle r="356" strokeWidth=".7" />
        <circle r="351" strokeWidth="8" pathLength="360" strokeDasharray=".11 1.89" />
        <circle r="344" strokeWidth="20" pathLength="360" strokeDasharray=".16 14.84" />
        <circle r="313" strokeWidth=".65" />
        <g fill="currentColor" stroke="none">
          <circle cy="-381" r="3.5" />
          <circle cx="381" r="3.5" />
          <circle cy="381" r="3.5" />
          <circle cx="-381" r="3.5" />
        </g>
      </svg>
    </div>
  );
}

export default function Hero({ onViewProjects }: { onViewProjects: () => void }) {
  return (
    <section id="top" className="hero" aria-labelledby="name">
      <div className="hero-stage">
        <Instrument />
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
