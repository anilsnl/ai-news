-- Daily summary ("Günün özeti" / "Daily brief" / "Tagesüberblick"). See docs/DAILY.md.
-- One digest per Istanbul calendar day, written by the 20:33 run from that day's featured and most important stories.
-- New rows start as 'draft'; the run publishes after reading everything back (draft-first, docs/EDITORIAL.md).
CREATE TABLE IF NOT EXISTS daily_digests (
  id            TEXT PRIMARY KEY,                -- Istanbul date, 'YYYY-MM-DD'
  published_at  TEXT NOT NULL,                   -- when it was published (ISO 8601, UTC)
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','hidden')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_daily_pub ON daily_digests(status, id DESC);

CREATE TABLE IF NOT EXISTS daily_digest_i18n (
  digest_id  TEXT NOT NULL REFERENCES daily_digests(id) ON DELETE CASCADE,
  lang       TEXT NOT NULL,
  title      TEXT NOT NULL,                      -- one-line headline of the day, own words
  intro      TEXT NOT NULL,                      -- 2-3 sentences, own words
  speech     TEXT NOT NULL,                      -- the text read aloud: written for the ear (docs/DAILY.md "Speech script")
  PRIMARY KEY (digest_id, lang)
);

CREATE TABLE IF NOT EXISTS daily_digest_items (
  digest_id   TEXT NOT NULL REFERENCES daily_digests(id) ON DELETE CASCADE,
  article_id  TEXT NOT NULL REFERENCES articles(id),
  position    INTEGER NOT NULL DEFAULT 0,        -- 0 = most important
  PRIMARY KEY (digest_id, article_id)
);
CREATE INDEX IF NOT EXISTS idx_daily_items_pos ON daily_digest_items(digest_id, position);

CREATE TABLE IF NOT EXISTS daily_digest_item_i18n (
  digest_id   TEXT NOT NULL,
  article_id  TEXT NOT NULL,
  lang        TEXT NOT NULL,
  blurb       TEXT NOT NULL,                     -- 1-2 sentences, own words
  PRIMARY KEY (digest_id, article_id, lang),
  FOREIGN KEY (digest_id, article_id) REFERENCES daily_digest_items(digest_id, article_id) ON DELETE CASCADE
);

-- Read-aloud pronunciations added by the routines (the base list is in src/pronounce.js).
-- term: as written in text; say: how the browser voice should read it in that language.
CREATE TABLE IF NOT EXISTS pronunciations (
  lang        TEXT NOT NULL,
  term        TEXT NOT NULL,
  say         TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (lang, term)
);
