import landscapeFilm from "./assets/intro-desktop.mp4";
import portraitFilm from "./assets/intro-mobile.mp4";
import tabletPortrait from "./assets/intro-tablet-portrait.mp4";
import tabletLandscape from "./assets/intro-tablet-landscape.mp4";

// These are centered, native-pixel crops of the two camera gates. Select a
// crop only if cover would already discard every pixel outside that crop.
function selectFilm(aspect: number, portrait: boolean) {
  if (portrait) {
    return aspect >= 1080 / 1584
      ? { src: tabletPortrait, width: 1080, height: 1584, profile: "640029" }
      : { src: portraitFilm, width: 1080, height: 2400, profile: "640032" };
  }
  return aspect <= 1616 / 1080
    ? { src: tabletLandscape, width: 1616, height: 1080, profile: "640029" }
    : { src: landscapeFilm, width: 1920, height: 1080, profile: "640029" };
}

const frame = 1000 / 30;
const handoff = 240;

function smoothstep(start: number, end: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

// Lift the last encoded signature into the real header, accounting for object-fit: cover.
function revealHome(video: HTMLVideoElement, mark: SVGSVGElement, film: ReturnType<typeof selectFilm>) {
  const box = video.getBoundingClientRect();
  const target = mark.getBoundingClientRect();
  // All four cuts use the same short-edge scale as film/orrery.frag.
  const cover = Math.max(box.width / film.width, box.height / film.height);
  const width = 1080 * cover * (film.height > film.width ? .64 : .55);
  const x = box.left + box.width / 2 - (target.left + target.width / 2);
  const y = box.top + box.height / 2 - (target.top + target.height / 2);
  const scale = width / target.width;
  const accent = getComputedStyle(mark).color;
  const animations: Animation[] = [];
  // Use one clock even if WebKit promotes these layers on different frames.
  // The timeline still refers to the last paint if a long frame delayed
  // the cue. Start from the current clock and never lead the score.
  const start = performance.now() + Math.max(0, handoff * frame - video.currentTime * 1000);
  function animate(node: Element, frames: Keyframe[], from: number, to: number, easing = "linear") {
    const animation = node.animate(frames, {
      duration: (to - from) * frame, delay: (from - handoff) * frame, fill: "backwards", easing,
    });
    animation.startTime = start;
    animations.push(animation);
  }

  // Use the header path at full ink resolution without resizing the live
  // navbar or rasterizing a 40px texture and enlarging it for the screen.
  const ink = mark.cloneNode(true) as SVGSVGElement;
  ink.classList.add("intro-ink");
  Object.assign(ink.style, {
    width: width + "px",
    left: target.left + target.width / 2 + "px",
    top: target.top + target.height / 2 + "px",
    transform: `scale(${1 / scale})`,
    color: accent,
  });
  document.body.append(ink);
  const path: Keyframe[] = Array.from({ length: 24 }, (_, i) => {
    const lift = smoothstep(241, 263, handoff + i);
    const distance = (1 - lift) ** 2;
    return {
      transform: `translate(${x * distance}px,${y * distance}px) scale(${scale ** -lift})`,
    };
  });
  path[0].color = path[10].color = "#c3e41d";
  path[23].color = accent;
  animate(ink, path, 240, 263);
  document.querySelectorAll("#name span").forEach((line, i) => {
    animate(line, [
      { opacity: 0, transform: "translateY(.055em)" },
      { opacity: 1, transform: "translateY(0)" },
    ], 250 + i * 2, 263 + i * 2, "ease-in-out");
  });
  // Fade the whole painting, including the light paper, as one composite.
  animate(document.querySelector(".hero-art")!, [{ opacity: 0 }, { opacity: 1 }], 247, 270, "ease-out");
  for (const part of document.querySelectorAll(".menu, .header-actions, .hero-foot")) {
    animate(part, [{ opacity: 0 }, { opacity: 1 }], 260, 270, "ease-in-out");
  }
  return animations;
}

export function startIntro(root: HTMLElement) {
  const page = document.documentElement;
  if (page.dataset.intro !== "boot") return;
  const layer = document.getElementById("intro")!;
  const video = layer.querySelector("video")!;
  const pause = document.getElementById("intro-pause")!;
  const sound = document.getElementById("intro-sound")!;
  const portrait = matchMedia("(orientation: portrait)");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const film = selectFilm(page.clientWidth / page.clientHeight, portrait.matches);
  if (scrollY > 2 || !video.canPlayType(`video/mp4; codecs="avc1.${film.profile}, mp4a.40.2"`) || !layer.animate) {
    delete page.dataset.intro;
    return;
  }
  const events = new AbortController();
  const { signal } = events;
  let paused = false;
  let launched = false;
  let frameId: number | undefined;
  let cueFrame = 0;
  let watchdog = 0;
  let primeTimer = 0;
  let landingTimer = 0;
  let animations: Animation[] = [];

  function unlock() {
    if (!page.dataset.intro) return;
    delete page.dataset.intro;
    document.querySelector(".intro-ink")?.remove();
    root.inert = false;
    layer.hidden = true;
    window.dispatchEvent(new Event("introend"));
  }

  function finish() {
    if (signal.aborted) return;
    events.abort();
    clearTimeout(primeTimer);
    clearTimeout(landingTimer);
    clearTimeout(watchdog);
    if (frameId !== undefined) video.cancelVideoFrameCallback(frameId);
    cancelAnimationFrame(cueFrame);
    animations.forEach(animation => animation.cancel());
    video.pause();
    video.removeAttribute("src");
    video.load();
    unlock();
  }

  function completeLanding() {
    if (page.dataset.intro !== "landing") return;
    clearTimeout(landingTimer);
    // WebKit can defer animation.finished while compositing the first
    // high-DPI frame. Settle every layer together before enabling input.
    for (const animation of animations) animation.finish();
    clearTimeout(watchdog);
    watchdog = window.setTimeout(finish, 1600);
    unlock();
  }

  function land() {
    if (page.dataset.intro !== "playing" || paused || document.hidden) return;
    const mark = root.querySelector<SVGSVGElement>(".signature svg");
    if (!mark || !mark.clientWidth || !video.videoWidth) return finish();
    clearTimeout(watchdog);
    animations = revealHome(video, mark, film);
    page.dataset.intro = "landing";
    layer.inert = true;
    // The final cue lasts 30 frames. Keep the tail of the score playing
    // without leaving an inert page if the compositor is slow to report.
    watchdog = window.setTimeout(completeLanding, 1050);
    Promise.all(animations.map(animation => animation.finished)).then(() => {
      if (page.dataset.intro !== "landing") return;
      const remaining = (9 - video.currentTime) * 1000;
      if (remaining > 0) landingTimer = window.setTimeout(completeLanding, remaining);
      else completeLanding();
    }, finish);
  }

  function checkFrame(_: number, { mediaTime }: VideoFrameCallbackMetadata) {
    frameId = undefined;
    if (signal.aborted || page.dataset.intro !== "playing") return;
    if (mediaTime >= handoff / 30 - .001) land();
    else frameId = video.requestVideoFrameCallback(checkFrame);
  }

  // A timeupdate-only handoff can trail the score by a quarter second on
  // older WebKit. Sample its media clock only for the final second.
  function checkClock() {
    cueFrame = 0;
    if (paused || document.hidden || signal.aborted || page.dataset.intro !== "playing") return;
    if (video.currentTime >= handoff / 30) land();
    else cueFrame = requestAnimationFrame(checkClock);
  }

  function play() {
    if (paused || document.hidden || signal.aborted) return;
    launched = true;
    clearTimeout(primeTimer);
    clearTimeout(watchdog);
    // Native WebKit can still be opening the stream after loadedmetadata.
    // Allow that once, then use a much shorter deadline for playback stalls.
    watchdog = window.setTimeout(finish, video.currentTime ? 1800 : 4000);
    video.play().catch(() => {
      if (!paused && !document.hidden) finish();
    });
  }

  function sync() {
    if (page.dataset.intro !== "playing") return finish();
    clearTimeout(watchdog);
    if (paused || document.hidden) video.pause();
    else if (launched) play();
    else prepare();
  }

  document.getElementById("intro-skip")!.addEventListener("click", finish, { signal });
  pause.addEventListener("click", () => {
    paused = !paused;
    pause.setAttribute("aria-label", paused ? "Resume intro" : "Pause intro");
    sync();
  }, { signal });
  sound.addEventListener("click", () => {
    video.muted = !video.muted;
    sound.setAttribute("aria-pressed", String(!video.muted));
    if (!paused && video.paused && (launched || !video.muted)) play();
  }, { signal });
  window.addEventListener("keydown", event => { if (event.key === "Escape") finish(); }, { signal });
  window.addEventListener("scroll", () => { if (scrollY > 2) finish(); }, { signal, passive: true });
  window.addEventListener("pagehide", finish, { signal });
  window.addEventListener("hashchange", finish, { signal });
  motion.addEventListener("change", finish, { signal });
  portrait.addEventListener("change", finish, { signal });
  document.addEventListener("visibilitychange", sync, { signal });
  video.addEventListener("ended", finish, { signal });
  video.addEventListener("error", finish, { signal });
  function progress() {
    if (page.dataset.intro === "landing" && video.currentTime >= 9.08) return completeLanding();
    if (paused || document.hidden || page.dataset.intro !== "playing") return;
    if (video.currentTime >= handoff / 30) return land();
    if (video.currentTime > 7.4) layer.classList.add("signing");
    if (video.currentTime > 7) {
      if (typeof video.requestVideoFrameCallback === "function") {
        if (frameId === undefined) frameId = video.requestVideoFrameCallback(checkFrame);
      } else if (!cueFrame) {
        cueFrame = requestAnimationFrame(checkClock);
      }
    }
    if (!launched || !video.currentTime) return;
    clearTimeout(watchdog);
    watchdog = window.setTimeout(finish, 1800);
  }
  video.addEventListener("playing", progress, { signal });
  video.addEventListener("timeupdate", progress, { signal });

  try { sessionStorage.setItem("signature-orrery", "seen"); } catch { /* private browsing */ }
  root.inert = true;
  layer.hidden = false;
  page.dataset.intro = "playing";
  video.muted = true;
  video.preload = "auto";
  // Let native preload finish on fast links. The last burst of bytes can
  // briefly stall the compositor, even after canplaythrough has fired.
  let presented = false;
  let settleFrame = 0;
  signal.addEventListener("abort", () => cancelAnimationFrame(settleFrame), { once: true });
  let startedAt = 0;
  let stableSince = 0;
  let previous = 0;
  let quietTime = 220;
  function prepare() {
    startedAt = performance.now();
    previous = 0;
    clearTimeout(primeTimer);
    cancelAnimationFrame(settleFrame);
    settleFrame = 0;
    watchdog = window.setTimeout(finish, 5500);
    ready();
  }
  function ready() {
    if (launched || paused || document.hidden || signal.aborted || settleFrame) return;
    const elapsed = performance.now() - startedAt;
    const ranges = video.buffered;
    const buffered = ranges.length ? ranges.end(0) : 0;
    const loading = video.networkState === video.NETWORK_LOADING;
    const decoded = presented && video.readyState >= video.HAVE_FUTURE_DATA;
    // Some native players won't preload or report ranges until play().
    // The fallback may relax the buffer goal, never the frame check.
    // A slow response with no metadata yet also has an empty range list.
    // Don't mistake that for a native player that hides its buffer.
    const nativeStart = elapsed >= 2050 && (!loading ||
      (!ranges.length && video.readyState >= video.HAVE_CURRENT_DATA));
    // Prefer completing the download. If the browser is trickling in the
    // tail, seven seconds already covers >95% of every current encode.
    const tailOnly = elapsed >= 4000 && buffered >= 7 && video.readyState === video.HAVE_ENOUGH_DATA;
    const complete = buffered >= video.duration - 1 / 30;
    if (!nativeStart && !(decoded && (complete || tailOnly))) {
      previous = 0;
      clearTimeout(primeTimer);
      primeTimer = window.setTimeout(ready, 150);
      return;
    }
    clearTimeout(primeTimer);
    settleFrame = requestAnimationFrame(settle);
  }
  function settle() {
    settleFrame = 0;
    if (launched || paused || document.hidden || signal.aborted) return;
    // Use actual callback arrival time. A queued frame's timestamp can
    // predate a long task that blocked presentation.
    const now = performance.now();
    if (!previous) stableSince = now;
    else if (now - previous > 45) {
      // A burst of delayed paints often follows decoder initialization.
      // Require a longer quiet interval only on that cold path.
      stableSince = now;
      quietTime = 450;
    }
    previous = now;
    if (now - stableSince >= quietTime) play();
    else ready();
  }
  for (const name of ["canplay", "progress", "suspend"]) {
    video.addEventListener(name, ready, { signal });
  }
  if (typeof video.requestVideoFrameCallback === "function") {
    frameId = video.requestVideoFrameCallback(() => {
      frameId = undefined;
      presented = true;
      ready();
    });
  } else {
    video.addEventListener("loadeddata", () => { presented = true; ready(); }, { signal });
  }
  video.src = film.src;
  if (!document.hidden) prepare();
}
