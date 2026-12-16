import { useEffect, useRef } from "react";
import { useTheme } from "../theme";
import { profile } from "../data";

// The wordmark is decorative. Keep its canvas out of the initial layout work.
export default function HalftoneFooter() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { isDark } = useTheme();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !("IntersectionObserver" in window) || !("ResizeObserver" in window)) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const ink = isDark ? "#ebede8" : "#172020";
    const accent = isDark ? "#c6ed46" : "#4d6500";
    let visible = false;
    let dirty = true;
    let frame = 0;
    let width = 0;
    let height = 0;
    let gap = 0;
    let dots = new Float32Array(0);
    let pointer: { x: number; y: number; time: number } | null = null;

    function layout(surface: HTMLCanvasElement, context: CanvasRenderingContext2D) {
      width = surface.clientWidth;
      height = surface.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      // One mask pixel per dot, rather than one per screen pixel.
      gap = Math.max(3, Math.min(7, width / 220));
      const mask = document.createElement("canvas");
      mask.width = Math.ceil(width / gap);
      mask.height = Math.ceil(height / gap);
      const paint = mask.getContext("2d");
      if (!paint) return;
      const family = '"PP Neue Montreal", Arial, sans-serif';
      paint.font = '600 100px ' + family;
      const size = 100 * mask.width / paint.measureText(profile.firstName).width;
      paint.font = '600 ' + size + 'px ' + family;
      paint.textBaseline = "alphabetic";
      paint.fillText(profile.firstName, 0, paint.measureText(profile.firstName).actualBoundingBoxAscent + 1);
      const pixels = paint.getImageData(0, 0, mask.width, mask.height).data;
      const positions: number[] = [];
      for (let i = 0; i < pixels.length; i += 4) {
        const coverage = pixels[i + 3] / 255;
        if (coverage > .08) positions.push(
          (i / 4 % mask.width + .5) * gap,
          (Math.floor(i / 4 / mask.width) + .5) * gap,
          Math.sqrt(coverage) * gap * .43
        );
      }
      dots = new Float32Array(positions);
      dirty = false;
    }

    function draw(now: number) {
      frame = 0;
      if (!canvas || !ctx || !visible) return;
      if (dirty) layout(canvas, ctx);
      ctx.clearRect(0, 0, width, height);
      const age = pointer ? (now - pointer.time) / 720 : 1;
      if (age >= 1 || motion.matches) pointer = null;
      ctx.fillStyle = ink;
      ctx.beginPath();
      const highlights = new Path2D();
      for (let i = 0; i < dots.length; i += 3) {
        let x = dots[i], y = dots[i + 1];
        const radius = dots[i + 2];
        let hot = false;
        if (pointer) {
          const dx = x - pointer.x, dy = y - pointer.y;
          const distance = Math.hypot(dx, dy) || 1;
          const wave = Math.max(0, 1 - Math.abs(distance - age * 240) / 65) * (1 - age);
          x += dx / distance * wave * 24;
          y += dy / distance * wave * 24;
          hot = wave > .1;
        }
        const path = hot ? highlights : ctx;
        path.moveTo(x + radius, y);
        path.arc(x, y, radius, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fill(highlights);
      if (pointer) schedule();
    }

    function schedule() {
      if (visible && !frame) frame = requestAnimationFrame(draw);
    }
    const invalidate = () => {
      dirty = true;
      schedule();
    };
    const ripple = (event: PointerEvent) => {
      if (motion.matches || !visible) return;
      pointer = { x: event.offsetX, y: event.offsetY, time: performance.now() };
      schedule();
    };
    const size = new ResizeObserver(invalidate);
    const inView = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule();
      else pointer = null;
    }, { rootMargin: "120px" });
    size.observe(canvas);
    inView.observe(canvas);
    document.fonts?.addEventListener("loadingdone", invalidate);
    canvas.addEventListener("pointermove", ripple, { passive: true });
    canvas.addEventListener("pointerdown", ripple, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      inView.disconnect();
      document.fonts?.removeEventListener("loadingdone", invalidate);
      canvas.removeEventListener("pointermove", ripple);
      canvas.removeEventListener("pointerdown", ripple);
    };
  }, [isDark]);

  return <canvas ref={ref} aria-hidden="true" className="block h-[16vw] w-full" />;
}
