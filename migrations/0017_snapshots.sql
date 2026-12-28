-- 2026-12-28: precomputed results (src/snap.js) and two indexes, after the daily D1 read limit was used up.
-- Add-only. The cron also runs these statements (ensureSchema in src/snap.js), so the live database gets them
-- even if nobody applies this file by hand. site_cache was created by hand on 2026-12-28 13:3xZ.
CREATE TABLE IF NOT EXISTS site_cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_articles_created ON articles(created_at);
CREATE INDEX IF NOT EXISTS idx_ratings_fetched ON ratings(fetched_at);
