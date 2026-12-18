-- Health and medicine: an ordinary topic tag that also has its own section page
--   /tr/saglik, /en/health, /de/gesundheit (src/worker.js SECTION_TAGS), like "developer" has /tr/yazilimcilar.
-- Use it for medicine, health care, clinical work, drug discovery, disease and public health, and for
-- life-science research aimed at human health (docs/EDITORIAL.md "Health and medicine").
INSERT OR IGNORE INTO tags (slug, name_tr, name_en, name_de, hue, kind) VALUES
 ('health', 'Sağlık ve tıp', 'Health & medicine', 'Gesundheit & Medizin', 350, 'topic');

-- Stories already on the site that fit (chosen by hand on 2026-12-18).
INSERT OR IGNORE INTO article_tags (article_id, tag_slug)
SELECT a.id, 'health' FROM articles a WHERE a.id IN (
 '2026-12-03-google-medgemma-2',
 '2026-12-01-cellgemma',
 '2026-12-16-google-outbreak-resilience',
 '2026-12-17-embeddinggemma-biomedicine',
 '2026-12-17-anthropic-claude-conjectures',
 '2026-12-10-alphafold-kinome'
);
