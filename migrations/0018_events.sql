-- 2026-12-30: upcoming dates (docs/UPCOMING.md). Written by the news routine (docs/EDITORIAL.md "Upcoming dates").
-- Add-only. The page reads events from 60 days ago onward on idx_events_date, at most 100 rows.
CREATE TABLE IF NOT EXISTS events (
  id            TEXT PRIMARY KEY,                -- yyyy-mm-dd-short-english-words (date = starts_on)
  starts_on     TEXT NOT NULL,                   -- YYYY-MM-DD, the date in the place where it happens
  ends_on       TEXT,                            -- YYYY-MM-DD inclusive, NULL for a one-day event
  kind          TEXT NOT NULL DEFAULT 'other' CHECK (kind IN ('law','hearing','shutdown','release','conference','deadline','other')),
  organization  TEXT,                            -- who sets the date (EU Commission, US Senate, OpenAI, ...)
  source_url    TEXT NOT NULL,                   -- official page that states the date
  article_id    TEXT REFERENCES articles(id),    -- our story about it, if there is one
  status        TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','cancelled','draft')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(status, starts_on);
CREATE TABLE IF NOT EXISTS event_i18n (
  event_id  TEXT NOT NULL REFERENCES events(id),
  lang      TEXT NOT NULL,
  title     TEXT NOT NULL,                       -- short, our own words
  note      TEXT,                                -- one or two sentences: what happens and who it affects
  PRIMARY KEY (event_id, lang)
);
