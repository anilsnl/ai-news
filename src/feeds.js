// Official RSS/Atom feeds watched for breaking news. Only first-party sources.
// Anthropic has no public feed; the Claude editorial routine checks anthropic.com/news directly.
export const FEEDS = [
  { id: 'openai',        org: 'OpenAI',             url: 'https://openai.com/news/rss.xml' },
  { id: 'deepmind',      org: 'Google DeepMind',    url: 'https://deepmind.google/blog/rss.xml' },
  { id: 'google-ai',     org: 'Google',             url: 'https://blog.google/technology/ai/rss/' },
  { id: 'google-research', org: 'Google Research',  url: 'https://research.google/blog/rss/' },
  { id: 'msr',           org: 'Microsoft Research', url: 'https://www.microsoft.com/en-us/research/feed/' },
  { id: 'huggingface',   org: 'Hugging Face',       url: 'https://huggingface.co/blog/feed.xml' },
  { id: 'nvidia',        org: 'NVIDIA',             url: 'https://blogs.nvidia.com/feed/' },
  { id: 'aws-ml',        org: 'AWS',                url: 'https://aws.amazon.com/blogs/machine-learning/feed/' },
  { id: 'mit',           org: 'MIT News',           url: 'https://news.mit.edu/topic/mitartificial-intelligence2-rss.xml' },
  { id: 'bair',          org: 'Berkeley AI Research', url: 'https://bair.berkeley.edu/blog/feed.xml' },
  { id: 'cloudflare-ai', org: 'Cloudflare',         url: 'https://blog.cloudflare.com/tag/ai/rss/' },
];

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
    if (link && title && /^https:\/\//.test(link)) items.push({ link: link.split('#')[0], title, date });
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
        return Number.isNaN(t) || t >= cutoff;
      });
      if (items.length) {
        const stmt = env.DB.prepare('INSERT OR IGNORE INTO feed_items (feed, url, title, published_at) VALUES (?1, ?2, ?3, ?4)');
        const out = await env.DB.batch(items.map((it) => {
          const t = Date.parse(it.date);
          return stmt.bind(f.id, it.link, it.title.slice(0, 300), Number.isNaN(t) ? null : new Date(t).toISOString());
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
