// Use installed Chrome for hardware-codec support. QA_ORIGIN can target Pages.
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { preview } from "vite";

const webKit = process.argv.includes("webkit");
const shell = process.argv.includes("--chromium-shell");
const launch = () => webKit ? webkit.launch() :
  chromium.launch({ channel: shell ? undefined : "chrome", args: ["--mute-audio"] });
const server = process.env.QA_ORIGIN ? null :
  await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
const url = server ? server.resolvedUrls.local[0] : new URL("/", process.env.QA_ORIGIN).href;
const errors = [];

async function open(browser, width, height, options = {}) {
  const touch = width <= 1024 || (width <= 1376 && height >= 1024);
  const page = await browser.newPage({
    viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1,
    isMobile: touch, hasTouch: touch, reducedMotion: "no-preference", ...options,
  });
  page.setDefaultTimeout(16000);
  // Silence the QA player only. Never change the user's output device.
  await page.addInitScript(() => {
    document.addEventListener("loadstart", ({ target }) => {
      if (target.tagName === "VIDEO") target.volume = 0;
    }, true);
  });
  page.on("pageerror", error => errors.push([width, height, error.message]));
  page.on("console", msg => { if (/Invalid keyframe|hydration/i.test(msg.text())) errors.push(msg.text()); });
  const films = new Set();
  page.on("request", req => { if (req.url().includes(".mp4")) films.add(req.url()); });
  // Windows WebKit fetches through its native media framework, outside the
  // Playwright request hook. Observe the selected URL on that path as well.
  if (webKit) {
    await page.exposeFunction("recordFilm", src => films.add(src));
    await page.addInitScript(() => {
      document.addEventListener("loadstart", ({ target }) => {
        if (target.tagName === "VIDEO" && target.currentSrc) window.recordFilm(target.currentSrc);
      }, true);
    });
  }
  return { page, films };
}

// Record native playback before the source is released. No seeks, screenshots,
// virtual timers, GPU overrides or test clocks during a cold run.
function observe(light) {
  if (light) localStorage.setItem("theme", "light");
  const report = window.report = { waits: [], shift: 0, dropsByTime: [] };
  document.addEventListener("DOMContentLoaded", () => {
    report.bootMs = Math.round(performance.now());
    report.connection = navigator.connection?.effectiveType;
  }, { once: true });
  // WebKit can report the presentation size once playback has begun.
  document.addEventListener("loadedmetadata", ({ target }) => {
    if (target.tagName === "VIDEO") report.size = [target.videoWidth, target.videoHeight];
  }, true);
  let drops = 0;
  let startClock;
  // A native pipeline can stop advancing without dispatching "waiting".
  // Compare wall time against the media clock without polling the decoder.
  function trackClock(video) {
    if (startClock === undefined || report.landing) return;
    const lag = performance.now() - video.currentTime * 1000 - startClock;
    report.peakLagMs = Math.max(report.peakLagMs, Math.round(lag));
  }
  document.addEventListener("timeupdate", e => {
    const v = e.target;
    if (v.tagName !== "VIDEO" || report.landing) return;
    trackClock(v);
    const count = v.getVideoPlaybackQuality?.().droppedVideoFrames;
    if (count > drops) report.dropsByTime.push([v.currentTime, count - drops]);
    drops = count;
  }, true);
  if (PerformanceObserver.supportedEntryTypes.includes("layout-shift")) {
    new PerformanceObserver(list => {
      for (const event of list.getEntries()) if (!event.hadRecentInput) report.shift += event.value;
    }).observe({ type: "layout-shift", buffered: true });
  }
  document.addEventListener("playing", e => {
    if (e.target.tagName !== "VIDEO" || report.play != null) return;
    const { buffered } = e.target;
    report.bufferAtStart = buffered.length ? buffered.end(0) : null;
    report.play = Math.round(performance.now());
    report.peakLagMs = 0;
    startClock = performance.now() - e.target.currentTime * 1000;
  }, true);
  document.addEventListener("waiting", e => {
    if (e.target.tagName === "VIDEO" && report.play) report.waits.push(e.target.currentTime);
  }, true);
  new MutationObserver(() => {
    if (document.documentElement.dataset.intro !== "landing") return;
    const v = document.querySelector("#intro video");
    const q = v.getVideoPlaybackQuality?.();
    trackClock(v);
    report.landing = v.currentTime;
    report.frames = q?.totalVideoFrames;
    report.dropped = q?.droppedVideoFrames;
    report.cover = [v.clientWidth, v.clientHeight];
    report.sceneDuringFilm = document.documentElement.classList.contains("lenis");
    report.earlyText = getComputedStyle(document.querySelector("#name span")).opacity;
    report.start = document.querySelector(".intro-ink").getBoundingClientRect().toJSON();
  }).observe(document, { attributes: true, attributeFilter: ["data-intro"], subtree: true });
  addEventListener("introend", () => {
    const v = document.querySelector("#intro video");
    report.unlocked = v.currentTime;
    report.end = document.querySelector(".signature svg").getBoundingClientRect().toJSON();
  });
}

async function cold(width, height, light, film, dimensions) {
  const browser = await launch();
  try {
    const { page, films } = await open(browser, width, height);
    await page.addInitScript(observe, light);
    await page.goto(url + "#top", { waitUntil: "domcontentloaded" });
    const r = await page.evaluate(() => new Promise(resolve => {
      if (!document.documentElement.dataset.intro) return resolve(window.report);
      const timer = setTimeout(() => resolve(window.report), 16000);
      addEventListener("introend", () => {
        clearTimeout(timer);
        resolve(window.report);
      }, { once: true });
    }));
    console.log(width + "×" + height, light ? "light" : "dark",
      { ...r, start: r.start?.width, end: r.end?.width });
    const portrait = width < height;
    assert.equal(films.size, 1);
    assert([...films][0].includes("intro-" + film + "-"), "Incorrect movie for viewport");
    assert.deepEqual(r.cover, [width, height]);
    assert.deepEqual(r.size, dimensions);
    assert(r.landing >= 7.92 && r.landing < 8.35, "Wrong handoff cue");
    assert(r.unlocked >= 8.95 && r.unlocked < 9.65, "Wrong unlock time");
    assert(Math.abs(r.start.x + r.start.width / 2 - width / 2) < 1);
    const cover = Math.max(width / dimensions[0], height / dimensions[1]);
    assert(Math.abs(r.start.width - 1080 * cover * (portrait ? .64 : .55)) < 1);
    assert(Math.abs(r.start.y + r.start.height / 2 - height / 2) < 1, "Signature shifted vertically");
    assert.equal(r.earlyText, "0");
    assert.equal(r.sceneDuringFilm, false);
    assert.deepEqual(r.waits, [], "Playback stalled at " + r.waits.join(", "));
    assert(r.peakLagMs < 250, "Media clock fell behind wall time by " + r.peakLagMs + " ms");
    assert(r.shift < .01, "Unexpected layout shift");
    await page.waitForFunction(() => !document.querySelector("#intro video").getAttribute("src"));
    assert(await page.evaluate(() => !document.getElementById("root").inert));
    assert.deepEqual(await page.locator(".signature svg").boundingBox(),
      { x: r.end.x, y: r.end.y, width: r.end.width, height: r.end.height });
    await page.locator("html.lenis .hero-dial").waitFor({ state: "visible" });
    assert.equal(await page.locator(".viper, .hero canvas").count(), 0);
    await page.locator(".view-projects").click();
    await page.locator("dialog[open]").waitFor();
    await page.keyboard.press("Escape");
    await page.waitForLoadState("networkidle");
    if (!webKit) assert(r.frames >= 238, "Missing frame samples");
    if (r.frames) assert.equal(r.dropped, 0, "Dropped visible frames");
  } finally {
    await browser.close();
  }
}

// Exercise startup separately from real playback. First the response has
// no metadata, then canplay arrives while the final bytes are in flight.
async function checkPreload(browser) {
  const { page } = await open(browser, 1440, 900);
  try {
    await page.addInitScript(() => {
      let metadata = false, fullAt = 0;
      const proto = HTMLVideoElement.prototype;
      Object.defineProperties(proto, {
        src: { set() {
          setTimeout(() => {
            metadata = true;
            this.dispatchEvent(new Event("canplay"));
          }, 2700);
          setTimeout(() => {
            fullAt = performance.now();
            this.dispatchEvent(new Event("progress"));
          }, 3250);
        } },
        buffered: { get: () => ({ length: metadata ? 1 : 0, end: () => fullAt ? 10 : 9.5 }) },
        duration: { get: () => 10 },
        networkState: { get: () => HTMLMediaElement.NETWORK_LOADING },
        readyState: { get: () => metadata ? HTMLMediaElement.HAVE_ENOUGH_DATA : HTMLMediaElement.HAVE_NOTHING },
        requestVideoFrameCallback: { value: callback => requestAnimationFrame(callback) },
        play: { value() {
          window.startDelay = fullAt ? performance.now() - fullAt : -1;
          return Promise.reject(new Error("Test finished before playback"));
        } },
      });
    });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.startDelay !== undefined);
    const delay = await page.evaluate(() => window.startDelay);
    assert(delay >= 200, "Autoplay bypassed preload or the quiet interval");
    await page.locator("#intro").waitFor({ state: "hidden" });
    console.log("PASS partial preload crosses the fallback deadline without starting early");
  } finally {
    await page.close();
  }
}

async function controls() {
  const browser = await launch();
  try {
    const { page, films } = await open(browser, 390, 844);
    await page.goto(url);
    await page.waitForFunction(() => document.querySelector("video").currentTime > .05);
    const video = page.locator("#intro video");
    assert(await video.evaluate(v => v.muted && v.playsInline));
    await page.locator("#intro-pause").tap();
    const at = await video.evaluate(v => v.currentTime);
    await page.waitForTimeout(290);
    assert.equal(await video.evaluate(v => v.currentTime), at);
    await page.locator("#intro-sound").tap();
    assert(await video.evaluate(v => !v.muted && v.paused));
    await page.locator("#intro-sound").tap();
    assert(await video.evaluate(v => v.muted && v.paused));
    await page.locator("#intro-pause").tap();
    await page.waitForFunction(t => document.querySelector("video").currentTime > t + .1, at);
    const heroReady = () => page.locator('html.lenis .hero-dial')
      .waitFor({ state: "visible" });
    await page.locator("#intro-skip").tap();
    await page.locator("#intro").waitFor({ state: "hidden" });
    await heroReady();
    await page.waitForLoadState("networkidle");
    assert.equal(films.size, 1);
    films.clear();
    await page.reload();
    assert(await page.locator("#intro").isHidden());
    assert.equal(films.size, 0);
    await heroReady();
    await page.waitForLoadState("networkidle");
    await page.close();
    console.log("PASS touch pause, audio, resume, skip and repeat visit");
    if (!webKit) await checkPreload(browser);

    for (const mode of ["anchor", "reduced", "save", "slow", "blocked", "autoplay", "escape", "scroll", "rotate", "change"]) {
      const { page, films } = await open(browser, 1280, 800, mode === "reduced" ? { reducedMotion: "reduce" } : {});
      await page.addInitScript(mode => {
        if (mode === "save" || mode === "slow") Object.defineProperty(navigator, "connection",
          { value: { saveData: mode === "save", effectiveType: mode === "slow" ? "3g" : "4g" } });
        if (mode === "autoplay") HTMLMediaElement.prototype.play = () => Promise.reject(new Error("denied"));
      }, mode);
      if (mode === "blocked") {
        if (webKit) {
          await page.addInitScript(() => {
            const src = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src");
            Object.defineProperty(HTMLVideoElement.prototype, "src", {
              get: src.get, set() { src.set.call(this, "data:video/mp4;base64,AA=="); },
            });
          });
        } else await page.route("**/*.mp4", route => route.abort());
      }
      await page.goto(url + (mode === "anchor" ? "#projects" : ""), { waitUntil: "domcontentloaded" });
      if (["escape", "scroll", "rotate", "change"].includes(mode)) {
        await page.locator("#intro-skip").waitFor({ state: "visible" });
        if (mode === "escape") await page.keyboard.press("Escape");
        if (mode === "scroll") await page.mouse.wheel(0, 100);
        if (mode === "rotate") await page.setViewportSize({ width: 800, height: 1280 });
        if (mode === "change") await page.emulateMedia({ reducedMotion: "reduce" });
      }
      await page.waitForFunction(() => !document.documentElement.dataset.intro && !document.getElementById("root").inert,
        null, { timeout: 4000 });
      if (["anchor", "reduced", "save", "slow"].includes(mode)) assert.equal(films.size, 0);
      assert(films.size <= 1);
      await page.locator(".view-projects").click();
      await page.locator("dialog[open]").waitFor();
      await page.waitForLoadState("networkidle");
      await page.close();
      console.log("PASS", mode);
    }
  } finally {
    await browser.close();
  }
}

try {
  if (!process.argv.includes("--controls")) {
    const tablets = [
      [1024, 1366, true, "tablet-portrait", [1080, 1584]],
      [1366, 1024, true, "tablet-landscape", [1616, 1080]],
      [1032, 1376, false, "tablet-portrait", [1080, 1584]],
      [1376, 1032, false, "tablet-landscape", [1616, 1080]],
    ];
    const standard = [
      [1440, 900, false, "desktop", [1920, 1080]],
      [390, 844, false, "mobile", [1080, 2400]],
      ...tablets.slice(0, 2),
    ];
    const cases = process.argv.includes("--tablets") ? tablets : standard;
    const width = process.argv.find(arg => arg.startsWith("--width="))?.split("=")[1];
    if (width) assert(cases.some(c => c[0] === Number(width)), "Unknown viewport width");
    for (const args of cases) {
      if (width && args[0] !== Number(width)) continue;
      try { await cold(...args); }
      catch (err) { console.error(err.message); process.exitCode = 1; }
    }
  }
  if (!process.argv.includes("--cold")) await controls();
  assert.deepEqual(errors, []);
} finally {
  if (server) await server.close();
}
