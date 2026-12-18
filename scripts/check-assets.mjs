// Run against Pages locally or set QA_ORIGIN to a deployed site.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { basename, extname } from "node:path";
import { chromium } from "playwright";

const origin = new URL(process.env.QA_ORIGIN || "http://127.0.0.1:8788").origin;
const home = await fetch(origin);
assert.equal(home.status, 200);
const html = await home.text();
const expected = await readFile("dist/index.html", "utf8");
const script = expected.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
assert(script && html.includes(script), "Homepage does not point to the current build");
assert.equal(home.headers.get("cache-control"), "no-cache");
assert(!html.includes("/src/assets/"), "Unresolved URL in prerendered HTML");
const etag = home.headers.get("etag");
// A Pages HTML transformation can remove ETag. In that case no-cache
// still requires a fresh response on the next navigation.
if (etag) {
  const fresh = await fetch(origin, { headers: { "If-None-Match": etag } });
  assert.equal(fresh.status, 304, "HTML should revalidate");
} else {
  assert(process.env.QA_ORIGIN, "Missing ETag from local Pages");
  const fresh = await fetch(origin);
  assert.equal(fresh.status, 200);
  assert((await fresh.text()).includes(script));
}
for (const path of ["/projects", "/assets/unknown.webp", "/Sumip_Chaudhary_CV.pdf"]) {
  const response = await fetch(origin + path);
  assert(!response.headers.get("cache-control")?.includes("immutable"), path);
  if (path === "/projects") {
    assert.equal(response.status, 200);
    assert((await response.text()).includes(script), "SPA fallback used a different build");
  } else {
    if (path.endsWith(".pdf")) assert.equal(response.headers.get("content-type"), "application/pdf");
    await response.arrayBuffer();
  }
}

const outputs = await readdir("dist/assets");
const edgeChecks = [];
for (const file of outputs) {
  const response = await fetch(origin + "/assets/" + file);
  assert.equal(response.status, 200, file);
  const directives = response.headers.get("cache-control")?.split(/,\s*/).sort();
  assert.deepEqual(directives, ["immutable", "max-age=31536000", "public"], file);
  assert(Buffer.from(await response.arrayBuffer()).equals(await readFile("dist/assets/" + file)), file);
  if (response.headers.has("cf-ray") && /^(viper-(scales|motion)|kurten)-/.test(file)) {
    // A second GET from Node goes back to Cloudflare without a browser cache.
    const repeat = await fetch(response.url);
    assert.equal(repeat.status, 200);
    assert(Buffer.from(await repeat.arrayBuffer()).equals(await readFile("dist/assets/" + file)), file);
    const status = r => r.headers.get("cf-cache-status") ?? "unreported";
    const age = repeat.headers.get("age");
    const location = repeat.headers.get("cf-ray")?.split("-").at(-1);
    edgeChecks.push({ file, location, first: status(response), repeat: status(repeat), age });
  }
}
if (edgeChecks.length) {
  console.table(edgeChecks);
  if (edgeChecks.some(r => r.repeat !== "HIT" && r.age == null)) {
    console.warn("Cloudflare did not confirm an edge hit for every sample");
  }
}
const media = new Set();
const fallback = new Set();
let bytes = 0;
for (const source of await readdir("src/assets", { recursive: true })) {
  if (!/\.(webp|bin|woff2)$/.test(source)) continue;
  const ext = extname(source);
  const file = outputs.find(f => f.startsWith(basename(source, ext) + "-") && f.endsWith(ext));
  assert(file, "Missing output for " + source);
  const original = await readFile("src/assets/" + source);
  assert(original.equals(await readFile("dist/assets/" + file)), "Changed bytes for " + source);
  if (/^viper-(idle|exit)-/.test(file)) {
    fallback.add("/assets/" + file);
  } else if (ext !== ".woff2") {
    media.add("/assets/" + file);
    bytes += original.length;
  }
}
console.log(`PASS ${origin} ${outputs.length} cache rules, HTML ${etag ? "304" : "200 without ETag"}, SPA fallback, CV and lossless assets`);

const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio"] });
try {
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
  // Request interception disables the browser's HTTP cache. Use actual
  // navigations and Resource Timing to measure the second visit.
  for (const visit of ["cold", "warm"]) {
    const requestedMovies = new Set();
    const recordMovie = req => {
      if (req.url().endsWith(".mp4")) requestedMovies.add(new URL(req.url()).pathname);
    };
    page.on("request", recordMovie);
    await page.goto(origin);
    await page.waitForSelector(".viper canvas[data-ready]");
    page.off("request", recordMovie);
    assert.equal(requestedMovies.size, visit === "cold" ? 1 : 0, visit + " visit movie requests");
    if (visit === "cold") assert.match([...requestedMovies][0], /\/intro-desktop-/);
    await page.evaluate(() => document.fonts.ready);
    const poster = await page.locator(".viper img").evaluate(img => img.currentSrc);
    assert.equal(poster, await page.locator('link[rel=preload][as=image]').evaluate(link => link.href));
    const grid = page.locator(".project-grid img");
    const covers = await grid.evaluateAll(images => images.map(img => img.src));
    assert.equal(new Set(covers).size, 6);
    await page.locator(".view-projects").click();
    for (const cover of covers) {
      const shown = await page.locator("dialog article img").evaluate(async img => {
        await img.decode();
        return img.currentSrc;
      });
      assert.equal(shown, cover);
      await page.locator('button[aria-label="Next project"]').click();
    }
    await page.keyboard.press("Escape");
    for (const img of await grid.all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(el => el.decode());
    }
    const resources = await page.evaluate(() => performance.getEntriesByType("resource")
      .map(entry => ({ path: new URL(entry.name).pathname, transferred: entry.transferSize })));
    assert(!resources.some(entry => fallback.has(entry.path)), "3D page downloaded fallback clips");
    for (const path of media) {
      const entries = resources.filter(entry => entry.path === path);
      assert(entries.length, "Never loaded " + path);
      const transfers = entries.filter(entry => entry.transferred > 0);
      assert.equal(transfers.length, visit === "cold" ? 1 : 0, visit + " " + path);
    }
    console.log(`PASS ${visit} visit, ${media.size} snake and project assets, ${visit === "cold" ? bytes : 0} source bytes fetched`);
    await page.goto("about:blank");
  }
  assert.deepEqual(errors, []);
  const reduced = await browser.newPage({ reducedMotion: "reduce" });
  const requested = [];
  reduced.on("request", request => requested.push(new URL(request.url()).pathname));
  await reduced.goto(origin);
  await reduced.locator(".viper img").evaluate(img => img.decode());
  await reduced.locator(".view-projects").click();
  await reduced.locator("dialog[open]").waitFor();
  assert(!requested.some(url => /\/assets\/viper(Scene|-)/.test(url)), "Unneeded animation download");
  console.log("PASS reduced motion uses the poster and skips the 3D scene");
} finally {
  await browser.close();
}
