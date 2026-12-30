# Visitor statistics

Two free, cookieless sources. Neither needs a cookie banner.

## 1. Cloudflare Web Analytics (beacon)
- Site tag for ai.senel.tr, token in `CF_BEACON_TOKEN` (wrangler vars), beacon added by `render.js`.
- Dashboard: Cloudflare > Analytics & Logs > Web Analytics > ai.senel.tr.
- Gives page views, "visits" (a page view whose referrer is another site or none), countries, pages, devices, load times.
- Does not give unique visitors.

## 2. First-party unique-device counter (`src/stats.js`)
- `public/app.js` sends one `POST /api/hit` beacon per page view: path, referring host, installed-app flag, `navigator.webdriver`.
- The Worker makes a visitor id: `sha256(daySalt | IP | user agent)`, first 16 hex chars.
  - The salt is random per Istanbul day (`stat_salt`).
  - No raw IP or user agent is stored.
- Excluded from counts, but kept for the excluded total:
  - bot user agents;
  - automation browsers (`webdriver`);
  - hosting and cloud networks (`cf.asOrganization`).
  - Privacy relays (iCloud Private Relay, WARP) are NOT excluded.
- Opting a device out: open any page with `?sayma` once; `?say` undoes it. This sets localStorage `no-stat`.
- Cron (`rollupStats`, every run):
  - turns each finished day into one `stat_day` row;
  - then deletes that day's `stat_visitor` rows and its salt.
  - Ids therefore never outlive their day.
- System status: `https://ai.senel.tr/stats/sistem` (2026-12-30, src/extras.js `systemPage`): free-plan usage today and the last 7 days (needs the optional secret `CF_STATS_TOKEN`, docs/DEPLOY.md), last news run and counts, feed inbox, sources that failed or were not tried for 26 h, snapshots, push, live version. Unlisted like /stats (robots, noindex, no-store), shows nothing private. Every query is bounded.
- Owner page: `https://ai.senel.tr/stats`. Not linked from the site, `noindex`, disallowed in robots.txt, shows totals only.
  - Date filter (owner's request 2026-12-22): `?r=today` (default), `?r=7d`, `?r=month`, or `?r=custom&from=YYYY-MM-DD&to=YYYY-MM-DD` (Istanbul days; a plain HTML form with two date fields, no JavaScript). Bad or future dates fall back to today; at most 366 days. `statRange()` in src/stats.js.
  - Rolled-up days come from `stat_day`; any day in the range that still has `stat_visitor` rows (today, or yesterday before the cron's rollup) is read live. Days before counting began are left out, with a note.
  - Charts are inline SVG drawn on the server (the CSP allows no inline styles or scripts): one day shows new devices per hour (only while the day still has per-visitor rows); several days show daily unique devices and daily page views. Each list row has a small bar. The daily table shows only for multi-day ranges.
  - Over several days every count is a sum of daily counts (device-days, also for country, device and language).

## What the numbers mean
- **Unique device (tekil cihaz):** one network plus browser in one day.
  - The same phone on Wi-Fi and then mobile data counts twice.
  - Two people behind one home IP with the same browser version count once.
- **Device-days (cihaz-gün):** the sum of daily uniques over a period. It is NOT unique people over the period. That cannot be known without a login or a persistent id, which we chose not to use.
- **Unique users:** not measurable without accounts.

## Cost
- 2 to 3 D1 row writes per page view.
- The free tier allows 100k writes a day.
