// Official RSS/Atom feeds watched for breaking news. Only first-party sources.
// Anthropic, Meta AI, DeepSeek, xAI and Qwen have no working public feed; the editorial routine checks their newsrooms
// directly (docs/EDITORIAL.md, "Newsrooms without feeds"). `include` keeps only links whose URL matches (for mixed feeds).
export const FEEDS = [
  { id: 'openai',        org: 'OpenAI',             url: 'https://openai.com/news/rss.xml' },
  { id: 'deepmind',      org: 'Google DeepMind',    url: 'https://deepmind.google/blog/rss.xml' },
  { id: 'google-ai',     org: 'Google',             url: 'https://blog.google/technology/ai/rss/' },
  { id: 'google-blog',   org: 'Google',             url: 'https://blog.google/rss/', include: /blog\.google\/(innovation-and-ai|technology\/(ai|developers)|products\/gemini)/ },
  { id: 'google-research', org: 'Google Research',  url: 'https://research.google/blog/rss/' },
  { id: 'msr',           org: 'Microsoft Research', url: 'https://www.microsoft.com/en-us/research/feed/' },
  { id: 'microsoft',     org: 'Microsoft',          url: 'https://blogs.microsoft.com/?feed=rss2' },
  { id: 'mistral',       org: 'Mistral AI',         url: 'https://mistral.ai/news/rss' },
  { id: 'nvidia-news',   org: 'NVIDIA',             url: 'https://nvidianews.nvidia.com/releases.xml' },
  { id: 'huggingface',   org: 'Hugging Face',       url: 'https://huggingface.co/blog/feed.xml' },
  { id: 'nvidia',        org: 'NVIDIA',             url: 'https://blogs.nvidia.com/feed/' },
  { id: 'aws-ml',        org: 'AWS',                url: 'https://aws.amazon.com/blogs/machine-learning/feed/' },
  { id: 'mit',           org: 'MIT News',           url: 'https://news.mit.edu/topic/mitartificial-intelligence2-rss.xml' },
  { id: 'bair',          org: 'Berkeley AI Research', url: 'https://bair.berkeley.edu/blog/feed.xml' },
  { id: 'cloudflare-ai', org: 'Cloudflare',         url: 'https://blog.cloudflare.com/tag/ai/rss/' },
  { id: 'apple-ml',      org: 'Apple Machine Learning Research', url: 'https://machinelearning.apple.com/rss.xml' },
  { id: 'nvidia-dev',    org: 'NVIDIA Developer',   url: 'https://developer.nvidia.com/blog/feed' },
  { id: 'google-dev',    org: 'Google for Developers', url: 'https://developers.googleblog.com/feeds/posts/default' },
  { id: 'meta-eng',      org: 'Meta Engineering',   url: 'https://engineering.fb.com/feed/' },
  { id: 'github-ai',     org: 'GitHub',             url: 'https://github.blog/ai-and-ml/feed/' },
  // Open-source AI: official project blogs and release pages (pre-releases are skipped below).
  { id: 'pytorch',       org: 'PyTorch',            url: 'https://pytorch.org/feed/', oss: true },
  { id: 'qwen',          org: 'Qwen',               url: 'https://qwenlm.github.io/blog/index.xml', oss: true },
  { id: 'langchain',     org: 'LangChain',          url: 'https://blog.langchain.dev/rss/', oss: true },
  { id: 'gh-ollama',     org: 'Ollama',             url: 'https://github.com/ollama/ollama/releases.atom', oss: true, release: true },
  { id: 'gh-vllm',       org: 'vLLM',               url: 'https://github.com/vllm-project/vllm/releases.atom', oss: true, release: true },
  { id: 'gh-transformers', org: 'Hugging Face Transformers', url: 'https://github.com/huggingface/transformers/releases.atom', oss: true, release: true },
  // PyTorch's GitHub release feed is flooded with CI tags (viable/strict, trunk); PyPI lists only real releases.
  { id: 'pypi-torch',    org: 'PyTorch',            url: 'https://pypi.org/rss/project/torch/releases.xml', oss: true, release: true },
  { id: 'gh-llamacpp',   org: 'llama.cpp',          url: 'https://github.com/ggml-org/llama.cpp/releases.atom', oss: true, release: true, majorOnly: true },
];

// Release feeds: skip pre-releases; for very busy projects keep only x.y.0 style releases.
const PRERELEASE = /\b(rc\d*|alpha|beta|preview|nightly|dev\d*|pre)\b|-rc|\.dev/i;
function keepRelease(f, title) {
  if (!f.release) return true;
  if (PRERELEASE.test(title) || /^(viable|trunk|ciflow|nightly)\//i.test(title)) return false;
  if (f.majorOnly) return /\bv?\d+\.\d+(\.0)?\b/.test(title) && !/\bb\d{3,}\b/.test(title);
  return true;
}

const MAX_AGE_DAYS = 3;
const FEEDS_PER_RUN = 4; // keeps each cron run well inside the free plan's CPU limit

function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, '').trim();
}

function pick(block, tag) {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? decode(m[1]) : '';
}

export function parseFeed(xml) {
  const items = [];
  const re = /<(item|entry)[\s>][\s\S]*?<\/\1>/gi;
  let m;
  while ((m = re.exec(xml)) && items.length < 30) {
    const b = m[0];
    let link = pick(b, 'link');
    if (!link) {
      const lm = b.match(/<link[^>]*href="([^"]+)"[^>]*\/?>/i);
      if (lm) link = lm[1];
    }
    const title = pick(b, 'title');
    const date = pick(b, 'pubDate') || pick(b, 'published') || pick(b, 'updated') || pick(b, 'dc:date');
    // A short description, so an editor never has to judge an item by its title alone.
    const summary = (pick(b, 'description') || pick(b, 'summary') || pick(b, 'content') || pick(b, 'content:encoded'))
      .replace(/\s+/g, ' ').slice(0, 600);
    if (link && title && /^https:\/\//.test(link)) items.push({ link: link.split('#')[0], title, date, summary });
  }
  return items;
}

export async function runFeeds(env) {
  const { results: state } = await env.DB.prepare('SELECT feed, last_run FROM feed_state').all();
  const lastRun = new Map(state.map((r) => [r.feed, r.last_run || '']));
  const due = [...FEEDS].sort((a, b) => (lastRun.get(a.id) || '').localeCompare(lastRun.get(b.id) || '')).slice(0, FEEDS_PER_RUN);
  const cutoff = Date.now() - MAX_AGE_DAYS * 86400e3;
  const now = new Date().toISOString();

  await Promise.all(due.map(async (f) => {
    let status = 'ok', count = 0;
    try {
      const res = await fetch(f.url, { headers: { 'user-agent': 'ai-news-bot/1.0 (+https://ai.senel.tr/tr/hakkinda)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, cf: { cacheTtl: 300 } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const items = parseFeed(await res.text()).filter((it) => {
        const t = Date.parse(it.date);
        return (Number.isNaN(t) || t >= cutoff) && keepRelease(f, it.title) && (!f.include || f.include.test(it.link));
      });
      if (items.length) {
        const stmt = env.DB.prepare('INSERT OR IGNORE INTO feed_items (feed, url, title, published_at, summary) VALUES (?1, ?2, ?3, ?4, ?5)');
        const out = await env.DB.batch(items.map((it) => {
          const t = Date.parse(it.date);
          return stmt.bind(f.id, it.link, it.title.slice(0, 300), Number.isNaN(t) ? null : new Date(t).toISOString(), it.summary || null);
        }));
        count = out.reduce((n, r) => n + (r.meta?.changes || 0), 0);
      }
    } catch (e) {
      status = String(e.message || e).slice(0, 120);
    }
    await env.DB.prepare('INSERT INTO feed_state (feed, last_run, last_status, last_count) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(feed) DO UPDATE SET last_run = ?2, last_status = ?3, last_count = ?4')
      .bind(f.id, now, status, count).run();
  }));
}

// ---- AI ratings (openly licensed leaderboard data) ----
// LMArena publishes its leaderboard as a Hugging Face dataset under CC BY 4.0:
// https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset . We read only that dataset (never the website,
// whose terms forbid scraping), through Hugging Face's public datasets-server JSON API.
export const BOARDS = [
  { id: 'lmarena-text',   config: 'text_style_control', cats: true },
  { id: 'lmarena-webdev', config: 'webdev' },
  { id: 'lmarena-vision', config: 'vision_style_control' },
  { id: 'lmarena-search', config: 'search_style_control' },
  { id: 'lmarena-docs',   config: 'document_style_control' },
  { id: 'lmarena-t2i',    config: 'text_to_image' },
  { id: 'lmarena-edit',   config: 'image_edit' },
  { id: 'lmarena-t2v',    config: 'text_to_video' },
  { id: 'lmarena-i2v',    config: 'image_to_video' },
];
const RATINGS_TOP = 25;
const RATINGS_EVERY_H = 12;

export async function ratingsDue(env) {
  const r = await env.DB.prepare('SELECT MAX(fetched_at) last FROM ratings').first();
  if (!r?.last || Date.now() - Date.parse(r.last) > RATINGS_EVERY_H * 3600e3) return true;
  // A board added since the last run has no state row yet: fetch it now rather than waiting up to 12 hours.
  const s = await env.DB.prepare("SELECT COUNT(*) n FROM feed_state WHERE feed LIKE 'ratings:%'").first();
  if ((s?.n || 0) < BOARDS.length) return true;
  const c = await env.DB.prepare("SELECT COUNT(*) n FROM feed_state WHERE feed LIKE 'ratings-cats:%'").first();
  return (c?.n || 0) < BOARDS.filter((b) => b.cats).length;
}

export async function runRatings(env) {
  const now = new Date().toISOString();
  const where = encodeURIComponent(`"category"='overall'`);
  for (const b of BOARDS) {
    try {
      const url = `https://datasets-server.huggingface.co/filter?dataset=lmarena-ai/leaderboard-dataset&config=${b.config}&split=latest&where=${where}&offset=0&length=60`;
      const res = await fetch(url, { headers: { 'user-agent': 'ai-news-bot/1.0 (+https://ai.senel.tr/tr/hakkinda)', accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const rows = (data.rows || []).map((r) => r.row).filter((r) => r && r.model_name && Number.isFinite(r.rank));
      if (!rows.length) throw new Error('no rows');
      // Keep only the newest publish date, then the top N by rank.
      const newest = rows.reduce((m, r) => (r.leaderboard_publish_date > m ? r.leaderboard_publish_date : m), '');
      const top = rows.filter((r) => r.leaderboard_publish_date === newest).sort((x, y) => x.rank - y.rank).slice(0, RATINGS_TOP);
      const ins = env.DB.prepare(`INSERT INTO ratings (board, rank, model, organization, license, score, score_lower, score_upper, votes, published, fetched_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM ratings WHERE board = ?1').bind(b.id),
        ...top.map((r) => ins.bind(b.id, r.rank, String(r.model_name).slice(0, 120), r.organization || null, r.license || null,
          r.rating ?? null, r.rating_lower ?? null, r.rating_upper ?? null, Math.round(r.vote_count || 0), newest, now)),
      ]);
      await env.DB.prepare('INSERT INTO feed_state (feed, last_run, last_status, last_count) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(feed) DO UPDATE SET last_run = ?2, last_status = ?3, last_count = ?4')
        .bind('ratings:' + b.id, now, 'ok', top.length).run();
      if (b.cats) await runRatingCats(env, b, newest, now);
    } catch (e) {
      await env.DB.prepare('INSERT INTO feed_state (feed, last_run, last_status, last_count) VALUES (?1, ?2, ?3, 0) ON CONFLICT(feed) DO UPDATE SET last_run = ?2, last_status = ?3, last_count = 0')
        .bind('ratings:' + b.id, now, String(e.message || e).slice(0, 120)).run();
    }
  }
}

// Category leaderboards (coding, maths, languages and so on) from the same dataset and publish date as the board's
// overall list. Stored in the ratings table under board ids like "lmarena-text~coding", top RATING_CAT_TOP each.
export const CAT_SEP = '~';
const RATING_CAT_TOP = 10;
async function runRatingCats(env, b, newest, now) {
  const key = 'ratings-cats:' + b.id;
  try {
    const where = encodeURIComponent(`"category"!='overall' AND "leaderboard_publish_date"='${newest.replace(/'/g, '')}' AND "rank"<=${RATING_CAT_TOP}`);
    const rows = [];
    for (let offset = 0; offset < 1000; offset += 100) {
      const url = `https://datasets-server.huggingface.co/filter?dataset=lmarena-ai/leaderboard-dataset&config=${b.config}&split=latest&where=${where}&offset=${offset}&length=100`;
      const res = await fetch(url, { headers: { 'user-agent': 'ai-news-bot/1.0 (+https://ai.senel.tr/tr/hakkinda)', accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' at ' + offset);
      const data = await res.json();
      const page = (data.rows || []).map((r) => r.row).filter((r) => r && r.model_name && r.category && Number.isFinite(r.rank));
      rows.push(...page);
      if (page.length < 100 || rows.length >= (data.num_rows_total || 0)) break;
    }
    if (!rows.length) throw new Error('no rows');
    const ins = env.DB.prepare(`INSERT OR REPLACE INTO ratings (board, rank, model, organization, license, score, score_lower, score_upper, votes, published, fetched_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM ratings WHERE board LIKE ?1').bind(b.id + CAT_SEP + '%'),
      ...rows.map((r) => ins.bind(b.id + CAT_SEP + String(r.category).slice(0, 60), r.rank, String(r.model_name).slice(0, 120), r.organization || null,
        r.license || null, r.rating ?? null, r.rating_lower ?? null, r.rating_upper ?? null, Math.round(r.vote_count || 0), newest, now)),
    ]);
    const cats = new Set(rows.map((r) => r.category));
    await env.DB.prepare('INSERT INTO feed_state (feed, last_run, last_status, last_count) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(feed) DO UPDATE SET last_run = ?2, last_status = ?3, last_count = ?4')
      .bind(key, now, 'ok ' + cats.size + ' categories', rows.length).run();
  } catch (e) {
    await env.DB.prepare('INSERT INTO feed_state (feed, last_run, last_status, last_count) VALUES (?1, ?2, ?3, 0) ON CONFLICT(feed) DO UPDATE SET last_run = ?2, last_status = ?3, last_count = 0')
      .bind(key, now, String(e.message || e).slice(0, 120)).run();
  }
}
