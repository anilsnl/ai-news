-- First-party, cookieless visitor counts. See docs/STATS.md.
-- A visitor id is sha256(day salt | IP | user agent), cut to 16 hex chars. The salt is random per day
-- (Europe/Istanbul) and is deleted, with the per-visitor rows, once the day is rolled up into stat_day.
-- No raw IP or user agent is ever stored, and ids from different days cannot be linked.
CREATE TABLE IF NOT EXISTS stat_salt (
  day   TEXT PRIMARY KEY,                       -- 'YYYY-MM-DD', Istanbul time
  salt  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stat_visitor (
  day       TEXT NOT NULL,
  vid       TEXT NOT NULL,                      -- 16 hex chars of the salted hash
  country   TEXT,                               -- Cloudflare's 2-letter country code
  device    TEXT,                               -- 'mobile' | 'tablet' | 'desktop'
  lang      TEXT,                               -- site language of the first page seen
  app       INTEGER NOT NULL DEFAULT 0,         -- 1 when opened as the installed app (standalone)
  excluded  TEXT,                               -- NULL for a counted visitor; else why: 'bot' | 'automation' | 'datacenter'
  views     INTEGER NOT NULL DEFAULT 1,
  first_at  TEXT NOT NULL,
  last_at   TEXT NOT NULL,
  PRIMARY KEY (day, vid)
);

CREATE TABLE IF NOT EXISTS stat_page (
  day    TEXT NOT NULL,
  path   TEXT NOT NULL,
  views  INTEGER NOT NULL DEFAULT 0,            -- counted visitors only
  PRIMARY KEY (day, path)
);

CREATE TABLE IF NOT EXISTS stat_ref (
  day     TEXT NOT NULL,
  host    TEXT NOT NULL,                        -- referring site's host only, never the full address
  visits  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, host)
);

-- One row per finished day, written by the cron rollup.
CREATE TABLE IF NOT EXISTS stat_day (
  day          TEXT PRIMARY KEY,
  visitors     INTEGER NOT NULL,                -- unique devices (counted)
  views        INTEGER NOT NULL,                -- page views by counted visitors
  app_visitors INTEGER NOT NULL DEFAULT 0,
  excluded     INTEGER NOT NULL DEFAULT 0,      -- devices left out (bots, automation, data centres)
  by_country   TEXT,                            -- JSON {"TR": 12, ...}
  by_device    TEXT,                            -- JSON {"mobile": 9, ...}
  by_lang      TEXT,                            -- JSON {"tr": 10, ...}
  rolled_at    TEXT NOT NULL
);
