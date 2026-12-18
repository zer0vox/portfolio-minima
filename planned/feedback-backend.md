# A $0 contact and feedback backend

Proposed for Sumip’s portfolio on 18 December 2026. This is a design for review. Nothing has been provisioned.

## What visitors get

Keep the email link in Contact. Add one small form with two choices. Load the form and spam check on demand so the intro and viper never wait for them.

| Choice | Required | Optional | What happens next |
| --- | --- | --- | --- |
| Contact Sumip | Message and reply email | Name | Sumip receives a private alert and can reply from Gmail. |
| Leave feedback | Message | Project, name, email | Visitors can give feedback without identifying themselves. |

Use the same form for a project-specific link, with the project preselected. Keep feedback private. Avoid file uploads, public reviews, mailing lists and automatic replies in the first release. Show **Message saved** only after storage succeeds. If the service is unavailable, preserve the draft on screen and offer the existing email link.

## Recommended setup

```text
Visitor → POST /api/messages → validate and check Turnstile → Cloudflare D1
                                                                ↑
Private Google Apps Script → authenticated POST /api/notifications
       ↓
Sumip’s Gmail inbox → manual reply to the visitor when requested
```

Use Google Apps Script for owner alerts. The [current domain record](https://raw.githubusercontent.com/is-a-dev/register/main/domains/sumip1.json) points to Pages via CNAME. It does not establish control of the sender DNS records. Cloudflare offers [free sends to verified destinations](https://developers.cloudflare.com/email-service/platform/pricing/), but [onboarding a sender](https://developers.cloudflare.com/email-service/configuration/domains/) requires domain configuration. Revisit that option if a suitable domain is already available. The proposed setup needs no domain purchase or DNS change.

## Free limits and guardrails

| Service | Published free allowance | How we stay within it |
| --- | --- | --- |
| [Pages and Workers](https://developers.cloudflare.com/pages/functions/pricing/) | 100,000 requests per day shared across the account | Keep only the four existing movie paths and two exact API routes dynamic. Count movie range requests as well as form traffic. |
| [D1](https://developers.cloudflare.com/d1/platform/pricing/) | 5 million rows read and 100,000 written daily, 5 GB total, [500 MB per free database](https://developers.cloudflare.com/d1/platform/limits/) | Index pending notifications and timestamps. Limit text size, fetch small batches and purge old records. Index updates also consume writes. |
| [Turnstile](https://developers.cloudflare.com/turnstile/plans/) | Unlimited challenges on Free | One production widget restricted to the portfolio hostnames. Use test keys in preview. |
| [Personal Google Apps Script](https://developers.google.com/apps-script/guides/services/quotas) | 100 email recipients, 20,000 URL fetches and 90 minutes of trigger runtime per day | Check every five minutes, about 288 polls per day. Limit to 20 owner emails per day and check remaining quota. Batch bursts into digests. |

Stay on free plans. Confirm the account plan and shared usage before rollout. If storage or request limits are reached, submissions may be unavailable until capacity returns. Leave the static contact link usable. If only mail is unavailable, stored submissions remain pending. No automatic paid upgrade is part of the plan.

## Implementation order

1. **Preserve the current movie handler.** The build in `scripts/prerender.mjs` generates `dist/_worker.js` and `_routes.json`. [Advanced mode ignores the functions directory](https://developers.cloudflare.com/pages/functions/advanced-mode/). Compose an API dispatcher with `scripts/intro-ranges.js` at build time and keep movie requests independent of D1 and email. Extend `scripts/check-intro-ranges.mjs` to assert exactly four movie paths plus the two API paths and test only MP4s for byte ranges.
2. **Create a private inbox.** Bind separate preview and production [D1 databases](https://developers.cloudflare.com/pages/functions/bindings/). Store an ID, unique submission UUID, timestamp, type, optional project ID, optional name and email, message, notification status, lease expiry and attempt count. Use [bound SQL parameters](https://developers.cloudflare.com/d1/worker-api/prepared-statements/). Start with a 90-day retention period and disclose it at the form. Clean up in bounded daily batches. Gmail copies have a separate lifetime.
3. **Accept submissions.** Allow same-origin JSON POSTs only. Limit the body to 16 KiB and the message to 2,000 characters. Validate project IDs against published projects and reject line breaks in email addresses. Add a honeypot, [server-side Turnstile verification](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) including hostname and action, and a proposed limit of five messages per ten minutes per short-lived keyed visitor hash. Keep raw IPs, tokens and message bodies out of application logs. Renew expired tokens on retry and reuse the submission UUID to prevent duplicate inserts. Return generic responses with `Cache-Control: no-store`.
4. **Connect Gmail.** A private, owner-authorized [five-minute trigger](https://developers.google.com/apps-script/reference/script/clock-trigger-builder) calls the notification endpoint over HTTPS. Authenticate before any database access with a separate high-entropy bearer secret in Cloudflare secrets and private [Script Properties](https://developers.google.com/apps-script/guides/properties). Never send it to the browser or put it in a URL. Do not expose a public inbox or deploy the script as a public web app.
5. **Handle delivery failures.** Claim up to ten pending rows with a short, atomic lease. Use [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app) to send plain text to a fixed owner address only. Use a validated visitor address as Reply-To for single messages. Omit Reply-To for digests. Acknowledge the lease only after the send succeeds. Expired leases can retry. Include stable message IDs because a lost acknowledgement can duplicate an alert. Review persistent failures in D1. Expect roughly five minutes for alerts under normal conditions.
6. **Connect the form** in `src/components/SiteFooter.tsx`. Keep labels visible, support keyboard navigation, announce success and errors, and prevent double submission. Keep the existing email link available with JavaScript disabled.

## Release checks

- Use fake messages and a mail stub in preview. Verify anonymous feedback, contact validation, duplicate retries, invalid or expired challenges, rate limits, unauthorized inbox calls, quota exhaustion, cleanup and recovery from an interrupted send.
- Confirm each production route returns the intended response. Check the four videos, browser caching, silent WebKit playback and absence of form scripts during the intro.
- Before enabling real notifications, authorize the private Google script and verify one owner-only test reaches the intended inbox, including Reply-To behavior. Check whether Gmail surfaces self-sent alerts. Keep preview isolated from production.
- Roll back by disabling the form and trigger, preserving stored submissions and restoring the four original video routes. Keep the direct email link throughout.
