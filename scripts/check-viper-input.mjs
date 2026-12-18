// Chromium-only failure and gesture cases. Run against the built Pages site.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL("/#top", process.env.QA_ORIGIN || "http://127.0.0.1:8788").href;
const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio"] });
const errors = [];

async function open(options = {}) {
  const page = await browser.newPage({ reducedMotion: "no-preference", ...options });
  // Gesture timing here starts with an interactive hero on a returning visit.
  await page.addInitScript(() => sessionStorage.setItem("signature-viii", "seen"));
  page.setDefaultTimeout(15_000);
  page.on("pageerror", e => errors.push(e.message));
  return page;
}

async function checkEarlyInput() {
  const page = await open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  await page.route("**/viper-motion-*.bin", async route => {
    await waiting;
    await route.continue();
  });
  const requested = page.waitForRequest("**/viper-motion-*.bin");
  await page.goto(url);
  await requested;
  const button = page.locator(".viper button");
  await button.waitFor({ state: "visible" });
  const client = await page.context().newCDPSession(page);
  const touch = (type, y) => client.send("Input.dispatchTouchEvent", {
    type, touchPoints: type === "touchEnd" ? [] : [{ x: 206, y, id: 1 }],
  });
  await touch("touchStart", 350);
  for (let y = 335; y >= 250; y -= 15) {
    await touch("touchMove", y);
    await page.waitForTimeout(36);
  }
  await page.waitForTimeout(180);
  await touch("touchEnd");
  await page.waitForFunction(() => scrollY > 40);
  assert(await button.isHidden(), "Early swipe lost while downloading");
  assert(await page.locator(".viper img").isVisible());
  // Observe actual poses in the page. A fixed timeout in the Playwright
  // process can expire after the whole animation on a busy machine.
  await page.evaluate(() => {
    const canvas = document.querySelector(".viper canvas");
    const button = document.querySelector(".viper button");
    const gl = canvas.getContext("webgl2");
    const uniform = gl.uniform1f.bind(gl);
    const location = gl.getUniformLocation.bind(gl);
    let progress;
    const state = window.swipeExit = { reversedAt: 0, finished: false, interrupted: false };
    gl.getUniformLocation = (program, name) => {
      const result = location(program, name);
      if (name === "progress") progress = result;
      return result;
    };
    gl.uniform1f = (key, amount) => {
      uniform(key, amount);
      if (key !== progress || state.finished) return;
      if (state.reversedAt && (amount < state.reversedAt || !button.hidden)) state.interrupted = true;
      if (!state.reversedAt && amount > 0) {
        state.reversedAt = amount;
        scrollTo({ top: 0, behavior: "instant" });
      }
      if (amount === 1) state.finished = true;
    };
  });
  release();
  await page.waitForFunction(() => window.swipeExit.finished || window.swipeExit.interrupted);
  const { reversedAt, finished, interrupted } = await page.evaluate(() => window.swipeExit);
  assert(reversedAt > 0 && reversedAt <= .07, "Missed the start of the swipe");
  assert(finished && !interrupted, "Quick reversal interrupted the exit");
  await button.waitFor({ state: "visible" });
  await button.tap();
  await button.waitFor({ state: "hidden" });
  await page.close();
  console.log("PASS native swipe during lazy load, early reversal, automatic reset and tap");
}

async function checkFilm(missingAsset) {
  const page = await open({ viewport: { width: 1440, height: 900 } });
  if (missingAsset) await page.route("**/viper-motion-*.bin", route => route.abort());
  else await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : getContext.call(this, type, ...args);
    };
  });
  await page.goto(url);
  const idle = page.locator('.viper img[src*="viper-idle-"]');
  const exit = page.locator('.viper img[src^="blob:"]');
  await idle.evaluate(img => img.decode());
  const { x, y, width, height } = await page.locator(".viper").boundingBox();
  const clip = { x: x + .405 * width, y: y + .32 * height, width: .235 * width, height: .2 * height };
  const capture = () => page.screenshot({ clip });
  const first = await capture();
  await page.waitForTimeout(520);
  assert(!(await capture()).equals(first), "Fallback head is static");
  await page.mouse.wheel(0, 48);
  await exit.evaluate(img => img.decode());
  await page.waitForTimeout(1450);
  const blank = await capture();
  const reference = await page.screenshot({ clip, style: ".viper img {visibility:hidden !important}" });
  assert(blank.equals(reference), "Fallback did not finish behind the lettering");
  await page.mouse.wheel(0, -100);
  await idle.evaluate(img => img.decode());
  await page.waitForTimeout(420);
  assert(!(await capture()).equals(blank), "Fallback did not reset");
  await page.mouse.click(x + width * .55, y + height * .42);
  await exit.evaluate(img => img.decode());
  assert(!(await capture()).equals(blank), "Second exit skipped to the last frame");
  await page.waitForTimeout(1450);
  assert((await capture()).equals(blank), "Replayed exit did not finish");
  await page.close();
  console.log("PASS animated fallback idle, scroll, replay and click with " +
    (missingAsset ? "motion request blocked" : "WebGL disabled"));
}

try {
  await checkEarlyInput();
  await checkFilm(false);
  await checkFilm(true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
