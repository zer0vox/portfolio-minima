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
assert(!outputs.some(name => /viper|snake/i.test(name)), "Found retired hero assets");
assert(!/viper|snake/i.test(html), "Found retired hero markup");
const edgeChecks = [];
for (const file of outputs) {
  const response = await fetch(origin + "/assets/" + file);
  assert.equal(response.status, 200, file);
  const directives = response.headers.get("cache-control")?.split(/,\s*/).sort();
  assert.deepEqual(directives, ["immutable", "max-age=31536000", "public"], file);
  assert(!response.headers.has("set-cookie"), "Cookie on public asset " + file);
  const original = await readFile("dist/assets/" + file);
  assert(Buffer.from(await response.arrayBuffer()).equals(original), file);
  if (response.headers.has("cf-ray")) {
    // Exercise each Pages cache key again outside the browser. Use a small
    // playback probe for movies to avoid downloading four full films twice.
    const movie = file.endsWith(".mp4");
    const repeat = await fetch(response.url, movie ? { headers: { Range: "bytes=0-1" } } : {});
    assert.equal(repeat.status, movie ? 206 : 200, file);
    const expectedBytes = movie ? original.subarray(0, 2) : original;
    assert(Buffer.from(await repeat.arrayBuffer()).equals(expectedBytes), file);
    edgeChecks.push({
      file, location: repeat.headers.get("cf-ray")?.split("-").at(-1),
      first: response.headers.get("cf-cache-status"),
      repeat: repeat.headers.get("cf-cache-status"), age: repeat.headers.get("age"),
    });
  }

  // A 304 validates the client's copy independently of the CDN's hit status.
  const tag = response.headers.get("etag");
  assert(tag, "Missing ETag on " + file);
  const fresh = await fetch(response.url, { headers: { "If-None-Match": tag } });
  assert.equal(fresh.status, 304, "Failed revalidation for " + file);
  assert.equal((await fresh.arrayBuffer()).byteLength, 0, file);
}
console.log(`PASS ${outputs.length} asset ETags revalidated with 304 and empty bodies`);
if (edgeChecks.length) {
  const hidden = edgeChecks.filter(r => r.repeat == null && r.age == null);
  if (hidden.length) {
    const locations = [...new Set(hidden.map(r => r.location))].join(", ");
    console.log(`INFO ${locations} omitted CF-Cache-Status and Age on ${hidden.length}/${edgeChecks.length} repeat GETs.`,
      "Run npm run qa:cdn with the same QA_ORIGIN to check Pages cache lookups in account analytics.");
  }
  if (hidden.length !== edgeChecks.length || edgeChecks.some(r => r.first)) console.table(edgeChecks);
  const unexpected = edgeChecks.filter(r => r.repeat && !["HIT", "REVALIDATED"].includes(r.repeat));
  if (unexpected.length) console.warn("Review Cloudflare cache status on repeat GETs", unexpected);
}
const media = new Set();
let bytes = 0;
for (const source of await readdir("src/assets", { recursive: true })) {
  if (!/\.(webp|bin|woff2)$/.test(source) || source.includes("viper")) continue;
  const ext = extname(source);
  const file = outputs.find(f => f.startsWith(basename(source, ext) + "-") && f.endsWith(ext));
  assert(file, "Missing output for " + source);
  const original = await readFile("src/assets/" + source);
  assert(original.equals(await readFile("dist/assets/" + file)), "Changed bytes for " + source);
  if (ext !== ".woff2" && source !== "night-portrait.webp") {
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
    await page.waitForSelector("html.lenis .hero-dial");
    page.off("request", recordMovie);
    assert.equal(requestedMovies.size, visit === "cold" ? 1 : 0, visit + " visit movie requests");
    if (visit === "cold") assert.match([...requestedMovies][0], /\/intro-desktop-/);
    await page.evaluate(() => document.fonts.ready);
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
    assert(!resources.some(({path}) => /viper|snake|night-portrait/i.test(path)), "Unused media download");
    for (const path of media) {
      const entries = resources.filter(entry => entry.path === path);
      assert(entries.length, "Never loaded " + path);
      const transfers = entries.filter(entry => entry.transferred > 0);
      assert.equal(transfers.length, visit === "cold" ? 1 : 0, visit + " " + path);
    }
    console.log(`PASS ${visit} visit, ${media.size} landscape and project assets, ${visit === "cold" ? bytes : 0} source bytes fetched`);
    await page.goto("about:blank");
  }
  assert.deepEqual(errors, []);
  const reduced = await browser.newPage({ reducedMotion: "reduce" });
  const requested = [];
  reduced.on("request", request => requested.push(new URL(request.url()).pathname));
  await reduced.goto(origin);
  await reduced.locator(".hero-dial").waitFor();
  await reduced.locator(".view-projects").click();
  await reduced.locator("dialog[open]").waitFor();
  assert(!requested.some(url => /viper|\/motion-|\.mp4$/i.test(url)), "Unneeded animation download");
  console.log("PASS reduced motion skips the film and scroll animations");
} finally {
  await browser.close();
}
