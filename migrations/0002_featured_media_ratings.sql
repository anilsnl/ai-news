-- 1) Featured stories for the home page slider.
-- An article is in the slider while status = 'published' AND featured_until > now (UTC, 'YYYY-MM-DDTHH:MM:SSZ').
-- featured_until NULL = not featured. featured_rank orders the slider (higher first), then newest first.
-- While featured, the article is left out of the home page's date-ordered list so it is not shown twice;
-- once featured_until passes it goes back into the list at its date. Tag pages always list everything.
ALTER TABLE articles ADD COLUMN featured_until TEXT;
ALTER TABLE articles ADD COLUMN featured_rank INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_articles_featured ON articles(featured_until);

-- 2) Language of each source's title, so screen readers and read-aloud pronounce it correctly.
ALTER TABLE sources ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';

-- 3) Figures from official sources, only where reuse is permitted (see docs/EDITORIAL.md).
-- The image itself is stored here (base64) and served from /media/<id>, so nothing is hotlinked.
CREATE TABLE IF NOT EXISTS media (
  id            TEXT PRIMARY KEY,               -- e.g. '2026-12-20-arxiv-2612-01234-fig2'
  content_type  TEXT NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp','image/gif')),
  data_b64      TEXT NOT NULL,                  -- base64 bytes, at most ~1.3 MB (1 MB image)
  width         INTEGER NOT NULL,
  height        INTEGER NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS article_images (
  article_id   TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  position     INTEGER NOT NULL,                -- referenced in the body as a line [[fig:1]]
  media_id     TEXT NOT NULL REFERENCES media(id),
  alt_tr       TEXT NOT NULL,                   -- what the image shows, for screen readers and read-aloud
  alt_en       TEXT NOT NULL,
  caption_tr   TEXT NOT NULL,                   -- visible caption, own words
  caption_en   TEXT NOT NULL,
  credit       TEXT NOT NULL,                   -- e.g. 'Figure 2, Smith et al. (2026), arXiv:2612.01234'
  license      TEXT NOT NULL,                   -- e.g. 'CC BY 4.0', 'Press kit', 'Used with permission'
  license_url  TEXT NOT NULL,                   -- page that grants the reuse
  source_url   TEXT NOT NULL,                   -- page the image comes from
  PRIMARY KEY (article_id, position)
);

-- 4) AI ratings page: openly licensed leaderboard data, refreshed by the Worker's cron.
CREATE TABLE IF NOT EXISTS ratings (
  board         TEXT NOT NULL,                  -- 'lmarena-text', 'lmarena-webdev', ...
  rank          INTEGER NOT NULL,
  model         TEXT NOT NULL,
  organization  TEXT,
  license       TEXT,
  score         REAL,
  score_lower   REAL,
  score_upper   REAL,
  votes         INTEGER,
  published     TEXT,                           -- the leaderboard's own publish date
  fetched_at    TEXT NOT NULL,
  PRIMARY KEY (board, model)
);
CREATE INDEX IF NOT EXISTS idx_ratings_board ON ratings(board, rank);
