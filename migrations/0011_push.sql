-- Web push (Firebase Cloud Messaging). Only the FCM token and the chosen language are kept: no name, no IP.
-- topic_ok = 0 until the token is put on the topic of its language (news-tr / news-en / news-de).
CREATE TABLE IF NOT EXISTS push_subs (
  token       TEXT PRIMARY KEY,
  lang        TEXT NOT NULL CHECK (lang IN ('tr','en','de')),
  topic_ok    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
-- One row per notification sent (kind 'article' or 'weekly'), so nothing is sent twice.
CREATE TABLE IF NOT EXISTS push_log (
  kind     TEXT NOT NULL,
  ref      TEXT NOT NULL,
  sent_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  status   TEXT,
  PRIMARY KEY (kind, ref)
);
