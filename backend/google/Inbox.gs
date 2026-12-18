// Private, standalone Apps Script. Run setupInbox once as the portfolio owner.
// No public web app, incoming email access, or user-controlled recipient.
function setupInbox() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("NOTIFY_SECRET") && typeof initialKey_ === "function") {
    props.setProperty("NOTIFY_SECRET", initialKey_());
  }
  if (!props.getProperty("NOTIFY_SECRET")) throw new Error("Missing NOTIFY_SECRET in Script Properties.");
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "pollInbox")) {
    ScriptApp.newTrigger("pollInbox").timeBased().everyMinutes(5).create();
  }
  console.log("Portfolio inbox timer installed.");
}

function inboxRequest_(body) {
  const key = PropertiesService.getScriptProperties().getProperty("NOTIFY_SECRET");
  if (!key) throw new Error("Missing notification key.");
  const response = UrlFetchApp.fetch("https://sumip1.is-a.dev/api/notifications", {
    method: "post", contentType: "application/json", payload: JSON.stringify(body),
    headers: { Authorization: "Bearer " + key }, muteHttpExceptions: true, followRedirects: false,
  });
  if (response.getResponseCode() !== 200) throw new Error("Inbox request failed (" + response.getResponseCode() + ").");
  return JSON.parse(response.getContentText());
}

function makeAlert_(items) {
  const one = items.length === 1 ? items[0] : null;
  const title = item => (item.kind === "contact" ? "Contact" : "Feedback") +
    (item.project ? " · " + item.project : "") + " · " + item.id.slice(0, 8);
  const email = {
    to: "sumip780@gmail.com",
    subject: "[Portfolio] " + (one ? title(one) : items.length + " new messages"),
    name: "Portfolio inbox",
    body: items.map(item => [
      title(item), new Date(item.created * 1000).toISOString(),
      item.name || "No name provided", item.email || "No reply address",
      "", item.message,
    ].join("\n")).join("\n\n——————————\n\n"),
  };
  if (one && one.email && !/[\r\n,;]/.test(one.email)) email.replyTo = one.email;
  return email;
}

function pollInbox() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    // Keep a rolling limit even across the Google account's quota reset.
    const now = Date.now();
    const sent = JSON.parse(props.getProperty("SENT") || "[]").filter(t => now - t < 86400000);
    const available = sent.length < 20 && MailApp.getRemainingDailyQuota() > 0;
    const batch = inboxRequest_({ action: "poll", available });
    if (!available || !batch.messages.length) return;
    // An interrupted acknowledgement should not send the same alert twice.
    const seen = JSON.parse(props.getProperty("RECENT_IDS") || "[]");
    const fresh = batch.messages.filter(item => !seen.includes(item.id));
    if (fresh.length) {
      MailApp.sendEmail(makeAlert_(fresh));
      props.setProperties({
        SENT: JSON.stringify([...sent, now]),
        RECENT_IDS: JSON.stringify([...seen, ...fresh.map(item => item.id)].slice(-200)),
      });
    }
    const ack = inboxRequest_({ action: "ack", lease: batch.lease });
    if (ack.acknowledged !== batch.messages.length) throw new Error("Inbox lease expired.");
  } finally {
    lock.releaseLock();
  }
}
