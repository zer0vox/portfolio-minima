// Silent input and layout checks for the signature edition. No production writes.
import { strict as assert } from "node:assert";
import { chromium, webkit } from "playwright";
import { preview } from "vite";

const server = process.env.QA_ORIGIN ? null :
  await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
const url = process.env.QA_ORIGIN || server.resolvedUrls.local[0];
const sizes = [[320,568], [390,844], [844,390], [768,1024], [1024,1366], [1366,1024], [1440,900]];

async function check(engine) {
  const browser = await engine.launch(engine === chromium ? { args: ["--mute-audio"] } : {});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", req => {
      if (/viper|snake|\.mp4$/i.test(req.url())) errors.push(req.url());
    });
    await page.addInitScript(() => sessionStorage.setItem("signature-orrery", "seen"));
    await page.goto(new URL("/#top", url).href);
    await page.locator("html.lenis .hero-dial").waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const layout = await page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect();
        const name = box("#name"), foot = box(".hero-foot"), dial = box(".hero-dial");
        return [
          document.documentElement.scrollWidth <= innerWidth,
          box("#name span:last-child").width >= document.querySelector("#name span:last-child").scrollWidth,
          name.top > box(".signature").bottom && name.bottom < foot.top,
          Math.abs((dial.left + dial.right) / 2 - innerWidth / 2) < 1,
          dial.bottom < foot.top,
        ];
      });
      assert(layout.every(Boolean), engine.name() + " " + width + "x" + height + " " + layout);
    }

    await page.mouse.move(230, 180);
    await page.waitForFunction(() => document.querySelector(".hero-landscape").style.transform);
    const first = await page.locator("#name").boundingBox();
    await page.mouse.wheel(0, 275);
    await page.waitForFunction(() => scrollY > 200 && Number(getComputedStyle(document.querySelector(".hero-dial")).opacity) < .4);
    const drift = await page.evaluate(() => document.querySelector("#name").getBoundingClientRect().top + scrollY);
    assert(Math.abs(first.y - drift) < 1, "The name moved with the background");
    await page.locator(".signature").click();
    await page.waitForFunction(() => scrollY === 0);
    await page.locator(".scroll-link").click();
    await page.waitForFunction(() => location.hash === "#projects" &&
      Math.abs(document.querySelector("#projects").getBoundingClientRect().top - 68) < 2);
    await page.getByRole("button", { name: "Open carousel" }).click();
    await page.locator("dialog[open]").waitFor();
    const before = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 480);
    await page.keyboard.press("ArrowRight");
    await page.getByRole("heading", { name: "YLACE" }).waitFor();
    assert.equal(await page.evaluate(() => scrollY), before);
    await page.keyboard.press("Escape");
    await page.locator("dialog").waitFor({ state: "detached" });
    await page.locator(".menu-trigger").click();
    await page.locator('#primary-nav a[href="#top"]').click();
    await page.waitForFunction(() => location.hash === "#top" && scrollY === 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("html.lenis").waitFor({ state: "detached" });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator("html.lenis").waitFor({ state: "attached" });
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), sizes.length, "layouts, scroll, anchors, carousel and reduced motion");
  } finally {
    await browser.close();
  }
}

try {
  for (const engine of [chromium, webkit]) await check(engine);
} finally {
  await server?.close();
}
