import { useEffect, useRef, useState } from "react";
import { Download, Menu, X } from "lucide-react";
import { menuItems, profile } from "../data";
import { useTheme } from "../theme";
import SignatureMark from "./SignatureMark";

const navigation = [{ label: "Home", href: "#top" }, ...menuItems];

export default function Header() {
  const { isDark, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [current, setCurrent] = useState("#top");
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const art = document.querySelector(".viper canvas");
    let pending = 0;
    const update = () => {
      pending = 0;
      const compact = window.scrollY > 64;
      // Do not animate the full-width header and its backdrop blur over a
      // Retina exit. Keep navigation usable and compact as soon as it ends.
      if (compact && art?.hasAttribute("data-slithering")) return;
      setScrolled(compact);
    };
    const onScroll = () => {
      if (!pending) pending = requestAnimationFrame(update);
    };
    const observer = new MutationObserver(onScroll);
    if (art) observer.observe(art, { attributes: true, attributeFilter: ["data-slithering"] });
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
      cancelAnimationFrame(pending);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };

    // Only measure section positions while the menu is visible.
    const update = () => {
      const atEnd = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
      for (let i = navigation.length - 1; i >= 0; i--) {
        const { href } = navigation[i];
        const section = document.getElementById(href.slice(1));
        if (section && (atEnd || section.getBoundingClientRect().top <= window.innerHeight * .4)) {
          setCurrent(href);
          return;
        }
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <header className="masthead" data-compact={scrolled}>
      <div className="masthead-inner">
        <div ref={menu} className="menu">
          <button ref={trigger} type="button" className="menu-trigger" onClick={() => setOpen(!open)}
            aria-controls="primary-nav" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X /> : <Menu />}
          </button>
          <nav id="primary-nav" aria-label="Main" hidden={!open}>
            {navigation.map(({ href, label }) => (
              <a key={href} href={href} aria-current={current === href ? "location" : undefined}
                onClick={() => setOpen(false)}>{label}</a>
            ))}
          </nav>
        </div>

        <a href="#top" className="signature" aria-label="Sumip Chaudhary, home">
          <SignatureMark aria-hidden="true" />
        </a>

        <div className="header-actions">
          <a className="cv-link" href={profile.cv} download={profile.cvFileName} aria-label="Download CV (PDF)">
            <Download size={14} strokeWidth={2.25} aria-hidden="true" /> CV
          </a>
          <button type="button" className="theme-toggle" role="switch" aria-checked={isDark}
            aria-label="Dark theme" onClick={toggle}>
            <span aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
