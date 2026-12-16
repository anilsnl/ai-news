-- AI news schema (Cloudflare D1 / SQLite)
-- Dedup rules:
--  * articles.primary_url is UNIQUE: the same official source page can never become two articles.
--  * A real new development of an earlier story is a NEW article with the same story_id
--    and is_development = 1 (it must have its own, different primary_url).

CREATE TABLE IF NOT EXISTS stories (
  id          TEXT PRIMARY KEY,                 -- e.g. 'openai-gpt-6'
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS articles (
  id              TEXT PRIMARY KEY,             -- same as slug
  slug            TEXT NOT NULL UNIQUE,         -- 'yyyy-mm-dd-short-name'
  story_id        TEXT NOT NULL REFERENCES stories(id),
  kind            TEXT NOT NULL DEFAULT 'daily' CHECK (kind IN ('daily','breaking')),
  is_development  INTEGER NOT NULL DEFAULT 0 CHECK (is_development IN (0,1)),
  primary_url     TEXT NOT NULL UNIQUE,         -- canonical official URL (dedup key)
  organization    TEXT NOT NULL,                -- 'OpenAI', 'MIT', ...
  published_at    TEXT NOT NULL,                -- when the source published it (ISO 8601)
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  status          TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','hidden'))
);
CREATE INDEX IF NOT EXISTS idx_articles_pub   ON articles(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_story ON articles(story_id, published_at);

CREATE TABLE IF NOT EXISTS article_i18n (
  article_id  TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  lang        TEXT NOT NULL,                    -- 'tr', 'en', ...
  title       TEXT NOT NULL,
  summary     TEXT NOT NULL,                    -- 1-3 sentences, own words
  body        TEXT NOT NULL,                    -- light markdown, own words, no copied passages
  PRIMARY KEY (article_id, lang)
);

CREATE TABLE IF NOT EXISTS tags (
  slug     TEXT PRIMARY KEY,
  name_tr  TEXT NOT NULL,
  name_en  TEXT NOT NULL,
  hue      INTEGER NOT NULL DEFAULT 260         -- cover colour
);

CREATE TABLE IF NOT EXISTS article_tags (
  article_id  TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  tag_slug    TEXT NOT NULL REFERENCES tags(slug),
  position    INTEGER NOT NULL DEFAULT 0,       -- 0 = primary tag (drives the cover)
  PRIMARY KEY (article_id, tag_slug)
);
CREATE INDEX IF NOT EXISTS idx_article_tags_tag ON article_tags(tag_slug);

CREATE TABLE IF NOT EXISTS sources (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id  TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  title       TEXT NOT NULL,
  publisher   TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'official' CHECK (kind IN ('primary','official','paper','code','docs')),
  position    INTEGER NOT NULL DEFAULT 0,
  UNIQUE (article_id, url)
);

-- Breaking-news inbox filled by the cron Worker from official RSS/Atom feeds.
CREATE TABLE IF NOT EXISTS feed_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  feed          TEXT NOT NULL,
  url           TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  published_at  TEXT,
  fetched_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','used','ignored')),
  article_id    TEXT REFERENCES articles(id)
);
CREATE INDEX IF NOT EXISTS idx_feed_items_status ON feed_items(status, fetched_at);

CREATE TABLE IF NOT EXISTS feed_state (
  feed         TEXT PRIMARY KEY,
  last_run     TEXT,
  last_status  TEXT,
  last_count   INTEGER
);

INSERT OR IGNORE INTO tags (slug, name_tr, name_en, hue) VALUES
 ('model',        'Model',              'Models',          265),
 ('research',     'Araştırma',          'Research',        200),
 ('open-source',  'Açık kaynak',        'Open source',     150),
 ('agents',       'Ajanlar',            'Agents',          30),
 ('safety',       'Güvenlik',           'Safety',          0),
 ('policy',       'Politika ve hukuk',  'Policy & law',    45),
 ('hardware',     'Donanım',            'Hardware',        100),
 ('multimodal',   'Çok kipli',          'Multimodal',      300),
 ('developer',    'Geliştirici',        'Developer',       185),
 ('product',      'Ürün',               'Product',         225),
 ('robotics',     'Robotik',            'Robotics',        80),
 ('science',      'Bilim',              'Science',         170),
 ('business',     'Şirket',             'Business',        330),
 ('education',    'Eğitim',             'Education',       55);
