import Lenis from "lenis";
import { gsap } from "gsap";

export function startMotion() {
  const stage = document.querySelector<HTMLElement>(".hero-stage")!;
  const landscape = stage.querySelector<HTMLElement>(".hero-landscape")!;
  const dial = stage.querySelector<SVGSVGElement>(".hero-dial")!;
  const lenis = new Lenis({
    autoRaf: true,
    autoToggle: true,
    smoothWheel: true,
    lerp: .095,
    syncTouch: true,
    syncTouchLerp: .085,
    prevent: node => node.tagName === "TEXTAREA" || node.tagName === "SELECT",
  });

  // Only the painted layers move. The name, links and real scroll position
  // remain in normal page coordinates on wheel, touch and keyboard input.
  const drift = gsap.timeline({ paused: true, defaults: { ease: "none", duration: 1 } });
  drift.to(landscape, { yPercent: 17, scale: 1.085 }, 0)
    .to(dial, { rotation: 78, yPercent: 22, scale: 1.22, opacity: 0 }, 0);
  let height = stage.offsetHeight;
  function paint() {
    drift.progress(Math.min(1, Math.max(0, lenis.scroll / height)));
  }
  const resize = new ResizeObserver(() => {
    height = stage.offsetHeight;
    paint();
  });
  resize.observe(stage);
  lenis.on("scroll", paint);
  paint();

  const pan = gsap.quickTo(landscape, "xPercent", { duration: .95, ease: "power3.out" });
  function follow(event: PointerEvent) {
    if (event.pointerType === "mouse") pan((.5 - event.clientX / innerWidth) * 2.7);
  }
  const reset = () => pan(0);
  stage.addEventListener("pointermove", follow);
  stage.addEventListener("pointerleave", reset);

  function navigate(event: MouseEvent) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || link.target || link.hasAttribute("download")) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    // Keep the keyboard reading position in sync even when the menu closes.
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    lenis.scrollTo(target, { duration: 1.18, easing: t => 1 - (1 - t) ** 4 });
  }
  document.addEventListener("click", navigate);
  return () => {
    document.removeEventListener("click", navigate);
    stage.removeEventListener("pointermove", follow);
    stage.removeEventListener("pointerleave", reset);
    resize.disconnect();
    pan.tween.revert();
    drift.revert();
    lenis.destroy();
  };
}
