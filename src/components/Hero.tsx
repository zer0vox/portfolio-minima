import { ChevronDown } from "lucide-react";
import BlurText from "./BlurText";
import { profile } from "../data";

const ACCENT = "#C3E41D";
const nameClass =
  "font-bold text-[min(64px,14vw)] sm:text-[min(120px,24vh)] md:text-[min(170px,24vh)] lg:text-[min(210px,24vh)] leading-[0.95] sm:leading-[0.8] pb-[0.12em] tracking-tighter uppercase justify-center whitespace-nowrap";

export default function Hero() {
  return (
    <section id="top" className="relative min-h-screen flex flex-col pt-24 sm:pt-28">
      {/* Name: centred in the space left above the tagline, so the two can never overlap */}
      <div className="flex-1 flex items-center justify-center w-full px-4">
        <div className="text-center">
          <BlurText
            text={profile.firstName}
            delay={100}
            animateBy="letters"
            direction="top"
            className={nameClass}
            style={{ color: ACCENT, fontFamily: "var(--font-display)", fontWeight: 800 }}
          />
          <BlurText
            text={profile.lastName}
            delay={100}
            animateBy="letters"
            direction="top"
            className={nameClass}
            style={{ color: ACCENT, fontFamily: "var(--font-display)", fontWeight: 800 }}
          />
        </div>
      </div>

      {/* Tagline */}
      <div className="w-full px-6 pt-4 pb-20 sm:pb-24 md:pb-28 lg:pb-32 flex flex-col items-center gap-5 sm:gap-6">
        <div className="flex justify-center">
          <BlurText
            text={profile.tagline}
            delay={150}
            animateBy="words"
            direction="top"
            className="text-[15px] sm:text-[18px] md:text-[20px] lg:text-[22px] text-center text-muted"
            style={{ fontFamily: "var(--font-sans)" }}
          />
        </div>
      </div>

      {/* Scroll indicator */}
      <a
        href="#about"
        className="absolute bottom-8 md:bottom-10 left-1/2 -translate-x-1/2 text-muted hover:text-fg transition-colors duration-300"
        aria-label="Scroll to content"
      >
        <ChevronDown className="w-6 h-6 md:w-8 md:h-8 animate-bounce" />
      </a>
    </section>
  );
}
