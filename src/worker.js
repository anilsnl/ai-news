import { LANGS, T, ABOUT } from './i18n.js';
import { layout, card, md, esc, plain, fmtDate, ttsButton } from './render.js';
import { coverSvg } from './cover.js';
import { runFeeds } from './feeds.js';

const PAGE_SIZE = 12;
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

const html = (body, status = 200, maxAge = 120) => new Response(body, {
  status,
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': `public, max-age=${maxAge}`, ...SECURITY_HEADERS },
});

const ARTICLE_COLS = `a.id, a.slug, a.story_id, a.kind, a.is_development, a.organization, a.published_at, a.primary_url, i.title, i.summary`;

async function attachTags(env, rows) {
  if (!rows.length) return rows;
  const { results } = await env.DB.prepare(
    `SELECT at.article_id, t.slug, t.name_tr, t.name_en, t.hue FROM article_tags at JOIN tags t ON t.slug = at.tag_slug
     WHERE at.article_id IN (SELECT value FROM json_each(?1)) ORDER BY at.position`
  ).bind(JSON.stringify(rows.map((r) => r.id))).all();
  const by = new Map();
  for (const r of results) (by.get(r.article_id) || by.set(r.article_id, []).get(r.article_id)).push(r);
  for (const r of rows) r.tags = by.get(r.id) || [];
  return rows;
}

async function listArticles(env, lang, { tag, page = 1, limit = PAGE_SIZE } = {}) {
  const off = (page - 1) * limit;
  const q = tag
    ? env.DB.prepare(`SELECT ${ARTICLE_COLS} FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
        JOIN article_tags x ON x.article_id = a.id AND x.tag_slug = ?4
        WHERE a.status = 'published' ORDER BY a.published_at DESC, a.created_at DESC LIMIT ?2 OFFSET ?3`).bind(lang, limit + 1, off, tag)
    : env.DB.prepare(`SELECT ${ARTICLE_COLS} FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
        WHERE a.status = 'published' ORDER BY a.published_at DESC, a.created_at DESC LIMIT ?2 OFFSET ?3`).bind(lang, limit + 1, off);
  const { results } = await q.all();
  const hasMore = results.length > limit;
  return { rows: await attachTags(env, results.slice(0, limit)), hasMore };
}

async function homePage(env, lang, url) {
  const t = T[lang];
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const tagSlug = url.pathname.match(/^\/(?:tr|en)\/tag\/([a-z0-9-]+)\/?$/)?.[1];
  let tag = null;
  if (tagSlug) {
    tag = await env.DB.prepare('SELECT * FROM tags WHERE slug = ?1').bind(tagSlug).first();
    if (!tag) return notFound(env, lang);
  }
  const [{ rows, hasMore }, { results: tags }] = await Promise.all([
    listArticles(env, lang, { tag: tagSlug, page }),
    env.DB.prepare(`SELECT t.slug, t.name_tr, t.name_en, COUNT(x.article_id) n FROM tags t JOIN article_tags x ON x.tag_slug = t.slug
      JOIN articles a ON a.id = x.article_id AND a.status = 'published' GROUP BY t.slug ORDER BY n DESC LIMIT 14`).all(),
  ]);
  const base = tagSlug ? `/${lang}/tag/${tagSlug}` : `/${lang}/`;
  const tagBar = `<nav class="tagbar" aria-label="${esc(t.tags)}"><a class="chip${tagSlug ? '' : ' on'}" href="/${lang}/">${esc(t.all)}</a>${tags
    .map((g) => `<a class="chip${g.slug === tagSlug ? ' on' : ''}" href="/${lang}/tag/${g.slug}">${esc(lang === 'tr' ? g.name_tr : g.name_en)}</a>`).join('')}</nav>`;
  const heading = tag ? (lang === 'tr' ? tag.name_tr : tag.name_en) : t.latest;
  let cards = '';
  if (!rows.length) cards = `<p class="empty">${esc(t.empty)}</p>`;
  else if (page === 1 && !tagSlug) cards = card(rows[0], lang, true) + `<div class="grid">${rows.slice(1).map((r) => card(r, lang)).join('')}</div>`;
  else cards = `<div class="grid">${rows.map((r) => card(r, lang)).join('')}</div>`;
  const pager = (page > 1 || hasMore) ? `<nav class="pager">${page > 1 ? `<a href="${base}${page > 2 ? `?page=${page - 1}` : ''}">← ${esc(t.newer)}</a>` : '<span></span>'}${hasMore ? `<a href="${base}?page=${page + 1}">${esc(t.older)} →</a>` : ''}</nav>` : '';
  const body = `<section class="hero"><h1>${esc(heading)}</h1><p>${esc(t.tagline)}</p></section>${tagBar}${cards}${pager}`;
  const other = lang === 'tr' ? 'en' : 'tr';
  return html(layout({ lang, env, title: tag ? heading : '', path: url.pathname + url.search, body, altPath: tagSlug ? `/${other}/tag/${tagSlug}` : `/${other}/` }));
}

async function articlePage(env, lang, slug, url) {
  const t = T[lang];
  const a = await env.DB.prepare(`SELECT ${ARTICLE_COLS}, i.body FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
    WHERE a.slug = ?2 AND a.status = 'published'`).bind(lang, slug).first();
  if (!a) return notFound(env, lang);
  const [[withTags], { results: sources }, { results: timeline }] = await Promise.all([
    attachTags(env, [a]),
    env.DB.prepare('SELECT url, title, publisher, kind FROM sources WHERE article_id = ?1 ORDER BY position, id').bind(a.id).all(),
    env.DB.prepare(`SELECT a.slug, a.published_at, a.is_development, i.title FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
      WHERE a.story_id = ?2 AND a.status = 'published' ORDER BY a.published_at`).bind(lang, a.story_id).all(),
  ]);
  const tagChips = withTags.tags.map((g) => `<a class="chip" href="/${lang}/tag/${g.slug}">${esc(lang === 'tr' ? g.name_tr : g.name_en)}</a>`).join('');
  const srcList = sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.title)}</a><span class="pub">${esc(s.publisher)}${s.kind === 'primary' ? ` · ${esc(t.primary)}` : ''}</span></li>`).join('');
  const tl = timeline.length > 1 ? `<section class="timeline"><h2>${esc(t.timeline)}</h2><ol>${timeline.map((x) => `<li class="${x.slug === a.slug ? 'here' : ''}"><time datetime="${esc(x.published_at)}">${esc(fmtDate(x.published_at, lang))}</time>${x.slug === a.slug ? `<span>${esc(x.title)}</span>` : `<a href="/${lang}/a/${esc(x.slug)}">${esc(x.title)}</a>`}</li>`).join('')}</ol></section>` : '';
  const body = `<article class="story">
  <div class="meta">
    ${a.kind === 'breaking' ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}
    ${a.is_development ? `<span class="badge dev">${esc(t.development)}</span>` : ''}
    <span class="org">${esc(a.organization)}</span><span class="dot">·</span><time datetime="${esc(a.published_at)}" title="${esc(t.published)}">${esc(fmtDate(a.published_at, lang))}</time>
  </div>
  <h1>${esc(a.title)}</h1>
  <figure class="hero-cover"><img src="/cover/${esc(a.id)}.svg" alt="" width="1200" height="630"><figcaption>${esc(t.coverNote)}</figcaption></figure>
  <div class="lead-row">
    <p class="lead">${esc(a.summary)}</p>
  </div>
  <div class="tts-row">
    ${ttsButton(lang, `${plain(a.title)}. ${plain(a.summary)}`, t.listen)}
    ${ttsButton(lang, `${plain(a.title)}. ${plain(a.summary)} ${plain(a.body)}`, t.listenAll, 'ghost')}
  </div>
  <div class="prose">${md(a.body)}</div>
  ${tl}
  <section class="sources"><h2>${esc(t.sources)}</h2><ol>${srcList}</ol><p class="note">${esc(t.disclaimer)}</p></section>
  <div class="chips">${tagChips}</div>
</article>`;
  const other = lang === 'tr' ? 'en' : 'tr';
  return html(layout({ lang, env, title: a.title, description: a.summary, path: url.pathname, body, altPath: `/${other}/a/${a.slug}` }));
}

function aboutPage(env, lang) {
  const t = T[lang];
  const other = lang === 'tr' ? 'en' : 'tr';
  const body = `<article class="story"><h1>${esc(t.about)}</h1><div class="prose">${md(ABOUT[lang])}</div></article>`;
  return html(layout({ lang, env, title: t.about, path: `/${lang}/${t.aboutSlug}`, body, altPath: `/${other}/${T[other].aboutSlug}` }), 200, 3600);
}

function notFound(env, lang = 'tr') {
  const t = T[lang];
  const body = `<section class="hero"><h1>${esc(t.notFound)}</h1><p><a href="/${lang}/">${esc(t.back)}</a></p></section>`;
  return html(layout({ lang, env, title: t.notFound, path: `/${lang}/`, body }), 404, 60);
}

async function cover(env, id) {
  const row = await env.DB.prepare(`SELECT t.slug, t.hue FROM article_tags x JOIN tags t ON t.slug = x.tag_slug WHERE x.article_id = ?1 ORDER BY x.position LIMIT 1`).bind(id).first();
  return new Response(coverSvg(id, row?.slug || 'model', row?.hue ?? 265), {
    headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=86400', ...SECURITY_HEADERS },
  });
}

async function rss(env, lang) {
  const t = T[lang];
  const base = env.SITE_URL || '';
  const { rows } = await listArticles(env, lang, { limit: 30 });
  const x = (s) => esc(s);
  const items = rows.map((a) => `<item><title>${x(a.title)}</title><link>${x(`${base}/${lang}/a/${a.slug}`)}</link><guid isPermaLink="true">${x(`${base}/${lang}/a/${a.slug}`)}</guid><pubDate>${new Date(a.published_at).toUTCString()}</pubDate><description>${x(a.summary)}</description>${a.tags.map((g) => `<category>${x(lang === 'tr' ? g.name_tr : g.name_en)}</category>`).join('')}</item>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${x(env.SITE_NAME || 'AI Haber')}</title><link>${x(`${base}/${lang}/`)}</link><description>${x(t.tagline)}</description><language>${lang}</language>${items}</channel></rss>`;
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=600' } });
}

async function api(env, url) {
  const lang = LANGS.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'tr';
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
  const { rows } = await listArticles(env, lang, { tag: url.searchParams.get('tag') || undefined, limit });
  return Response.json({ lang, items: rows.map((a) => ({ ...a, url: `${env.SITE_URL || ''}/${lang}/a/${a.slug}`, tags: a.tags.map((g) => g.slug) })) }, {
    headers: { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' },
  });
}

async function route(request, env) {
  const url = new URL(request.url);
  const p = url.pathname;
  if (p === '/') {
    const al = (request.headers.get('accept-language') || '').toLowerCase();
    const lang = al.startsWith('en') ? 'en' : 'tr';
    return Response.redirect(`${url.origin}/${lang}/`, 302);
  }
  if (p === '/api/articles') return api(env, url);
  let m;
  if ((m = p.match(/^\/cover\/([a-z0-9-]+)\.svg$/))) return cover(env, m[1]);
  if ((m = p.match(/^\/(tr|en)\/?$/))) return homePage(env, m[1], url);
  if ((m = p.match(/^\/(tr|en)\/tag\/[a-z0-9-]+\/?$/))) return homePage(env, m[1], url);
  if ((m = p.match(/^\/(tr|en)\/a\/([a-z0-9-]+)\/?$/))) return articlePage(env, m[1], m[2], url);
  if ((m = p.match(/^\/(tr|en)\/rss\.xml$/))) return rss(env, m[1]);
  if (p === '/tr/hakkinda' || p === '/en/about') return aboutPage(env, p.slice(1, 3));
  if (p === '/tr/about') return Response.redirect(`${url.origin}/tr/hakkinda`, 301);
  if (p === '/en/hakkinda') return Response.redirect(`${url.origin}/en/about`, 301);
  return notFound(env, p.startsWith('/en') ? 'en' : 'tr');
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const cache = caches.default;
    const key = new Request(new URL(request.url).toString(), { method: 'GET' });
    const hit = await cache.match(key);
    if (hit) return hit;
    let res;
    try {
      res = await route(request, env);
    } catch (e) {
      console.error(e);
      return new Response('Temporary error', { status: 503, headers: { 'retry-after': '30' } });
    }
    if (res.status === 200 && request.method === 'GET') ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runFeeds(env));
  },
};
