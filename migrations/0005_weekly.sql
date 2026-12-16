-- Weekly digest ("Haftanın özeti" / "Week in review" / "Wochenrückblick"). See docs/WEEKLY.md.
-- One digest per ISO week (Monday to Sunday), written on Sunday from that week's published articles.
CREATE TABLE IF NOT EXISTS weekly_digests (
  id            TEXT PRIMARY KEY,                -- ISO week, e.g. '2026-w50'
  week_start    TEXT NOT NULL,                   -- Monday, 'YYYY-MM-DD'
  week_end      TEXT NOT NULL,                   -- Sunday, 'YYYY-MM-DD'
  published_at  TEXT NOT NULL,                   -- when the digest was published (ISO 8601, UTC)
  status        TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','hidden')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_weekly_pub ON weekly_digests(status, week_start DESC);

CREATE TABLE IF NOT EXISTS weekly_digest_i18n (
  digest_id  TEXT NOT NULL REFERENCES weekly_digests(id) ON DELETE CASCADE,
  lang       TEXT NOT NULL,
  title      TEXT NOT NULL,                      -- one-line headline of the week, own words
  intro      TEXT NOT NULL,                      -- 2-3 sentences, own words
  PRIMARY KEY (digest_id, lang)
);

-- Items: links to existing articles. position 0 is the most important story of the week
-- (the home card shows positions 0-2). theme is one of the keys in THEMES (src/weekly.js).
CREATE TABLE IF NOT EXISTS weekly_digest_items (
  digest_id   TEXT NOT NULL REFERENCES weekly_digests(id) ON DELETE CASCADE,
  article_id  TEXT NOT NULL REFERENCES articles(id),
  position    INTEGER NOT NULL DEFAULT 0,
  theme       TEXT NOT NULL,
  PRIMARY KEY (digest_id, article_id)
);
CREATE INDEX IF NOT EXISTS idx_weekly_items_pos ON weekly_digest_items(digest_id, position);

CREATE TABLE IF NOT EXISTS weekly_digest_item_i18n (
  digest_id   TEXT NOT NULL,
  article_id  TEXT NOT NULL,
  lang        TEXT NOT NULL,
  blurb       TEXT NOT NULL,                     -- 1-2 sentences, own words
  PRIMARY KEY (digest_id, article_id, lang),
  FOREIGN KEY (digest_id, article_id) REFERENCES weekly_digest_items(digest_id, article_id) ON DELETE CASCADE
);

-- Listing pages page by (published_at, id) cursor; this index serves both the order and the cursor.
CREATE INDEX IF NOT EXISTS idx_articles_pub_id ON articles(status, published_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_article_tags_tag_article ON article_tags(tag_slug, article_id);
