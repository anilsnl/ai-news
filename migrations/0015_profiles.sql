-- Reader profiles (docs/EDITORIAL.md "Audience", docs/PROFILES.md).
-- articles.audience: who a story is for, space-separated keys in order of fit, from
--   dev    = Software & security (developers, security people)
--   ai     = AI professionals (research, models, open weights, technical papers)
--   health = Health & medicine
--   biz    = Business & regulation (companies, money, laws, policy)
-- Every story is also for the General profile; that needs no key. NULL = not set yet: the site then
-- derives it from the topic tags (src/profiles.js audienceOf).
ALTER TABLE articles ADD COLUMN audience TEXT;

-- Weekly digest: one short summary per profile (the General one is weekly_digest_i18n.intro).
CREATE TABLE IF NOT EXISTS weekly_digest_profiles (
  digest_id  TEXT NOT NULL REFERENCES weekly_digests(id) ON DELETE CASCADE,
  profile    TEXT NOT NULL CHECK (profile IN ('dev','ai','health','biz')),
  lang       TEXT NOT NULL,
  title      TEXT NOT NULL,                      -- one line, own words
  body       TEXT NOT NULL,                      -- 3-5 sentences, own words
  PRIMARY KEY (digest_id, profile, lang)
);

-- Stories already on the site (chosen by hand on 2026-12-18 from title and tags). Ids are dated, so match by suffix.
UPDATE articles SET audience = 'dev ai' WHERE audience IS NULL AND substr(id, 12) IN ('mit-lars-activation-efficient-fine-tuning', 'pytorch-2-16-torchscript-removed', 'mistral-5-nano-flash', 'gemini-titanium-cyber-defense', 'openai-dynamic-weird-machine-programming', 'meta-muse-ember-1-1', 'anthropic-openai-crypto-weaknesses');
UPDATE articles SET audience = 'biz' WHERE audience IS NULL AND substr(id, 12) IN ('openai-global-post-election-report', 'anthropic-economic-index-undercurrents', 'mit-data-center-nox-from-space', 'microsoft-ai-safety-cant-wait', 'openai-dots-expansion', 'eu-ai-act-nudification-ban');
UPDATE articles SET audience = 'dev biz' WHERE audience IS NULL AND substr(id, 12) IN ('aws-sagemaker-ai-optimizer', 'joint-statement-post-quantum', 'mistral-watermark-c2pa');
UPDATE articles SET audience = 'ai dev' WHERE audience IS NULL AND substr(id, 12) IN ('hf-smolswarm', 'gemini-live-duplex-1', 'anthropic-arm-model-hardware-standard', 'meta-muse-image-2-video-2', 'nvidia-nemotron-3-5-decision', 'gemini-decision-2', 'msr-refusal-edits-fools-gold', 'deepseek-v4-1-flash-1214', 'openai-gpt-6-3-astra', 'gemini-transcribe-1', 'anthropic-multi-agent-governance', 'amazon-ergo-open-weights', 'nvidia-nemotron-4-open-models');
UPDATE articles SET audience = 'health ai dev' WHERE audience IS NULL AND substr(id, 12) IN ('embeddinggemma-biomedicine', 'google-medgemma-2');
UPDATE articles SET audience = 'ai' WHERE audience IS NULL AND substr(id, 12) IN ('apple-moe-speculative-decoding-coactivation', 'lyria-4', 'gemini-4-science', 'openai-skydive', 'gemini-agent', 'nano-banana-3', 'openai-how-we-measure-alignment', 'gemini-4-live-translate', 'bair-frontiercs-2');
UPDATE articles SET audience = 'health ai' WHERE audience IS NULL AND substr(id, 12) IN ('anthropic-claude-conjectures', 'alphafold-kinome', 'cellgemma');
UPDATE articles SET audience = 'ai biz' WHERE audience IS NULL AND substr(id, 12) IN ('meta-anonymizing-unstructured-data', 'anthropic-independent-evaluators', 'anthropic-risk-report-updates');
UPDATE articles SET audience = 'health' WHERE audience IS NULL AND substr(id, 12) IN ('google-outbreak-resilience');
UPDATE articles SET audience = 'dev' WHERE audience IS NULL AND substr(id, 12) IN ('nvidia-signed-agent-skills-oci', 'hf-tokenizers-v1', 'google-adk-java-2', 'llama-cpp-v1-2-0', 'github-copilot-fusion-energy', 'hf-diffusers-js', 'meta-ai-privacy-vulnerability-discovery', 'cloudflare-infire-open-source', 'github-copilot-programmatic-tool-calling', 'claude-async-tools', 'openai-codex-nemesiis-response', 'hf-post-quantum-ssh');
UPDATE articles SET audience = 'biz ai' WHERE audience IS NULL AND substr(id, 12) IN ('anthropic-deceptive-recruitment', 'nist-si-rmf-2-draft', 'eu-ai-office-manipulation-report', 'aws-trainium3sr');
UPDATE articles SET audience = 'biz dev' WHERE audience IS NULL AND substr(id, 12) IN ('aws-anthropic-claude-on-premises');
