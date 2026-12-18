const json = (status, body = {}) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const encoder = new TextEncoder();
const maxBytes = 16384;
const live = new Set(["sumip1.is-a.dev", "portfolio-minima.pages.dev"]);

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const buf = new Uint8Array(maxBytes);
  let used = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (used + value.length > maxBytes) {
        await reader.cancel();
        return null;
      }
      buf.set(value, used);
      used += value.length;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(0, used)));
  } catch {
    return null;
  }
}

async function matchesSecret(request, key) {
  const header = request.headers.get("Authorization");
  if (!key || key.length < 32 || !header || header.length > 256) return false;
  const digest = value => crypto.subtle.digest("SHA-256", encoder.encode(value));
  const [a, b] = await Promise.all([digest(header), digest("Bearer " + key)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

async function fingerprint(request, secret) {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(ip));
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

async function save(request, env, data, projects, now) {
  const { id, kind, project = "", token, website } = data;
  if (website || typeof id !== "string" || !uuid.test(id) ||
      !["feedback", "contact"].includes(kind) || typeof project !== "string" ||
      (project && (kind !== "feedback" || !projects.includes(project))) ||
      typeof token !== "string" || !token || token.length > 2048) return json(400);
  const fields = [data.name ?? "", data.email ?? "", data.message];
  if (fields.some(field => typeof field !== "string" || field.includes("\0"))) return json(400);
  const [name, email, message] = fields.map(v => v.trim());
  if (name.length > 80 || /[\r\n]/.test(name) || !message || message.length > 2000 ||
      (kind === "contact" && !email) || email.length > 254 ||
      (email && !/^[a-z0-9.!#$%&'*+/=?^_{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email))) return json(400);

  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return json(503);
  const check = await response.json();
  const host = new URL(request.url).hostname;
  if (!check.success || (env.INBOX_STAGE === "production" &&
      (check.hostname !== host || check.action !== "portfolio"))) return json(403);

  const visitor = await fingerprint(request, env.VISITOR_SECRET);
  // One statement serializes the quota check and the insert, even for simultaneous POSTs.
  const insert = env.INBOX.prepare(`
    INSERT OR IGNORE INTO messages(id, created, kind, project, name, email, message, visitor)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM messages WHERE visitor = ? AND created > ?) < 5
  `).bind(id, now, kind, project, name, email, message, visitor, visitor, now - 600);
  const [result] = await env.INBOX.batch([insert, ...cleanup(env.INBOX, now)]);
  if (result.meta.changes === 1) return json(201, { saved: true });
  const prior = await env.INBOX.prepare("SELECT kind, project, name, email, message FROM messages WHERE id = ?")
    .bind(id).first();
  if (!prior) return json(429);
  if (prior.kind !== kind || prior.project !== project || prior.name !== name ||
      prior.email !== email || prior.message !== message) return json(409);
  return json(200, { saved: true });
}

// Run on both writes and timer polls, so a mailer outage does not stop cleanup.
function cleanup(db, now) {
  return [
    db.prepare("UPDATE messages SET visitor = NULL WHERE id IN (SELECT id FROM messages WHERE visitor IS NOT NULL AND created <= ? LIMIT 500)").bind(now - 600),
    db.prepare("DELETE FROM messages WHERE id IN (SELECT id FROM messages WHERE created <= ? LIMIT 500)").bind(now - 90 * 86400),
  ];
}

async function notify(db, data, now) {
  if (data.action === "ack" && typeof data.lease === "string" && uuid.test(data.lease)) {
    const ack = await db.prepare("UPDATE messages SET notified = ?, lease = NULL WHERE lease = ?")
      .bind(now, data.lease).run();
    return json(200, { acknowledged: ack.meta.changes });
  }
  if (data.action !== "poll" || typeof data.available !== "boolean") return json(400);
  // The timer also maintains the inbox when the owner's daily send quota is spent.
  const statements = [
    ...cleanup(db, now),
    db.prepare("INSERT OR REPLACE INTO mail_status(id, last_poll, available) VALUES(1, ?, ?)").bind(now, Number(data.available)),
  ];
  const lease = crypto.randomUUID();
  if (data.available) {
    statements.push(db.prepare(`
      UPDATE messages SET lease = ?, attempts = attempts + 1,
        retry_at = ? + min(3600, 600 * (attempts + 1))
      WHERE id IN (SELECT id FROM messages WHERE notified IS NULL AND retry_at <= ?
        ORDER BY retry_at, created LIMIT 10)
      RETURNING id, created, kind, project, name, email, message
    `).bind(lease, now, now));
  }
  const batches = await db.batch(statements);
  const messages = data.available ? batches.at(-1).results : [];
  return json(200, { lease: messages.length ? lease : null, messages });
}

export async function handleInbox(request, env, projects) {
  const { pathname, origin, hostname } = new URL(request.url);
  const privateRoute = pathname === "/api/notifications";
  const production = env.INBOX_STAGE === "production";
  if (!env.INBOX || !["production", "preview"].includes(env.INBOX_STAGE) ||
      production !== live.has(hostname)) return json(503);
  try {
    if (privateRoute) {
      if (!await matchesSecret(request, env.NOTIFY_SECRET)) return json(401);
    } else {
      if (!env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET || !env.VISITOR_SECRET ||
          (production && env.TURNSTILE_SITE_KEY.startsWith("1x0000"))) return json(503);
      if (request.method === "GET") return json(200, { siteKey: env.TURNSTILE_SITE_KEY });
      if (request.headers.get("Origin") !== origin) return json(403);
    }
    if (request.method !== "POST") return json(405);
    if (!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type") ?? "")) return json(415);
    if (Number(request.headers.get("Content-Length")) > maxBytes) return json(413);
    const data = await readBody(request);
    if (!data || typeof data !== "object" || Array.isArray(data)) return json(400);
    const now = Math.floor(Date.now() / 1000);
    return privateRoute ? await notify(env.INBOX, data, now) : await save(request, env, data, projects, now);
  } catch {
    return json(503);
  }
}
