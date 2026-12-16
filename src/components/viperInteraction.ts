import idleClip from "../assets/viper-idle.webp";
import exitClip from "../assets/viper-exit.webp";
import type { mountViper } from "./viperScene";

type Player = NonNullable<ReturnType<typeof mountViper>>;
const scrollThreshold = 12;

// Browsers without WebGL play frames baked from the same rig and camera.
// Only these browsers request the clips. Give each exit a fresh timeline
// without transferring the file again on replay.
function film(img: HTMLImageElement, complete: () => void, failed: () => void): Player {
  const poster = img.src;
  const events = new AbortController();
  let playing = false;
  let timer = 0;
  let url = "";
  let exit: Blob | undefined;
  const download = fetch(exitClip, { signal: events.signal }).then(async response => {
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw Error();
    exit = await response.blob();
    if (playing) start();
  });
  download.catch(() => { if (!events.signal.aborted) failed(); });

  function start() {
    if (!exit) return;
    url = URL.createObjectURL(exit);
    img.src = url;
    img.onload = () => {
      timer = window.setTimeout(complete, 1150);
    };
  }

  function stop() {
    clearTimeout(timer);
    img.onload = null;
    playing = false;
    if (url) URL.revokeObjectURL(url);
    url = "";
  }

  img.addEventListener("error", failed, { signal: events.signal });
  return {
    show(visible) {
      if (visible && playing) return;
      stop();
      img.src = visible ? idleClip : poster;
    },
    play() {
      playing = true;
      start();
    },
    reset() {
      stop();
      img.src = idleClip;
    },
    dispose() {
      events.abort();
      stop();
      img.src = poster;
    },
  };
}

export function connectViper(canvas: HTMLCanvasElement, button: HTMLButtonElement) {
  const frame = canvas.parentElement!;
  const poster = frame.querySelector("img")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const manualOnly = () => motion.matches || connection?.saveData;
  const events = new AbortController();
  const { signal } = events;
  let visible = false;
  let controller: AbortController | undefined;
  let player: Player | undefined;
  let departing = false;
  let finished = false;
  let leftTop = false;
  let origin = Math.max(0, scrollY);
  let reveal: Animation | undefined;

  function stop() {
    controller?.abort();
    controller = undefined;
    player?.dispose();
    player = undefined;
  }

  function reset() {
    reveal?.cancel();
    departing = finished = leftTop = false;
    origin = Math.max(0, scrollY);
    if (manualOnly()) stop();
    else if (visible) player?.reset();
    button.hidden = !visible;
  }

  function restoreAtTop() {
    if (!finished || !leftTop || scrollY > 2) return;
    reset();
    // Animating the container would trap the button underneath the title.
    const art = canvas.dataset.ready ? canvas : poster;
    if (!motion.matches) reveal = art.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: "ease-out" });
  }

  function complete() {
    finished = true;
    restoreAtTop();
  }

  function attach(next: Player) {
    player = next;
    if (departing) player.play();
    player.show(visible);
  }

  async function load() {
    if (controller || !visible || (manualOnly() && !departing)) return;
    controller = new AbortController();
    const { signal } = controller;
    function fallback() {
      if (signal.aborted) return;
      player?.dispose();
      attach(film(poster, complete, () => {
        stop();
        button.hidden = true;
      }));
    }
    try {
      const gl = "ResizeObserver" in window &&
        canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
      if (!gl) return fallback();
      const { mountViper, loadViper } = await import("./viperScene");
      if (signal.aborted) return;
      const assets = await loadViper(signal);
      if (signal.aborted) return;
      const scene = mountViper(canvas, gl, assets, complete, fallback);
      if (scene) attach(scene);
      else fallback();
    } catch {
      fallback();
    }
  }

  function play() {
    if (departing || !visible) return;
    reveal?.cancel();
    departing = true;
    leftTop = scrollY >= scrollThreshold;
    button.hidden = true;
    // Remember an early scroll or tap while the lazy scene is loading.
    if (player) player.play();
    else void load();
  }

  // Measure actual page travel, including touch and keyboard scrolling.
  // Ignore bounce, upward entry from projects and small trackpad noise.
  // Scroll never drives the pose clock or takes control of the page.
  window.addEventListener("scroll", () => {
    if (!visible) return;
    const top = Math.max(0, scrollY);
    origin = Math.min(origin, top);
    if (departing) {
      if (top >= scrollThreshold) leftTop = true;
      restoreAtTop();
    } else if (!manualOnly() && top - origin >= scrollThreshold) play();
  }, { signal, passive: true });

  let startX = 0, startY = 0, dragged = false;
  button.addEventListener("pointerdown", event => {
    startX = event.clientX;
    startY = event.clientY;
    dragged = false;
  }, { signal });
  button.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" && Math.hypot(event.clientX - startX, event.clientY - startY) > 10) {
      dragged = true;
    }
  }, { signal });
  button.addEventListener("pointercancel", () => { dragged = true; }, { signal });
  button.addEventListener("click", event => {
    if (departing || (event.detail && dragged)) return;
    if (button.matches(":focus-visible") || event.detail === 0) {
      frame.closest("section")?.querySelector<HTMLButtonElement>(".view-projects")?.focus({ preventScroll: true });
    }
    play();
  }, { signal });

  function show(value: boolean) {
    visible = value;
    if (!value) {
      player?.show(false);
      reset();
      return;
    }
    origin = Math.max(0, scrollY);
    button.hidden = false;
    if (player) player.show(true);
    else void load();
  }

  const observer = typeof IntersectionObserver === "undefined" ? null :
    new IntersectionObserver(([entry]) => show(entry.isIntersecting));
  if (observer) observer.observe(frame);
  else show(true);
  motion.addEventListener("change", () => {
    stop();
    reset();
    void load();
  }, { signal });
  return () => {
    reveal?.cancel();
    events.abort();
    observer?.disconnect();
    stop();
    button.hidden = true;
  };
}
