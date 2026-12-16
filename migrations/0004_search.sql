-- Keyword search: one FTS5 row per (article, language), kept in sync by triggers on article_i18n,
-- so writers (the routine, manual fixes) only ever touch article_i18n.
-- unicode61 + remove_diacritics 2 makes ö/ü/ş/ç/ğ/ä match o/u/s/c/g/a. Turkish ı/İ and German ß are not
-- diacritics, so they are folded here to i and ss; the Worker folds the query the same way (src/search.js).
-- Free tier only: no Workers AI, no Vectorize (see docs/EDITORIAL.md, "Search").
CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(
  article_id UNINDEXED,
  lang UNINDEXED,
  title,
  summary,
  body,
  tokenize = 'unicode61 remove_diacritics 2'
);

-- INSERT OR REPLACE on article_i18n does not fire the delete trigger, so the insert trigger clears old rows first.
CREATE TRIGGER IF NOT EXISTS search_i18n_ai AFTER INSERT ON article_i18n BEGIN
  DELETE FROM search_fts WHERE article_id = new.article_id AND lang = new.lang;
  INSERT INTO search_fts (article_id, lang, title, summary, body) VALUES (
    new.article_id, new.lang,
    replace(replace(replace(new.title, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss'),
    replace(replace(replace(new.summary, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss'),
    replace(replace(replace(new.body, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss'));
END;

CREATE TRIGGER IF NOT EXISTS search_i18n_au AFTER UPDATE ON article_i18n BEGIN
  DELETE FROM search_fts WHERE article_id = old.article_id AND lang = old.lang;
  INSERT INTO search_fts (article_id, lang, title, summary, body) VALUES (
    new.article_id, new.lang,
    replace(replace(replace(new.title, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss'),
    replace(replace(replace(new.summary, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss'),
    replace(replace(replace(new.body, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss'));
END;

CREATE TRIGGER IF NOT EXISTS search_i18n_ad AFTER DELETE ON article_i18n BEGIN
  DELETE FROM search_fts WHERE article_id = old.article_id AND lang = old.lang;
END;

-- Index what is already there.
DELETE FROM search_fts;
INSERT INTO search_fts (article_id, lang, title, summary, body)
  SELECT article_id, lang,
    replace(replace(replace(title, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss'),
    replace(replace(replace(summary, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss'),
    replace(replace(replace(body, 'ı', 'i'), 'İ', 'i'), 'ß', 'ss')
  FROM article_i18n;
