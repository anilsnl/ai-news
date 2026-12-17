-- Company/lab site icons. tags.site is the company's own web host (no scheme, no path). When it is set and
-- tags.logo is NULL, GET /logo/<slug> fetches the icon that site itself publishes (its declared touch icon
-- or favicon, raster only, unchanged) and serves it from the edge cache; pages show it over the lettered
-- badge, which stays as the fallback. The icon is used only to identify the company next to its name.
-- Leave site NULL for a company whose brand rules forbid this use (Apple).
ALTER TABLE tags ADD COLUMN site TEXT;

UPDATE tags SET site = CASE slug
  WHEN 'openai' THEN 'openai.com'
  WHEN 'anthropic' THEN 'www.anthropic.com'
  WHEN 'google' THEN 'www.google.com'
  WHEN 'google-deepmind' THEN 'deepmind.google'
  WHEN 'meta' THEN 'www.meta.com'
  WHEN 'microsoft' THEN 'www.microsoft.com'
  WHEN 'nvidia' THEN 'www.nvidia.com'
  WHEN 'mistral-ai' THEN 'mistral.ai'
  WHEN 'deepseek' THEN 'www.deepseek.com'
  WHEN 'amazon' THEN 'aws.amazon.com'
  WHEN 'xai' THEN 'x.ai'
  WHEN 'alibaba-qwen' THEN 'qwen.ai'
  WHEN 'hugging-face' THEN 'huggingface.co'
  WHEN 'github' THEN 'github.com'
  WHEN 'cloudflare' THEN 'www.cloudflare.com'
  WHEN 'mit' THEN 'www.mit.edu'
  WHEN 'uc-berkeley' THEN 'www.berkeley.edu'
  WHEN 'stanford' THEN 'www.stanford.edu'
  WHEN 'nist' THEN 'www.nist.gov'
  WHEN 'european-commission' THEN 'commission.europa.eu'
  ELSE site END
WHERE kind = 'org';
