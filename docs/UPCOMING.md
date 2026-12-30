# Upcoming dates (2026-12-30)

Page `/{lang}/yaklasanlar|upcoming|termine` (tab key `upcoming`, last in `TABS`, so it starts in "Daha fazla"). Lists events from `events` + `event_i18n` (migrations/0018_events.sql) whose day is today or later, or that are still running, grouped by month, at most 100 (`EV_MAX` in src/extras.js). Each row: date tile, kind badge, organization, date and "in N days", title, note, "Takvime ekle" (an `.ics` file at `/ics/{lang}/{id}.ics`, all-day event, opens the calendar app on iPhone and most phones), the official source, and our story when `article_id` is set.

- Written by the news routine: docs/EDITORIAL.md "Upcoming dates" (rules, SQL, at most 5 a run).
- Cost: the page reads from `idx_events_date (status, starts_on)` from 60 days ago onward with `LIMIT 100`, so past events never add reads; the page is edge-cached like lists (`TTL.list`); the .ics is cached a day.
- Seed: the first 6 events (data/events-seed-2026-12-30.sql) were taken on 2026-12-30 from our own stories; each date is stated on that story's official source page.
- To fix an event by hand: `UPDATE events SET starts_on = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?` (keep the id), or `status = 'cancelled'` to hide it.
