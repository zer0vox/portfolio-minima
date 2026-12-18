# Portfolio inbox

The Contact section loads the form near the viewport. Turnstile runs on submission. The public API returns a site key on GET and accepts same-origin JSON on POST. The private notification endpoint checks its bearer credential before database access. The film handler has no database dependency.

## Configuration

- Use `backend/001-inbox.sql` on separate preview and production D1 databases. The schema can be applied repeatedly. Bind each as `INBOX` in its own Pages environment.
- Set `INBOX_STAGE` to `preview` or `production`. Production requires one of the two live hostnames in `inbox.js`. The Turnstile widget must allow both. Set `TURNSTILE_SITE_KEY` and store `TURNSTILE_SECRET`, `VISITOR_SECRET` and `NOTIFY_SECRET` as distinct Pages secrets. Use random 32-byte values for the latter two. Never share preview credentials with production.
- The private standalone Apps Script uses `google/Inbox.gs` and `google/appsscript.json`. Set its `NOTIFY_SECRET` Script Property to match the production credential. Run `setupInbox` as **dev.sumip.dev@gmail.com** to authorize sending, outbound HTTPS and the five-minute trigger. The account that creates the trigger sends the alerts. The fixed recipient in `makeAlert_` is the same address. Do not publish the script as a web app.
- Setup polls immediately and then every five minutes. Google sends plain text only to the portfolio owner. The sender display name is **Sumip Dev**. Gmail may label self-sent messages as “me” in the inbox list. Contact and feedback go into separate emails when quota permits. A single contact uses the visitor address as Reply-To. A digest lists each reply address. After 20 alerts in a rolling day, subsequent submissions stay queued until capacity returns.
- A successful browser response confirms storage. A Google send acknowledgement confirms handoff to the mail service. Delivery and Gmail inbox placement are separate. If a poll fails, leases expire and later runs can retry. Avoid logging response bodies or forwarding addresses to analytics.

## Operations

### If Google blocks project creation

Check the [Apps Script dashboard](https://script.google.com/home/usersettings) for the Gmail account that owns the portfolio. Its API switch is separate from Google Cloud Console. If the switch is unavailable, a standalone project can also be created in the [Apps Script editor](https://script.google.com/home) without granting third-party API access.

1. In a private, standalone project paste `google/Inbox.gs` into Code.gs. Under Project Settings enable the manifest view, then copy `google/appsscript.json` into the manifest.
2. Add the matching production `NOTIFY_SECRET` under Script Properties. Keep this value out of logs, messages and source files. The timer sends to the fixed owner only.
3. Run `setupInbox` and authorize the outbound requests, mail sending and scheduled trigger. The execution log reports the number of acknowledged messages. Running setup again preserves the existing timer.
4. Confirm the inbox has a new contact and feedback alert using the short reference in each subject. No second form submission is needed to deliver a pending message.

### Verify delivery

In the production D1 console, check timer health and backlog without displaying personal information.

```sql
SELECT datetime(last_poll, 'unixepoch') AS last_poll_utc, available FROM mail_status;
SELECT count(*) AS waiting, max(attempts) AS highest_attempts
FROM messages WHERE notified IS NULL;
```

If the timer stops, review Apps Script executions and reauthorize as necessary. For rotation, update the Pages secret and the matching Script Property, redeploy Pages, then run one poll. To pause delivery, remove the pollInbox trigger. Writes and polls both clear old visitor hashes and delete messages after 90 days in limited batches. Copies in Gmail have a separate lifetime.

## Silent local checks

Use Node 24, Wrangler 4 and the existing Playwright browsers. Execute from the repository root. Use an empty, local persistence directory per run to isolate throttling. The test site key and secret below are Cloudflare’s public dummy values. No mailer runs against this directory.

```powershell
npm run build
node scripts/check-inbox.mjs
$state = ".wrangler/test-" + [guid]::NewGuid().ToString("N")
npx wrangler d1 execute INBOX --config backend/local.jsonc --local --persist-to $state --file backend/001-inbox.sql --yes
npx wrangler pages dev dist --ip 127.0.0.1 --port 8790 --persist-to $state --d1 INBOX=portfolio-inbox-local --binding INBOX_STAGE=preview --binding TURNSTILE_SITE_KEY=1x00000000000000000000AA --binding TURNSTILE_SECRET=1x0000000000000000000000000000000AA --binding VISITOR_SECRET=local-sample --binding NOTIFY_SECRET=local-secret-12345678901234567890123456
```

In another terminal with the local server running, execute the following sequentially.

```powershell
$env:QA_ORIGIN = "http://127.0.0.1:8790"
node scripts/check-contact.mjs
node scripts/check-intro-ranges.mjs
node scripts/check-assets.mjs
node scripts/check-viper-input.mjs
node scripts/check-intro.mjs webkit --tablets --cold
```

The contact suite uses synthetic POSTs only on loopback with the test site key. Against a live host it verifies configuration, authorization, carousel selection, responsive layout, draft separation and browser validation without submitting a message.
