-- Reaction pieces ("Tepkiler" / "Reactions" / "Reaktionen"), owner's request 2026-12-20, rules in docs/EDITORIAL.md
-- "Reaction pieces". Only adds columns: nothing is rebuilt or deleted, and the earlier Worker version runs on it unchanged.
--   articles.format  'news' (default, every story so far) or 'reaction': a piece about a wide, notable reaction from
--                    developers or communities to an official announcement. The site labels it on cards, in the
--                    slider and on the article page, and marks it up as AnalysisNewsArticle.
--   sources.role     NULL for every ordinary source. On a reaction piece, an extra source about the reaction itself:
--                    'press' (an established news outlet's report) or 'community' (a public first-party community
--                    page: the product's own forum or issue tracker, a petition page, an open-source repository).
--                    Such rows keep sources.kind = 'official'; the article page shows "Press" / "Community" after them.

ALTER TABLE articles ADD COLUMN format TEXT NOT NULL DEFAULT 'news' CHECK (format IN ('news','reaction'));
ALTER TABLE sources ADD COLUMN role TEXT CHECK (role IS NULL OR role IN ('press','community'));
