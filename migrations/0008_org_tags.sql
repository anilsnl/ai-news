-- Companies and labs are ordinary tags with kind = 'org' (no separate company table).
--   kind   'topic' (default) or 'org'. Org tags stay out of the topic bar, card chips and search filter,
--          and are listed on the companies page (/tr/firmalar, /en/companies, /de/firmen).
--   mark   1-4 letters drawn in a coloured circle as the company's badge (our own lettering, not a logo).
--   logo   optional path to an image under public/ (e.g. /logos/openai.svg). Leave NULL unless the owner
--          supplies an official file he may use; the badge is shown when it is NULL.
--   match  JSON array of names as they appear in articles.organization ("Amazon", "AWS"). The cron links
--          new articles to org tags by these names; the routine may also add the tag itself.
-- Org tags sit at article_tags.position >= 10 so they never drive the cover or the first topic chips.
ALTER TABLE tags ADD COLUMN kind TEXT NOT NULL DEFAULT 'topic';
ALTER TABLE tags ADD COLUMN mark TEXT;
ALTER TABLE tags ADD COLUMN logo TEXT;
ALTER TABLE tags ADD COLUMN match TEXT;

INSERT OR IGNORE INTO tags (slug, name_tr, name_en, name_de, hue, kind, mark, match) VALUES
 ('openai',              'OpenAI',             'OpenAI',             'OpenAI',                 160, 'org', 'OAI', '["OpenAI"]'),
 ('anthropic',           'Anthropic',          'Anthropic',          'Anthropic',               25, 'org', 'A',   '["Anthropic"]'),
 ('google',              'Google',             'Google',             'Google',                 215, 'org', 'G',   '["Google"]'),
 ('google-deepmind',     'Google DeepMind',    'Google DeepMind',    'Google DeepMind',        240, 'org', 'GDM', '["Google DeepMind","DeepMind"]'),
 ('meta',                'Meta',               'Meta',               'Meta',                   205, 'org', 'Me',  '["Meta","Meta AI"]'),
 ('microsoft',           'Microsoft',          'Microsoft',          'Microsoft',              190, 'org', 'MS',  '["Microsoft","Microsoft Research"]'),
 ('nvidia',              'NVIDIA',             'NVIDIA',             'NVIDIA',                  95, 'org', 'NV',  '["NVIDIA"]'),
 ('mistral-ai',          'Mistral AI',         'Mistral AI',         'Mistral AI',              35, 'org', 'Mi',  '["Mistral AI","Mistral"]'),
 ('deepseek',            'DeepSeek',           'DeepSeek',           'DeepSeek',               230, 'org', 'DS',  '["DeepSeek"]'),
 ('amazon',              'Amazon ve AWS',      'Amazon and AWS',     'Amazon und AWS',          40, 'org', 'AWS', '["Amazon","AWS","Amazon Web Services"]'),
 ('apple',               'Apple',              'Apple',              'Apple',                    0, 'org', 'Ap',  '["Apple"]'),
 ('xai',                 'xAI',                'xAI',                'xAI',                    270, 'org', 'xAI', '["xAI"]'),
 ('alibaba-qwen',        'Alibaba Qwen',       'Alibaba Qwen',       'Alibaba Qwen',           285, 'org', 'Q',   '["Qwen","Alibaba","Alibaba Cloud"]'),
 ('hugging-face',        'Hugging Face',       'Hugging Face',       'Hugging Face',            50, 'org', 'HF',  '["Hugging Face"]'),
 ('github',              'GitHub',             'GitHub',             'GitHub',                 260, 'org', 'GH',  '["GitHub"]'),
 ('cloudflare',          'Cloudflare',         'Cloudflare',         'Cloudflare',              28, 'org', 'CF',  '["Cloudflare"]'),
 ('mit',                 'MIT',                'MIT',                'MIT',                    350, 'org', 'MIT', '["MIT"]'),
 ('uc-berkeley',         'UC Berkeley',        'UC Berkeley',        'UC Berkeley',            220, 'org', 'UCB', '["UC Berkeley","Berkeley"]'),
 ('stanford',            'Stanford',           'Stanford',           'Stanford',               355, 'org', 'SU',  '["Stanford","Stanford University","Stanford HAI"]'),
 ('nist',                'NIST',               'NIST',               'NIST',                   200, 'org', 'NIST','["NIST"]'),
 ('european-commission', 'Avrupa Komisyonu',   'European Commission','Europäische Kommission', 225, 'org', 'EU',  '["European Commission","EU","Avrupa Komisyonu"]');

-- Link existing articles. organization is "A · B · C", sometimes ending in "ve diğerleri" / "and others".
INSERT OR IGNORE INTO article_tags (article_id, tag_slug, position)
SELECT a.id, t.slug, 10
FROM articles a
JOIN tags t ON t.kind = 'org' AND t.match IS NOT NULL
JOIN json_each(t.match) j
WHERE (' · ' || TRIM(REPLACE(REPLACE(REPLACE(a.organization, ' ve diğerleri', ''), ' and others', ''), ' und weitere', '')) || ' · ')
      LIKE ('% · ' || j.value || ' · %');

CREATE INDEX IF NOT EXISTS idx_tags_kind ON tags(kind);
