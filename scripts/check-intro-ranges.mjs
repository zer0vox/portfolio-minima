// Exercise real Pages delivery without playing media or changing system audio.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const origin = process.env.QA_ORIGIN || "http://127.0.0.1:8788";
const routes = JSON.parse(await readFile("dist/_routes.json", "utf8"));
const movies = routes.include.filter(path => path.endsWith(".mp4"));
assert.equal(movies.length, 4);
assert.deepEqual(routes.include, [...movies, "/api/messages", "/api/notifications"]);
for (const path of movies) {
  assert.match(path, /^\/assets\/intro-[\w-]+\.mp4$/);
  const bytes = await readFile("dist" + path);
  const size = bytes.length;
  const url = new URL(path, origin);
  for (const [range, start, end] of [
    ["0-1", 0, 1],
    ["0-", 0, size - 1],
    ["8294400-8298495", 8294400, 8298495],
    [size - 97 + "-", size - 97, size - 1],
    ["-512", size - 512, size - 1],
  ]) {
    const response = await fetch(url, { headers: { Range: "bytes=" + range } });
    assert.equal(response.status, 206, path + " " + range);
    assert.equal(response.headers.get("accept-ranges"), "bytes");
    assert.equal(response.headers.get("content-range"), `bytes ${start}-${end}/${size}`);
    assert.equal(Number(response.headers.get("content-length")), end - start + 1);
    assert.match(response.headers.get("cache-control"), /immutable/);
    assert(Buffer.from(await response.arrayBuffer()).equals(bytes.subarray(start, end + 1)));
  }
  const past = await fetch(url, { headers: { Range: "bytes=" + size + "-" } });
  assert.equal(past.status, 416);
  assert.equal(past.headers.get("cache-control"), "no-store");
  assert.equal(past.headers.get("content-range"), "bytes */" + size);
  console.log("PASS", url.hostname, path, "probe, full stream, middle, open end, suffix, past end");
}
