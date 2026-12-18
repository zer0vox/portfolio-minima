import { ArrowUp, ArrowUpRight } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { menuItems, profile, socials } from "../data";
import HalftoneFooter from "./HalftoneFooter";

const ContactForm = lazy(() => import("./ContactForm").catch(() => ({
  default: () => <p role="alert">The form couldn’t load. You can still email me directly.</p>,
})));

export default function SiteFooter({ feedback }: { feedback?: { project: string } }) {
  const formArea = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return setVisible(true);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setVisible(true);
    }, { rootMargin: "400px" });
    observer.observe(formArea.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <footer id="contact" aria-labelledby="contact-title">
      <div className="shell border-t border-line">
        <div className="contact-inner">
          <div className="contact-address">
            <h2 id="contact-title" className="display-title">Contact</h2>
            <a href={`mailto:${profile.email}`} className="text-link mt-6 text-xl sm:text-2xl">
              {profile.email} <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
          <div className="contact-form-area" ref={formArea}>
            {(visible || feedback) && (
              <Suspense fallback={null}><ContactForm feedback={feedback} /></Suspense>
            )}
          </div>
          <nav aria-label="Social links" className="grid grid-cols-2 gap-x-8 gap-y-1 sm:gap-x-14">
            {socials.map(({ label, href }) => (
              <a key={href} href={href} target="_blank" rel="noreferrer me"
                className="flex min-h-11 items-center gap-2 transition-colors hover:text-accent">
                {label} <ArrowUpRight aria-hidden="true" size={15} />
              </a>
            ))}
            <a href={profile.cv} download={profile.cvFileName}
              className="flex min-h-11 items-center gap-2 transition-colors hover:text-accent">
              Download CV <ArrowUpRight aria-hidden="true" size={15} />
            </a>
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-5 border-t border-line py-5 text-sm text-muted">
          <span suppressHydrationWarning>© {new Date().getFullYear()} Sumip Chaudhary</span>
          <nav aria-label="Explore" className="hidden gap-6 lg:flex">
            {menuItems.slice(0, -1).map(({ href, label }) => (
              <a key={href} href={href} className="py-3 hover:text-fg">{label}</a>
            ))}
          </nav>
          <a href="#top" className="flex min-h-11 items-center gap-2 hover:text-fg">
            Back to top <ArrowUp size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
      <HalftoneFooter />
    </footer>
  );
}
