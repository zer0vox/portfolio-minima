// Local mock data only. A deployed origin gets read-only UI and access checks.
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";

const origin = new URL(process.env.QA_ORIGIN || "http://127.0.0.1:8790").origin;
const local = new URL(origin).hostname === "127.0.0.1";
const address = "dev.sumip.dev@gmail.com";
const config = await fetch(origin + "/api/messages");
assert.equal(config.status, 200);
assert.equal(config.headers.get("cache-control"), "no-store");
const settings = await config.json();
assert.deepEqual(Object.keys(settings), ["siteKey"]);
if (local) assert.equal(settings.siteKey, "1x00000000000000000000AA");
else assert(!settings.siteKey.startsWith("1x0000"));
const notifications = await fetch(origin + "/api/notifications");
assert.equal(notifications.status, 401);
assert.equal(notifications.headers.get("cache-control"), "no-store");
for (const [engine, width, height, theme] of [
  [chromium, 1280, 820, "dark"], [webkit, 390, 844, "light"],
  [webkit, 1024, 1366, "light"], [chromium, 320, 660, "dark"],
]) {
  const browser = await engine.launch(engine === chromium ? { args: ["--mute-audio"] } : {});
  try {
    const page = await browser.newPage({
      viewport: { width, height }, reducedMotion: "reduce",
      isMobile: width <= 1024, hasTouch: width <= 1024,
    });
    const errors = [];
    const requests = [];
    page.on("request", r => requests.push(r.url()));
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(t => localStorage.setItem("theme", t), theme);
    await page.goto(origin + "/#projects");
    await page.locator(".view-projects").click();
    await page.locator("dialog[open] button[aria-label='Next project']").click();
    await page.getByRole("button", { name: "Leave feedback" }).click();
    const form = page.locator(".inbox");
    const modes = form.locator(".inbox-modes button");
    await form.locator("select").waitFor();
    const contact = page.locator('.contact-address a[href^="mailto:"]');
    assert.equal(await contact.getAttribute("href"), "mailto:" + address);
    assert.equal((await contact.innerText()).trim(), address);
    assert.equal(await form.locator("select").inputValue(), "YLACE");
    assert.equal(await form.locator("option").count(), 7);
    assert(await form.locator("select").evaluate(el => el.getBoundingClientRect().top > 58));
    assert(!requests.some(url => /turnstile|\/api\/messages|\.mp4/.test(url)));
    assert(!await page.locator("dialog[open]").count());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const message = form.locator("textarea");
    const email = form.locator("input[type=email]");
    await message.fill("QA feedback");
    await modes.first().click();
    assert.equal(await message.inputValue(), "");
    await message.fill("QA contact");
    await form.locator("[type=submit]").click();
    assert(await email.evaluate(el => el.validity.valueMissing));
    await email.fill("test@example.org");
    await modes.last().click();
    assert.equal(await email.inputValue(), "");
    assert.equal(await message.inputValue(), "QA feedback");
    assert.equal(await form.locator("select").inputValue(), "YLACE");
    if (local && width >= 390 && width !== 1024) {
      if (width === 1280) await modes.first().click();
      const submit = form.locator("button[type=submit]");
      await page.route("**/api/messages", route => route.fulfill({ status: 503 }), { times: 1 });
      await submit.click();
      await form.locator('[role="alert"]').waitFor();
      assert.equal(await form.locator('[role="alert"] a').getAttribute("href"), "mailto:" + address);
      assert((await message.inputValue()).startsWith("QA "));
      const received = page.waitForResponse(res => res.url().endsWith("/api/messages") && res.request().method() === "POST",
        { timeout: 30000 });
      await submit.click();
      const result = await received;
      const submitted = result.request().postDataJSON();
      assert.equal(submitted.kind, width === 1280 ? "contact" : "feedback");
      assert.equal(submitted.email, width === 1280 ? "test@example.org" : "");
      assert.equal(result.status(), 201);
      await form.locator('[role="status"]').waitFor();
      await form.getByText("Write another").click();
      assert.equal(await message.inputValue(), "");
    }
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), width, theme, "carousel, drafts, validation, layout", local && [390,1280].includes(width) ? "and D1 save" : "");
  } finally {
    await browser.close();
  }
}
