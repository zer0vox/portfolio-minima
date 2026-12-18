// After installing the test browser with "npx playwright install chromium",
// run "npm run build" and "npm run qa:viper". Pass webkit or firefox to
// check another engine. Set QA_ORIGIN to test a deployment with real input.
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { preview } from "vite";

const engines = { chromium, webkit, firefox };
const name = process.argv[2] ?? "chromium";
assert(Object.hasOwn(engines, name), "Expected chromium, firefox or webkit");

// Observe the actual WebGL draws. Never advance the application clock or
// set a pose from the test. A hidden button alone cannot prove an exit ran.
function observeViper() {
  const gl = WebGL2RenderingContext.prototype;
  const location = gl.getUniformLocation;
  const phase = new WeakSet();
  const glance = new WeakSet();
  const uniform = gl.uniform1f;
  const pair = gl.uniform2f;
  const draw = gl.drawElements;
  const bind = gl.bindFramebuffer;
  const viewport = gl.viewport;
  let progress, camera, angle, offscreen = false;
  window.framesDrawn = [];
  gl.getUniformLocation = function (program, name) {
    const result = location.call(this, program, name);
    if (result && name === "progress") phase.add(result);
    if (result && name === "glance") glance.add(result);
    return result;
  };
  gl.bindFramebuffer = function (target, buffer) {
    if (target !== this.READ_FRAMEBUFFER && this.canvas.matches(".viper canvas")) {
      offscreen = buffer !== null;
    }
    bind.apply(this, arguments);
  };
  gl.viewport = function (...args) {
    if (this.canvas.matches(".viper canvas")) camera = args;
    viewport.apply(this, args);
  };
  gl.uniform1f = function (location, value) {
    if (phase.has(location)) progress = value;
    return uniform.apply(this, arguments);
  };
  gl.uniform2f = function (location, x, y) {
    if (glance.has(location)) angle = [x, y];
    return pair.apply(this, arguments);
  };
  gl.drawElements = function () {
    draw.apply(this, arguments);
    if (offscreen || !this.canvas.matches(".viper canvas")) return;
    const rect = (el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x, y, width, height];
    };
    window.framesDrawn.push({
      progress,
      angle,
      time: performance.now(),
      framing: [
        ...rect(this.canvas.parentElement), ...rect(this.canvas), ...camera,
        ...rect(document.querySelector("#name span")),
        this.drawingBufferWidth, this.drawingBufferHeight, scrollY, visualViewport.scale,
      ],
    });
  };
}

// Keep this deterministic stress check separate from the live timing runs.
// Deliver alternating slow/fast callbacks to the same 2× light renderer.
async function checkPacing(page) {
  // Install the clock before the renderer starts. Reuse neither an in-flight
  // replay callback nor the clock of the real-time performance checks.
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = fn => window.steps ? window.steps.push(fn) : request(fn);
  });
  await page.reload();
  await page.locator(".viper canvas[data-ready][data-shadow]").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.steps = [];
  });
  const art = await page.locator(".viper").boundingBox();
  await page.touchscreen.tap(art.x + art.width * .55, art.y + art.height * .425);
  const poses = await page.evaluate(() => {
    const queue = window.steps;
    try {
      const samples = [];
      let ms = 0;
      while (ms <= 1150) {
        if (!queue.length) throw Error("Missing animation callback at " + ms);
        for (const fn of queue.splice(0)) fn(5000 + ms);
        samples.push([ms, window.framesDrawn.at(-1).progress * 1150]);
        if (ms === 1150) break;
        ms = Math.min(1150, ms + (samples.length % 2 ? 16 : 50));
      }
      return samples;
    } finally {
      delete window.steps;
    }
  });
  assert.equal(poses[0][1], 0);
  assert.equal(poses.at(-1)[1], 1150);
  const steps = poses.slice(1).map(([, t], i) => t - poses[i][1]);
  assert(steps.every(step => step > 0), "Exit reversed or stalled");
  assert(poses.every(([ms, t]) => Math.abs(t - ms) <= 1000 / 60 + .01), "Excess phase drift");
  // Exclude the first interval and the fractional final step.
  const changes = steps.slice(2, -1).map((step, i) => Math.abs(step - steps[i + 1]));
  assert(Math.max(...changes) < 4, "Uneven callbacks produced a lurch");
  console.log(`PASS ${name} controlled 16/50ms intervals, largest step change ${Math.max(...changes).toFixed(1)}ms`);
}

// Measure document-space geometry even while the page itself is scrolling.
function inDocument(framing) {
  const a = framing.slice();
  for (const i of [1, 5, 13]) a[i] += a[18];
  a[18] = 0;
  return a;
}

async function checkScroll(page) {
  await page.locator(".viper canvas[data-ready]").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => window.framesDrawn.length > 15);
  const idle = await page.evaluate(() => window.framesDrawn.slice(-14));
  const yaw = idle.map(f => f.angle[0]);
  assert(Math.max(...yaw) - Math.min(...yaw) > .001, "Static head at rest");
  assert(idle.every(f => f.progress === 0 && Math.abs(f.angle[0]) < .08), "Unexpected idle pose");
  for (const frame of idle) assert.deepEqual(frame.framing, idle[0].framing, "Idle camera drift");
  await page.mouse.wheel(0, 5);
  await page.waitForFunction(() => scrollY > 0);
  const button = page.locator(".viper button");
  assert(await button.isVisible(), "Tiny scroll triggered the exit");
  await page.mouse.wheel(0, 60);
  await page.waitForFunction(() => window.framesDrawn.at(-1).progress > 0);
  await page.mouse.wheel(0, 36);
  await page.waitForFunction(() => window.framesDrawn.at(-1).progress === 1);
  const frames = await page.evaluate(() => window.framesDrawn.filter(f => f.progress > 0));
  assert(await button.isHidden());
  assert(frames.length > 2 && frames.at(-1).framing[18] > 65, "Scroll was blocked");
  for (let i = 1; i < frames.length; i++) {
    assert(frames[i].progress > frames[i - 1].progress, "Repeated scroll restarted the exit");
    assert.deepEqual(inDocument(frames[i].framing), inDocument(idle[0].framing), "Scroll changed camera or lettering");
  }
  await page.mouse.wheel(0, -310);
  await page.waitForFunction(() => scrollY === 0 && window.framesDrawn.at(-1).progress === 0);
  await button.waitFor({ state: "visible" });
  console.log(`PASS ${name} idle head motion, wheel exit, fixed framing, free scroll and top reset`);
}

async function checkExit(page, width, height, input) {
  await page.setViewportSize({ width, height });
  const button = page.locator(".viper button");
  await button.waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const { width } = document.querySelector(".viper").getBoundingClientRect();
    const latest = window.framesDrawn.at(-1);
    return document.querySelector(".viper canvas[data-ready]") && latest?.progress === 0 &&
      latest.framing[2] === width;
  });
  const art = await page.locator(".viper").boundingBox();
  assert(Math.abs(art.width - art.height * 4 / 3) < 0.1);
  const initial = await page.evaluate(() => window.framesDrawn.at(-1).framing);
  // Reconstruct the original, uncropped camera in CSS pixels. The drawing
  // surface may omit transparent margins but cannot zoom or translate it.
  const [cx, cy, cw, ch, vx, vy, vw, vh] = initial.slice(4, 12);
  const [bw, bh] = initial.slice(16, 18);
  assert(Math.abs(cx + vx * cw / bw - art.x) < 0.1, "Horizontal camera shift");
  assert(Math.abs(cy + ch - (vy + vh) * ch / bh - art.y) < 0.1, "Vertical camera shift");
  assert(Math.abs(vw * cw / bw - art.width) < 0.6, "Artwork width changed");
  assert(Math.abs(vh * ch / bh - art.height) < 0.7, "Artwork height changed");
  if ((input === "tap" || input === "scroll") && vw > 576) {
    assert.equal(bw, 2 * cw, "Expected full horizontal pixel density");
    assert.equal(bh, 2 * ch, "Expected full vertical pixel density");
    assert(Number.isInteger(cw) && Number.isInteger(ch), "Fractional canvas size");
    const light = await page.locator("html:not(.dark)").count();
    if (light) assert(await page.locator(".viper canvas[data-shadow]").count(), "GPU shadow missing");
  }
  // Probe the lower coil where the headline used to intercept input.
  const x = art.x + art.width * 0.28;
  const y = art.y + art.height * 0.70;
  assert(await page.evaluate(([x, y]) =>
    document.elementFromPoint(x, y)?.matches(".viper button"), [x, y]), "Coil blocked");
  if (input === "scroll") await page.evaluate(() => scrollBy({ top: 96, behavior: "smooth" }));
  else if (input === "tap") await page.touchscreen.tap(x, y);
  else if (input === "keyboard") await button.press("Enter");
  else {
    await page.mouse.move(x, y);
    await page.waitForTimeout(400);
    await page.mouse.click(x, y);
  }
  await page.waitForFunction(() => window.framesDrawn.at(-1)?.progress === 1);
  const frames = await page.evaluate(() => {
    const all = window.framesDrawn;
    return all.slice(all.findLastIndex((f) => f.progress === 0));
  });
  assert(frames.length > 2 && frames[0].progress === 0);
  const geometry = input === "scroll" ? inDocument : value => value;
  assert.deepEqual(geometry(frames[0].framing), geometry(initial), "Framing changed on activation");
  if (input === "scroll") assert(frames.at(-1).framing[18] >= 90, "Tablet scroll was blocked");
  assert.equal(await page.locator(".viper canvas[data-slithering]").count(), 0);
  assert(await button.isHidden());
  for (let i = 1; i < frames.length; i++) {
    assert.deepEqual(geometry(frames[i].framing), geometry(initial), "Canvas or name moved");
    const step = frames[i].progress - frames[i - 1].progress;
    assert(step > 0 && step <= 0.07, "Exit stalled, restarted or skipped poses");
  }
  if (input === "keyboard") assert(await page.locator(".view-projects").evaluate(
    (el) => el === document.activeElement,
  ));
  if (input === "scroll") await page.locator('.masthead[data-compact="true"]').waitFor();
  await page.evaluate(() => scrollTo({ top: innerHeight * 2, behavior: "instant" }));
  await page.waitForSelector(".viper canvas:not([data-ready])", { state: "attached" });
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await button.waitFor({ state: "visible" });
  const duration = Math.round(frames.at(-1).time - frames[0].time);
  const gaps = frames.slice(1).map((f, i) => f.time - frames[i].time).sort((a, b) => a - b);
  const p95 = Math.round(gaps[Math.floor(gaps.length * .95)]);
  console.log(`PASS ${name} ${width}×${height} ${input}, ${frames.length} frames in ${duration}ms, p95 ${p95}ms and replay`);
}

const server = process.env.QA_ORIGIN ? null :
  await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
const url = server ? server.resolvedUrls.local[0] : new URL(process.env.QA_ORIGIN).origin;
let browser;
try {
  browser = await engines[name].launch(name === "chromium" ? { channel: "chromium" } : {});
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      hasTouch: touch, isMobile: touch && name !== "firefox",
      deviceScaleFactor: touch ? 2 : 1, reducedMotion: "no-preference",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(15_000);
    // Exercise the renderer on a returning visit. check-intro.mjs covers
    // first visits and media playback with a silent test player.
    await page.addInitScript(() => sessionStorage.setItem("signature-viii", "seen"));
    await page.addInitScript(observeViper);
    await page.goto(url + "#top");
    if (!touch) await checkScroll(page);
    const cases = touch
      ? [[320, 568, "tap"], [390, 844, "tap"], [812, 375, "tap"],
        [768, 1024, "tap"], [1024, 1366, "tap"], [1180, 820, "tap"]]
      : [[1440, 900, "click"], [774, 632, "keyboard"], [1920, 1080, "click"]];
    for (const args of cases) await checkExit(page, ...args);
    if (touch) {
      const tablets = [[1024, 1366], [1366, 1024], [1032, 1376], [1376, 1032]];
      for (const [width, height] of tablets) {
        if (width !== 1024) await checkExit(page, width, height, "tap");
        await checkExit(page, width, height, "scroll");
      }
      await page.locator(".theme-toggle").tap();
      await checkExit(page, 768, 1024, "tap");
      await checkExit(page, 1366, 1024, "tap");
      await checkExit(page, 1376, 1032, "tap");
      await checkExit(page, 1032, 1376, "tap");
      for (const [width, height] of tablets) await checkExit(page, width, height, "scroll");
      await checkExit(page, 1024, 1366, "tap");
      // Exercise the restored renderer again without an intervening resize.
      await checkExit(page, 1024, 1366, "tap");
      await checkPacing(page);
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".viper img").waitFor({ state: "visible" });
    await page.locator(".viper button").waitFor({ state: "visible" });
    const widths = [];
    for (const height of [575, 576, 577]) {
      await page.setViewportSize({ width: 1024, height });
      widths.push((await page.locator(".viper img").boundingBox()).width);
    }
    assert(Math.max(...widths) - Math.min(...widths) < 3, "Art jumps at 576px");
    await page.evaluate(() => scrollTo({ top: 64, behavior: "instant" }));
    await page.waitForFunction(() => scrollY >= 12);
    assert(await page.locator(".viper button").isVisible(), "Reduced motion auto-played on scroll");
    assert(await page.locator(".viper img").isVisible());
    await page.evaluate(() => { window.framesDrawn.length = 0; });
    await page.locator(".viper button").press("Enter");
    await page.waitForFunction(() => window.framesDrawn.at(-1)?.progress === 1);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
}
