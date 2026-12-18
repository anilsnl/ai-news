# Notifications (web push via Firebase Cloud Messaging)

- Firebase project: `ainews-e2450`. Web app config is public and lives in `scripts/push-entry.js` (bundled to `public/push.js` by `scripts/build-push.sh`). Firebase Analytics is not used there; Google Analytics is loaded separately by app.js only after cookie consent.
- Web Push certificate (VAPID public key) is in `public/app.js` (`VAPID`).
- Readers: only in the app added to the home screen, Settings → Notifications. The page asks for permission on that tap, gets an FCM token, and POSTs `{token, lang}` to `/api/push` (`{token, off:true}` to stop). Language changes move the subscription.
- D1: `push_subs` (token, lang, topic_ok) and `push_log` (what was sent), migration 0011.
- Cron (`runPush` in `src/push.js`, every 15 min, third after the stats rollup and org-tag linking, see docs/ROUTINES.md): puts new tokens on topic `news-<lang>`, then picks at most one notification per language per run with the sending rules below. Messages are data-only; `public/sw.js` saves them in the on-device inbox, shows them and opens the link.
- D1 columns for the rules (migration 0014): `articles.push_alert` (1 = the routine marked a push alert, docs/EDITORIAL.md "Push alerts"), `daily_digests.push` (NULL auto, 1 send, 0 skip).

## Sending rules (owner, 2026-12-18)

- **At most 2 notifications a day** per language, every kind together, counted by the local day of that language's zone.
- **Daily summary first:** it is the default notification. One of the two slots stays free for it until it has gone out, so on a normal day at most one other notification goes out. Sent when published with `push` NULL and 3+ items, or `push = 1`; never with `push = 0`. Fresh for 16 hours, so an evening summary that misses the window goes out at 09:00 the next morning.
- **Push alert:** a published story with `push_alert = 1`, created in D1 in the last 12 hours and with a source date (`published_at`) in the last 48 hours (src/push.js `FRESH_H`), so an old story written late never goes out as an alert. The routine decides with the decision tree in docs/EDITORIAL.md; featuring alone sends nothing (until 2026-12-18 every featured story was sent).
- **Weekly digest:** after the Sunday routine publishes it (fresh for 36 hours). It uses the same free slot as an alert, so it counts toward the 2.
- **Quiet hours:** sends only between 09:00 and 21:30 local time. Topics cannot know each reader's own clock, so each language uses its main zone: tr Europe/Istanbul, en Europe/London, de Europe/Berlin. Outside the window nothing is sent and nothing is queried after the topic step.
- `push_log.ref` is `<lang>:<id>` from 2026-12-18 on (older rows have no prefix and count for every language). Kinds: `daily`, `alert`, `weekly`; `<kind>-skip` rows mean there was no text in that language and do not count. Failed sends (`status` starting with `error`) do not count either and are not retried.
- The rule function `pick()` is pure and exported, so it can be tested without D1.

## Inbox on the device

- `public/sw.js` writes every notification into IndexedDB `ai-inbox` (store `items`, key = the notification tag) before showing it, so it is kept even if the notification is never opened. At most 60 items.
- `public/app.js`: bell in the header (shown when the inbox has items or notifications are on) with the unread count; the app icon badge follows the same count where the system supports it. Opening the page a notification points to, or tapping it in the list or as a notification, marks it read. "Mark all as read" and "Clear list" on the page.
- Page: `/tr/bildirimler`, `/en/notifications`, `/de/mitteilungen` (noindex, same HTML for everyone, the list is filled in the browser). Nothing about the inbox reaches the server, so it costs no Worker requests or D1 rows. Read marks do not sync between devices, and removing the app clears the list.

- Nothing is sent until the secret `FCM_SA` exists.

## Turning sending on (owner, once)

1. Firebase console → Project settings → Service accounts → Generate new private key (downloads a JSON file). Keep it private; never paste it in chat or commit it.
2. Cloudflare dashboard → Workers & Pages → `ai-news` → Settings → Variables and Secrets → Add → type Secret, name `FCM_SA`, value = the whole JSON file content → Deploy.
   (Or from a terminal: `npx wrangler secret put FCM_SA < service-account.json` in the repo.)
3. The next cron run (within 15 minutes) moves waiting subscriptions onto their topics. Check `SELECT * FROM push_log` in D1 after the next daily summary, push alert or weekly digest. (Done: `FCM_SA` is on production since 2026-12-18.)

The routine decides two things only: `push_alert` on a story that passes the decision tree, and `daily_digests.push` when the automatic choice is wrong. The weekly digest is sent after it is published.

## Asking the reader
- Settings has the switch (installed app only).
- The installed app also asks once, after the cookie banner is answered or not needed and after the first-run interests sheet (docs/PROFILES.md) is closed: "Evet, bildir" calls `Notification.requestPermission()` inside the tap (iOS needs a tap); "Şimdi değil" never asks again (`push-asked`=1).

Alerts: newest `created_at` first among `push_alert = 1` stories; the routine marks at most one a day.
