// Isolated, in-memory tests. No network, live mail, persistent D1 records or credentials.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { timingSafeEqual } from "node:crypto";
import vm from "node:vm";
import { handleInbox } from "../backend/inbox.js";

const db = new DatabaseSync(":memory:");
db.exec(await readFile("backend/001-inbox.sql", "utf8"));
const D1 = {
  prepare(sql) {
    const stmt = db.prepare(sql);
    return { bind(...values) {
      return {
        first: () => stmt.get(...values),
        run: () => ({ meta: stmt.run(...values) }),
        all: () => {
          const results = stmt.all(...values);
          return { results, meta: db.prepare("SELECT changes() AS changes").get() };
        },
      };
    } };
  },
  batch: statements => statements.map(stmt => stmt.all()),
};
crypto.subtle.timingSafeEqual ??= timingSafeEqual;
const host = "sumip1.is-a.dev";
const origin = "https://" + host;
const env = { INBOX_STAGE: "production", TURNSTILE_SECRET: "stub", TURNSTILE_SITE_KEY: "stub",
  INBOX: D1, VISITOR_SECRET: "stub", NOTIFY_SECRET: crypto.randomUUID() };
let verification = { success: true, hostname: host, action: "portfolio" };
globalThis.fetch = async url => {
  assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  return Response.json(verification);
};
function post(data, path = "messages", headers = {}) {
  return handleInbox(new Request(origin + "/api/" + path, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json", ...headers },
    body: JSON.stringify(data),
  }), env, ["YLACE"]);
}
const poll = { action: "poll", available: true };
const notify = (data = poll) => post(data, "notifications", { Authorization: "Bearer " + env.NOTIFY_SECRET });
const sample = { id: crypto.randomUUID(), kind: "feedback", message: "Test message", token: "stub", project: "YLACE" };
const check = async (promise, status) => {
  const response = await promise;
  assert.equal(response.status, status);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  return response.json();
};
await check(post(poll, "notifications"), 401);
await check(post(poll, "notifications", { Authorization: "Bearer invalid" }), 401);
await check(post(sample, "messages", { Origin: "https://example.net" }), 403);
await check(post(sample, "messages", { "Content-Type": "text/plain" }), 415);
for (const bad of [{ kind: "contact", project: "" }, { email: "a@b.com\r\nBcc: z@x.com" },
  { message: " " }, { message: "x".repeat(2001) }, { website: "spam" }, { project: "hidden" },
  { token: "" }, { id: "bad" }, { kind: "other" }]) await check(post({ ...sample, ...bad }), 400);
for (const bad of [{ success: false }, { hostname: "bad" }, { action: "wrong" }]) {
  const saved = verification;
  verification = { ...saved, ...bad };
  await check(post(sample), 403);
  verification = saved;
}
assert.equal((await check(notify(), 200)).messages.length, 0);
await check(post(sample), 201);
await check(post(sample), 200);
await check(post({ ...sample, message: "Changed" }), 409);
const statuses = await Promise.all(Array.from({ length: 8 }, async () => (await post({
  ...sample, id: crypto.randomUUID(), kind: "contact", email: "guest@example.org", project: "",
})).status));
assert.deepEqual(statuses.sort(), [201, 201, 201, 201, 429, 429, 429, 429]);
assert.equal((await check(notify({ ...poll, available: false }), 200)).messages.length, 0);
const batch = await check(notify(), 200);
assert.equal(batch.messages.length, 5);
assert(!("visitor" in batch.messages[0]));
assert.equal((await check(notify(), 200)).messages.length, 0);
db.exec("UPDATE messages SET retry_at = 0");
const retry = await check(notify(), 200);
assert.equal(retry.messages.length, 5);
for (const [lease, count] of [[batch.lease, 0], [retry.lease, 5], [retry.lease, 0]]) {
  assert.equal((await check(notify({ action: "ack", lease }), 200)).acknowledged, count);
}
db.exec("UPDATE messages SET created = created - 601");
await check(notify(), 200);
assert.equal(db.prepare("SELECT COUNT(visitor) as n FROM messages").get().n, 0);
db.exec("UPDATE messages SET created = created - 90 * 86400");
await check(notify(), 200);
assert.equal(db.prepare("SELECT COUNT(*) as n FROM messages").get().n, 0);
db.close();
console.log("PASS validation, Turnstile, authorization, idempotency, throttling, lease expiry, ack, retention");

const props = {};
const sent = [];
let quota = 10, ackFail = true, failSend = false;
const letter = { ...sample, created: 1, email: "guest@example.org" };
let messages = [letter];
const sandbox = vm.createContext({
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  PropertiesService: { getScriptProperties: () => ({
    getProperty: key => props[key], setProperties: values => Object.assign(props, values),
  }) },
  MailApp: { getRemainingDailyQuota: () => quota, sendEmail: mail => {
    if (failSend) throw new Error("Mail unavailable");
    sent.push(mail);
  } },
});
vm.runInContext(await readFile("backend/google/Inbox.gs", "utf8"), sandbox);
sandbox.inboxRequest_ = payload => {
  if (payload.action === "poll") return { messages, lease: "abc" };
  if (ackFail) throw new Error("Lost acknowledgement");
  return { acknowledged: messages.length };
};
assert.throws(() => sandbox.pollInbox(), /Lost acknowledgement/);
assert.equal(sent[0].to, "sumip780@gmail.com");
assert.equal(sent[0].replyTo, letter.email);
ackFail = false;
sandbox.pollInbox();
assert.equal(sent.length, 1);
messages = [1, 2].map(() => ({ ...letter, id: crypto.randomUUID() }));
quota = 0;
sandbox.pollInbox();
assert.equal(sent.length, 1);
quota = 10;
failSend = true;
assert.throws(() => sandbox.pollInbox(), /Mail unavailable/);
failSend = false;
sandbox.pollInbox();
assert.equal(sent.length, 2);
assert(!sent[1].replyTo);
assert.equal(sent[1].to, sent[0].to);
props.SENT = JSON.stringify(Array(20).fill(Date.now()));
messages = [{ ...letter, id: crypto.randomUUID() }];
sandbox.pollInbox();
assert.equal(sent.length, 2);
console.log("PASS stub mail only, fixed recipient, reply address, digest, retry, duplicate suppression and quotas");
