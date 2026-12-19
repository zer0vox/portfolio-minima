// Read-only Cloudflare account analytics for the current Pages build. Run
// after qa:assets. Counts can be sampled and delayed, unlike HTTP headers.
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, QA_ORIGIN } = process.env;
assert(account && token, "Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN with Analytics Read access");
const host = new URL(QA_ORIGIN || "https://sumip1.is-a.dev").hostname;
const assets = (await readdir("dist/assets")).map(file => "/assets/" + file);
const paths = [...assets, "/api/messages", "/api/notifications"];
const until = new Date();
const from = new Date(until.getTime() - 30 * 60 * 1000);

// Pages reports its cache lookups separately from visitor responses.
// A cache.match miss may have an internal 504 even when the visitor got a 200.
const query = `query SiteCache($account: string!, $host: string!, $paths: [string!]!, $from: Time!, $until: Time!) {
  viewer {
    accounts(filter: {accountTag: $account}) {
      httpRequestsAdaptiveGroups(limit: 500, filter: {
        clientRequestHTTPHost: $host, clientRequestPath_in: $paths,
        datetime_geq: $from, datetime_lt: $until
      }) {
        count
        dimensions { requestSource clientRequestPath cacheStatus edgeResponseStatus }
      }
    }
  }
}`;
const response = await fetch("https://api.cloudflare.com/client/v4/graphql", {
  method: "POST",
  redirect: "error",
  headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
  body: JSON.stringify({ query, variables: { account, host, paths, from, until } }),
});
assert(response.ok, "Cloudflare analytics HTTP " + response.status);
const { data, errors } = await response.json();
if (errors?.length) throw new Error(errors.map(e => e.message).join(", "));
const rows = data.viewer.accounts[0]?.httpRequestsAdaptiveGroups;
assert(rows?.length, "No analytics yet. Check the host and account, then retry after ingestion.");
assert(rows.length < 500, "Incomplete analytics results. Narrow the time window.");
const hits = new Set();
let misses = 0, hitCount = 0, failures = 0;
for (const { count, dimensions: d } of rows) {
  if (d.requestSource === "eyeball" && d.edgeResponseStatus >= 500) failures += count;
  if (d.clientRequestPath.startsWith("/api/")) {
    assert.notEqual(d.cacheStatus, "hit", "Unexpected cache hit on " + d.clientRequestPath);
    continue;
  }
  if (d.requestSource !== "edgeWorkerCacheAPI") continue;
  if (d.cacheStatus === "hit") {
    hits.add(d.clientRequestPath);
    hitCount += count;
  } else if (d.cacheStatus === "miss") {
    misses += count;
  }
}
console.log(host, from.toISOString(), "to", until.toISOString());
console.log(`Observed ${hitCount} internal cache hits, ${misses} misses and ${failures} visitor 5xx responses`);
const missing = assets.filter(path => !hits.has(path));
if (missing.length) console.warn("No hit observed for", missing);
assert.equal(failures, 0, "Investigate visitor errors");
assert(!missing.length, "Incomplete cache evidence. Check the deployed build, traffic and analytics delay.");
console.log(`PASS Cloudflare reported hits for ${hits.size}/${assets.length} current assets`);
