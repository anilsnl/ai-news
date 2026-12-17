# Notifications (web push via Firebase Cloud Messaging)

- Firebase project: `ainews-e2450`. Web app config is public and lives in `scripts/push-entry.js` (bundled to `public/push.js` by `scripts/build-push.sh`). Firebase Analytics is not used there; Google Analytics is loaded separately by app.js only after cookie consent.
- Web Push certificate (VAPID public key) is in `public/app.js` (`VAPID`).
- Readers: only in the app added to the home screen, Settings → Notifications. The page asks for permission on that tap, gets an FCM token, and POSTs `{token, lang}` to `/api/push` (`{token, off:true}` to stop). Language changes move the subscription.
- D1: `push_subs` (token, lang, topic_ok) and `push_log` (what was sent), migration 0011.
- Cron (`runPush` in `src/push.js`, every 15 min, third after the stats rollup and org-tag linking, see docs/ROUTINES.md): puts new tokens on topic `news-<lang>`, then sends at most one item per run: the weekly digest within 36 h of publishing, otherwise one newly featured story (created in the last 12 h), at most 2 stories per Istanbul day. One send per language topic. Messages are data-only; `public/sw.js` shows them and opens the link.
- Nothing is sent until the secret `FCM_SA` exists.

## Turning sending on (owner, once)

1. Firebase console → Project settings → Service accounts → Generate new private key (downloads a JSON file). Keep it private; never paste it in chat or commit it.
2. Cloudflare dashboard → Workers & Pages → `ai-news` → Settings → Variables and Secrets → Add → type Secret, name `FCM_SA`, value = the whole JSON file content → Deploy.
   (Or from a terminal: `npx wrangler secret put FCM_SA < service-account.json` in the repo.)
3. The next cron run (within 15 minutes) moves waiting subscriptions onto their topics. Check `SELECT * FROM push_log` in D1 after the next featured story or weekly digest.

The routine needs to do nothing extra: marking a story featured is enough, and the weekly digest is sent after it is published.

## Asking the reader
- Settings has the switch (installed app only).
- The installed app also asks once, after the cookie banner is answered or not needed: "Evet, bildir" calls `Notification.requestPermission()` inside the tap (iOS needs a tap); "Şimdi değil" never asks again (`push-asked`=1).

Known bug (2026-12-17): the story query in `src/push.js` orders by `featured_rank ASC`, so a notable story (10) is picked before a breaking one (100). It must be `DESC`. Check the code before relying on the order; when fixed, record it in docs/STATE.md and remove this paragraph.
