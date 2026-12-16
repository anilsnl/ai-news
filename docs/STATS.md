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
- Owner page: `https://ai.senel.tr/stats`. Not linked from the site, `noindex`, disallowed in robots.txt, shows totals only.

## What the numbers mean
- **Unique device (tekil cihaz):** one network plus browser in one day.
  - The same phone on Wi-Fi and then mobile data counts twice.
  - Two people behind one home IP with the same browser version count once.
- **Device-days (cihaz-gün):** the sum of daily uniques over a period. It is NOT unique people over the period. That cannot be known without a login or a persistent id, which we chose not to use.
- **Unique users:** not measurable without accounts.

## Cost
- 2 to 3 D1 row writes per page view.
- The free tier allows 100k writes a day.
