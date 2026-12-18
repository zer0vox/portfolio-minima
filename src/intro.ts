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

// The last shot of Cut VIII, expressed in live page coordinates. See
// planned/viper-hero/film/source/grade.frag, landing(). The video is centered
// with object-fit: cover, so its image can be larger than the viewport.
function revealHome(video: HTMLVideoElement, mark: SVGSVGElement, film: ReturnType<typeof selectFilm>) {
  const box = video.getBoundingClientRect();
  const target = mark.getBoundingClientRect();
  // WebKit can report the scaled presentation size after playback starts.
  // The original master determines the ink's extent and offset even when
  // the decoder is reading just the portion that fits a tablet.
  const portrait = film.height > film.width;
  const cover = Math.max(box.width / film.width, box.height / film.height);
  const width = (portrait ? 1080 : 1920) * cover;
  const span = (portrait ? .69 : .325) * (1.06 - .09 * smoothstep(191, 248, handoff));
  const x = box.left + box.width / 2 - (target.left + target.width / 2);
  const y = box.top + box.height / 2 + (portrait ? .02 * 2400 : .035 * 1080) * cover
    - (target.top + target.height / 2);
  const scale = width * span / target.width;
  const accent = getComputedStyle(mark).color;
  const background = getComputedStyle(document.body).backgroundColor;
  const animations: Animation[] = [];
  function animate(node: Element, frames: Keyframe[], from: number, to: number, easing = "linear") {
    animations.push(node.animate(frames, {
      duration: (to - from) * frame, delay: (from - handoff) * frame, fill: "backwards", easing,
    }));
  }

  // Use the header path at full ink resolution without resizing the live
  // navbar or rasterizing a 40px texture and enlarging it for the screen.
  const ink = mark.cloneNode(true) as SVGSVGElement;
  ink.classList.add("intro-ink");
  Object.assign(ink.style, {
    width: width * span + "px",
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
  if (!document.documentElement.classList.contains("dark")) {
    animate(document.body, [{ backgroundColor: "#030303" }, { backgroundColor: background }], 247, 263, "ease-in-out");
  }
  document.querySelectorAll("#name span").forEach((line, i) => {
    animate(line, [
      { opacity: 0, transform: "translateY(.055em)" },
      { opacity: 1, transform: "translateY(0)" },
    ], 250 + i * 2, 263 + i * 2, "ease-in-out");
  });
  // Fade the original pose in place, keeping the coil registered to SUMIP.
  animate(document.querySelector(".viper")!, [{ opacity: 0 }, { opacity: 1 }], 257, 272, "ease-in-out");
  for (const part of document.querySelectorAll(".menu, .header-actions, .hero-foot")) {
    animate(part, [{ opacity: 0 }, { opacity: 1 }], 261, 273, "ease-in-out");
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
  let prepared = false;
  let frameId: number | undefined;
  let cueFrame = 0;
  let watchdog = 0;
  let primeTimer = 0;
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
    clearTimeout(watchdog);
    if (frameId !== undefined) video.cancelVideoFrameCallback(frameId);
    cancelAnimationFrame(cueFrame);
    animations.forEach(animation => animation.cancel());
    video.pause();
    video.removeAttribute("src");
    video.load();
    unlock();
  }

  function land() {
    if (page.dataset.intro !== "playing" || paused || document.hidden) return;
    const mark = root.querySelector<SVGSVGElement>(".signature svg");
    if (!mark || !mark.clientWidth || !video.videoWidth) return finish();
    clearTimeout(watchdog);
    watchdog = window.setTimeout(finish, 2600);
    animations = revealHome(video, mark, film);
    page.dataset.intro = "landing";
    layer.inert = true;
    // Keep the remaining score on its original clock under the live page.
    Promise.all(animations.map(animation => animation.finished)).then(unlock, finish);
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
    else play();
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
    if (!paused && video.paused) play();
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

  try { sessionStorage.setItem("signature-viii", "seen"); } catch { /* private browsing */ }
  root.inert = true;
  layer.hidden = false;
  page.dataset.intro = "playing";
  video.muted = true;
  video.preload = "auto";
  // Wait until frame zero and the page's initial paints have settled. On a
  // busy first visit a fixed delay can expire during a long compositor frame.
  // The same bounded fallback covers engines that defer preload until play().
  let presented = false;
  let settleFrame = 0;
  signal.addEventListener("abort", () => cancelAnimationFrame(settleFrame), { once: true });
  function needsBuffer() {
    return video.buffered.length > 0 && video.buffered.end(0) < 4.5;
  }
  function ready() {
    if (!presented || prepared || launched || video.readyState < video.HAVE_FUTURE_DATA) return;
    if (needsBuffer()) return;
    prepared = true;
    let previous = 0;
    let stableSince = 0;
    function settle(now: number) {
      if (launched || signal.aborted) return;
      if (!previous || now - previous > 50) stableSince = now;
      previous = now;
      if (now - stableSince >= 180) play();
      else settleFrame = requestAnimationFrame(settle);
    }
    settleFrame = requestAnimationFrame(settle);
  }
  video.addEventListener("canplaythrough", ready, { signal });
  video.addEventListener("progress", ready, { signal });
  if (typeof video.requestVideoFrameCallback === "function") {
    frameId = video.requestVideoFrameCallback(() => {
      frameId = undefined;
      presented = true;
      ready();
    });
  } else {
    video.addEventListener("loadeddata", () => { presented = true; ready(); }, { signal });
  }
  // A timer must not force a cold stream into the high-bitrate mural while
  // bytes are still arriving. Native players can defer preload until play()
  // or expose no ranges, so keep the kick-start for those paths.
  if (!document.hidden) watchdog = window.setTimeout(finish, 5500);
  primeTimer = window.setTimeout(function prime() {
    if (needsBuffer() && video.networkState === video.NETWORK_LOADING) {
      primeTimer = window.setTimeout(prime, 200);
    } else {
      play();
    }
  }, 2050);
  video.src = film.src;
}
