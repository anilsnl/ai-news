import { LANGS, LANG_META, T, ABOUT, SLUGS, slugKey, tagName } from './i18n.js';
import { layout, card, slider, md, speakable, esc, plain, fmtDate, ttsButton, shareBlock, searchForm, orgText } from './render.js';
import { ratingsPage } from './ratings.js';
import { coverSvg } from './cover.js';
import { search, highlight } from './search.js';
import { runFeeds, runRatings, ratingsDue } from './feeds.js';

const PAGE_SIZE = 12;
const LANG_RE = LANGS.join('|');
const DEV_TAG = 'developer'; // the "For developers" section lists articles with this tag
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

// Caching: `edge` is how long this data centre's cache (caches.default, honours s-maxage) keeps a page,
// so most views never reach D1. `browser` stays short so readers see new stories soon after a routine insert.
// See CLAUDE.md "Caching and limits".
const TTL = { list: 300, article: 1800, search: 60, searchEmpty: 3600, about: 86400, ratings: 1800, notFound: 60 };
const cc = (edge, browser = Math.min(edge, 60)) => `public, max-age=${browser}, s-maxage=${edge}`;
const html = (body, status = 200, edge = TTL.list) => new Response(body, {
  status,
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cc(edge), ...SECURITY_HEADERS },
});
const xml = (body, edge = 3600) => new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': cc(edge, 600) } });
const allLangs = (fn) => Object.fromEntries(LANGS.map((l) => [l, fn(l)]));
const sectionPath = (key, l) => `/${l}/${SLUGS[key][l]}`;
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

const ARTICLE_COLS = `a.id, a.slug, a.story_id, a.kind, a.is_development, a.organization, a.published_at, a.updated_at, a.primary_url, i.title, i.summary`;
const TAG_COLS = `t.slug, t.name_tr, t.name_en, t.name_de, t.hue`;

async function attachTags(env, rows) {
  if (!rows.length) return rows;
  const { results } = await env.DB.prepare(
    `SELECT at.article_id, ${TAG_COLS} FROM article_tags at JOIN tags t ON t.slug = at.tag_slug
     WHERE at.article_id IN (SELECT value FROM json_each(?1)) ORDER BY at.position`
  ).bind(JSON.stringify(rows.map((r) => r.id))).all();
  const by = new Map();
  for (const r of results) (by.get(r.article_id) || by.set(r.article_id, []).get(r.article_id)).push(r);
  for (const r of rows) r.tags = by.get(r.id) || [];
  return rows;
}

// An article is featured while featured_until is in the future (see migrations/0002_featured_media_ratings.sql).
const NOW_SQL = `strftime('%Y-%m-%dT%H:%M:%SZ','now')`;
const IS_FEATURED = `(a.featured_until IS NOT NULL AND a.featured_until > ${NOW_SQL})`;

async function featuredArticles(env, lang, limit = 6) {
  const { results } = await env.DB.prepare(`SELECT ${ARTICLE_COLS} FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
    WHERE a.status = 'published' AND ${IS_FEATURED} ORDER BY a.featured_rank DESC, a.published_at DESC LIMIT ?2`).bind(lang, limit).all();
  return attachTags(env, results);
}

async function listArticles(env, lang, { tag, page = 1, limit = PAGE_SIZE, excludeFeatured = false } = {}) {
  const off = (page - 1) * limit;
  const notFeatured = excludeFeatured ? ` AND NOT ${IS_FEATURED}` : '';
  const q = tag
    ? env.DB.prepare(`SELECT ${ARTICLE_COLS} FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
        JOIN article_tags x ON x.article_id = a.id AND x.tag_slug = ?4
        WHERE a.status = 'published'${notFeatured} ORDER BY a.published_at DESC, a.created_at DESC LIMIT ?2 OFFSET ?3`).bind(lang, limit + 1, off, tag)
    : env.DB.prepare(`SELECT ${ARTICLE_COLS} FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
        WHERE a.status = 'published'${notFeatured} ORDER BY a.published_at DESC, a.created_at DESC LIMIT ?2 OFFSET ?3`).bind(lang, limit + 1, off);
  const { results } = await q.all();
  const hasMore = results.length > limit;
  return { rows: await attachTags(env, results.slice(0, limit)), hasMore };
}

const popularTags = (env) => env.DB.prepare(`SELECT ${TAG_COLS}, COUNT(x.article_id) n FROM tags t JOIN article_tags x ON x.tag_slug = t.slug
  JOIN articles a ON a.id = x.article_id AND a.status = 'published' GROUP BY t.slug ORDER BY n DESC LIMIT 14`).all();

function websiteLd(env, lang) {
  const base = env.SITE_URL || '';
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: T[lang].siteName,
    url: `${base}/${lang}/`,
    inLanguage: LANG_META[lang].locale,
    description: T[lang].tagline,
    publisher: { '@type': 'Organization', name: T[lang].siteName, logo: { '@type': 'ImageObject', url: `${base}/icons/icon-512.png` } },
    potentialAction: { '@type': 'SearchAction', target: `${base}${sectionPath('search', lang)}?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
  };
}

// Home page, tag pages and the "For developers" section share one listing view.
async function listingPage(env, lang, url, { tagSlug = null, section = null } = {}) {
  const t = T[lang];
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const filterTag = section === 'dev' ? DEV_TAG : tagSlug;
  let tag = null;
  if (tagSlug) {
    tag = await env.DB.prepare(`SELECT ${TAG_COLS} FROM tags t WHERE t.slug = ?1`).bind(tagSlug).first();
    if (!tag) return notFound(env, lang);
  }
  // Home page: featured stories go in the slider and stay out of the date-ordered list. Other listings show everything.
  const isHome = !filterTag;
  const [featured, { rows, hasMore }, { results: tags }] = await Promise.all([
    isHome && page === 1 ? featuredArticles(env, lang) : Promise.resolve([]),
    listArticles(env, lang, { tag: filterTag, page, excludeFeatured: isHome }),
    popularTags(env),
  ]);
  const base = section ? sectionPath(section, lang) : tagSlug ? `/${lang}/tag/${tagSlug}` : `/${lang}/`;
  const alts = allLangs((l) => (section ? sectionPath(section, l) : tagSlug ? `/${l}/tag/${tagSlug}` : `/${l}/`));
  const tagBar = section ? '' : `<nav class="tagbar" aria-label="${esc(t.tags)}"><a class="chip${tagSlug ? '' : ' on'}" href="/${lang}/"${tagSlug ? '' : ' aria-current="page"'}>${esc(t.all)}</a>${tags
    .map((g) => `<a class="chip${g.slug === tagSlug ? ' on' : ''}" href="/${lang}/tag/${g.slug}"${g.slug === tagSlug ? ' aria-current="page"' : ''}>${esc(tagName(g, lang))}</a>`).join('')}</nav>`;
  const heading = section === 'dev' ? t.dev : tag ? tagName(tag, lang) : t.latest;
  let cards = '';
  if (!rows.length) cards = featured.length ? '' : `<p class="empty">${esc(t.empty)}</p>`;
  else if (featured.length) cards = `<h2 class="section-title">${esc(t.latest)}</h2><div class="grid">${rows.map((r) => card(r, lang)).join('')}</div>`;
  else if (page === 1 && isHome) cards = card(rows[0], lang, true) + `<div class="grid">${rows.slice(1).map((r) => card(r, lang)).join('')}</div>`;
  else cards = `<div class="grid">${rows.map((r) => card(r, lang)).join('')}</div>`;
  const pager = (page > 1 || hasMore) ? `<nav class="pager">${page > 1 ? `<a href="${base}${page > 2 ? `?page=${page - 1}` : ''}" rel="prev">← ${esc(t.newer)}</a>` : '<span></span>'}${hasMore ? `<a href="${base}?page=${page + 1}" rel="next">${esc(t.older)} →</a>` : ''}</nav>` : '';
  const heroTitle = featured.length ? t.featured : heading;
  const intro = section === 'dev' ? t.devIntro : t.tagline;
  const body = `<section class="hero"><h1>${esc(heroTitle)}</h1><p>${esc(intro)}</p></section>${tagBar}${featured.length ? slider(featured, lang) : ''}${cards}${pager}`;
  const title = section || tag ? heading : '';
  const canonical = page > 1 ? `${base}?page=${page}` : base;
  return html(layout({ lang, env, title, description: section ? t.devIntro : undefined, path: url.pathname, canonical, body, alts, jsonld: isHome ? websiteLd(env, lang) : null }));
}

// Related stories: other stories sharing the most tags (the same story's updates are already in the timeline). Cheap, no AI.
async function relatedArticles(env, lang, a) {
  const { results } = await env.DB.prepare(`SELECT ${ARTICLE_COLS}, COUNT(*) AS shared FROM article_tags x
      JOIN articles a ON a.id = x.article_id AND a.status = 'published' AND a.id != ?1 AND a.story_id != ?3
      JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?2
    WHERE x.tag_slug IN (SELECT tag_slug FROM article_tags WHERE article_id = ?1)
    GROUP BY a.id ORDER BY shared DESC, a.published_at DESC LIMIT 3`).bind(a.id, lang, a.story_id).all();
  return attachTags(env, results);
}

async function articlePage(env, lang, slug, url) {
  const t = T[lang];
  const base = env.SITE_URL || '';
  const a = await env.DB.prepare(`SELECT ${ARTICLE_COLS}, i.body FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
    WHERE a.slug = ?2 AND a.status = 'published'`).bind(lang, slug).first();
  if (!a) {
    // The article may exist in another language only: send the reader there rather than to a 404.
    const other = await env.DB.prepare(`SELECT i.lang FROM articles a JOIN article_i18n i ON i.article_id = a.id WHERE a.slug = ?1 AND a.status = 'published'
      ORDER BY CASE i.lang WHEN 'en' THEN 0 WHEN 'tr' THEN 1 ELSE 2 END LIMIT 1`).bind(slug).first();
    if (other) return Response.redirect(`${url.origin}/${other.lang}/a/${slug}`, 302);
    return notFound(env, lang);
  }
  const [[withTags], { results: sources }, { results: timeline }, { results: imgs }, { results: langs }, related] = await Promise.all([
    attachTags(env, [a]),
    env.DB.prepare('SELECT url, title, publisher, kind, lang FROM sources WHERE article_id = ?1 ORDER BY position, id').bind(a.id).all(),
    env.DB.prepare(`SELECT a.slug, a.published_at, a.is_development, i.title FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
      WHERE a.story_id = ?2 AND a.status = 'published' ORDER BY a.published_at`).bind(lang, a.story_id).all(),
    env.DB.prepare(`SELECT g.*, m.width, m.height FROM article_images g JOIN media m ON m.id = g.media_id WHERE g.article_id = ?1 ORDER BY g.position`).bind(a.id).all(),
    env.DB.prepare('SELECT lang FROM article_i18n WHERE article_id = ?1').bind(a.id).all(),
    relatedArticles(env, lang, a),
  ]);
  const figs = new Map(imgs.map((g) => [g.position, g]));
  const have = new Set(langs.map((r) => r.lang));
  const alts = Object.fromEntries(LANGS.filter((l) => have.has(l)).map((l) => [l, `/${l}/a/${a.slug}`]));
  const url0 = `${base}/${lang}/a/${a.slug}`;
  const tagChips = withTags.tags.map((g) => `<a class="chip" href="/${lang}/tag/${g.slug}">${esc(tagName(g, lang))}</a>`).join('');
  const srcList = sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener" target="_blank"${s.lang && s.lang !== lang ? ` lang="${esc(s.lang)}"` : ''}>${esc(s.title)}</a><span class="pub">${esc(s.publisher)}${s.kind === 'primary' ? ` · ${esc(t.primary)}` : ''}</span></li>`).join('');
  const tl = timeline.length > 1 ? `<section class="timeline"><h2>${esc(t.timeline)}</h2><ol>${timeline.map((x) => `<li class="${x.slug === a.slug ? 'here' : ''}"><time datetime="${esc(x.published_at)}">${esc(fmtDate(x.published_at, lang))}</time>${x.slug === a.slug ? `<span aria-current="page">${esc(x.title)}</span>` : `<a href="/${lang}/a/${esc(x.slug)}">${esc(x.title)}</a>`}</li>`).join('')}</ol></section>` : '';
  const isDev = withTags.tags.some((g) => g.slug === DEV_TAG);
  const crumb2 = isDev ? `<li><a href="${sectionPath('dev', lang)}">${esc(t.dev)}</a></li>`
    : withTags.tags[0] ? `<li><a href="/${lang}/tag/${withTags.tags[0].slug}">${esc(tagName(withTags.tags[0], lang))}</a></li>` : '';
  const rel = related.length ? `<section class="related" aria-labelledby="rel-h"><h2 id="rel-h">${esc(t.related)}</h2><div class="grid">${related.map((r) => card(r, lang, false, 'h3')).join('')}</div></section>` : '';
  const body = `<nav class="crumbs" aria-label="${esc(t.breadcrumb)}"><ol><li><a href="/${lang}/">${esc(t.home)}</a></li>${crumb2}</ol></nav>
<article class="story">
  <div class="meta">
    ${a.kind === 'breaking' ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}
    ${a.is_development ? `<span class="badge dev">${esc(t.development)}</span>` : ''}
    <span class="org">${esc(orgText(a.organization, lang))}</span><span class="dot">·</span><time datetime="${esc(a.published_at)}" title="${esc(t.published)}">${esc(fmtDate(a.published_at, lang))}</time>
  </div>
  <h1>${esc(a.title)}</h1>
  <figure class="hero-cover"><img src="/cover/${esc(a.id)}.svg" alt="" width="1200" height="630"><figcaption>${esc(t.coverNote)}</figcaption></figure>
  <div class="lead-row">
    <p class="lead">${esc(a.summary)}</p>
  </div>
  <div class="tts-row">
    ${ttsButton(lang, `${plain(a.title)}. ${plain(a.summary)}`, t.listen)}
    ${ttsButton(lang, `${plain(a.title)}. ${plain(a.summary)} ${speakable(a.body, figs, lang)}`, t.listenAll, 'ghost')}
  </div>
  <div class="prose">${md(a.body, figs, lang)}</div>
  ${tl}
  <section class="sources"><h2>${esc(t.sources)}</h2><ol>${srcList}</ol><p class="note">${esc(t.disclaimer)}</p></section>
  <div class="chips">${tagChips}</div>
  ${shareBlock(lang, url0, a.title)}
</article>
${rel}`;
  const section = withTags.tags[0] ? tagName(withTags.tags[0], lang) : undefined;
  const jsonld = [{
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: a.title.slice(0, 110),
    description: a.summary,
    inLanguage: LANG_META[lang].locale,
    datePublished: a.published_at,
    dateModified: a.updated_at || a.published_at,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url0 },
    url: url0,
    image: [`${base}/og.png`],
    articleSection: section,
    keywords: withTags.tags.map((g) => tagName(g, lang)).join(', '),
    author: { '@type': 'Organization', name: T[lang].siteName, url: `${base}${sectionPath('about', lang)}` },
    publisher: { '@type': 'Organization', name: T[lang].siteName, logo: { '@type': 'ImageObject', url: `${base}/icons/icon-512.png` } },
    isBasedOn: a.primary_url,
    citation: sources.map((s) => ({ '@type': 'CreativeWork', name: s.title, url: s.url, publisher: { '@type': 'Organization', name: s.publisher } })),
  }, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.home, item: `${base}/${lang}/` },
      { '@type': 'ListItem', position: 2, name: a.title, item: url0 },
    ],
  }];
  return html(layout({
    lang, env, title: a.title, description: a.summary, path: url.pathname, canonical: `/${lang}/a/${a.slug}`, body, alts, jsonld,
    og: { type: 'article', published: a.published_at, modified: a.updated_at, section, tags: withTags.tags.map((g) => tagName(g, lang)) },
  }), 200, TTL.article);
}

async function searchPage(env, lang, url) {
  const t = T[lang];
  const q = (url.searchParams.get('q') || '').trim().slice(0, 120);
  const tag = (url.searchParams.get('tag') || '').replace(/[^a-z0-9-]/g, '').slice(0, 40) || null;
  const page = Math.max(1, Math.min(20, parseInt(url.searchParams.get('page') || '1', 10) || 1));
  const [{ results: tags }, res] = await Promise.all([popularTags(env), q ? search(env, lang, q, { tag, page }) : null]);
  let out = '';
  if (res) {
    const count = res.rows.length + (res.hasMore ? '+' : '');
    if (!res.rows.length) {
      out = `<p class="empty" role="status">${esc(fill(t.noResults, { q }))}</p>`;
    } else {
      const items = res.rows.map((r) => `<li class="hit"><a href="/${lang}/a/${esc(r.slug)}"><h3>${highlight(r.title, res.terms)}</h3></a>
        <p class="hit-meta"><span class="org">${esc(orgText(r.organization, lang))}</span> · <time datetime="${esc(r.published_at)}">${esc(fmtDate(r.published_at, lang))}</time></p>
        <p>${highlight(r.summary, res.terms)}</p></li>`).join('');
      const qs = (p) => `?q=${encodeURIComponent(q)}${tag ? `&amp;tag=${tag}` : ''}${p > 1 ? `&amp;page=${p}` : ''}`;
      const pager = (page > 1 || res.hasMore) ? `<nav class="pager">${page > 1 ? `<a href="${qs(page - 1)}" rel="prev">← ${esc(t.newer)}</a>` : '<span></span>'}${res.hasMore ? `<a href="${qs(page + 1)}" rel="next">${esc(t.older)} →</a>` : ''}</nav>` : '';
      out = `<div role="status"><h2 class="section-title">${esc(fill(t.resultsFor, { q, n: count }))}</h2></div><ol class="hits">${items}</ol>${pager}`;
    }
  }
  const body = `<section class="hero"><h1>${esc(t.searchTitle)}</h1></section>${searchForm(lang, q, tags, tag || '')}<div class="results">${out}</div>`;
  return html(layout({
    lang, env, title: q ? `${t.search}: ${q}` : t.searchTitle, path: sectionPath('search', lang), body,
    alts: allLangs((l) => sectionPath('search', l)), noindex: Boolean(q),
  }), 200, q ? TTL.search : TTL.searchEmpty);
}

function aboutPage(env, lang) {
  const t = T[lang];
  const body = `<article class="story"><h1>${esc(t.about)}</h1><div class="prose">${md(ABOUT[lang])}</div></article>`;
  return html(layout({ lang, env, title: t.about, path: sectionPath('about', lang), body, alts: allLangs((l) => sectionPath('about', l)) }), 200, TTL.about);
}

async function ratings(env, lang) {
  const { title, body } = await ratingsPage(env, lang);
  return html(layout({ lang, env, title, description: title, path: sectionPath('ratings', lang), body, alts: allLangs((l) => sectionPath('ratings', l)) }), 200, TTL.ratings);
}

function notFound(env, lang = 'tr') {
  const t = T[lang];
  const body = `<section class="hero"><h1>${esc(t.notFound)}</h1><p><a href="/${lang}/">${esc(t.back)}</a></p></section>`;
  return html(layout({ lang, env, title: t.notFound, path: `/${lang}/`, body, noindex: true }), 404, TTL.notFound);
}

async function cover(env, id) {
  const row = await env.DB.prepare(`SELECT t.slug, t.hue FROM article_tags x JOIN tags t ON t.slug = x.tag_slug WHERE x.article_id = ?1 ORDER BY x.position LIMIT 1`).bind(id).first();
  return new Response(coverSvg(id, row?.slug || 'model', row?.hue ?? 265), {
    headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=86400', ...SECURITY_HEADERS },
  });
}

async function media(env, id) {
  const row = await env.DB.prepare('SELECT content_type, data_b64 FROM media WHERE id = ?1').bind(id).first();
  if (!row) return new Response('Not found', { status: 404 });
  const bin = Uint8Array.from(atob(row.data_b64), (c) => c.charCodeAt(0));
  return new Response(bin, { headers: { 'content-type': row.content_type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}

async function rss(env, lang) {
  const t = T[lang];
  const base = env.SITE_URL || '';
  const { rows } = await listArticles(env, lang, { limit: 30 });
  const x = (s) => esc(s);
  const items = rows.map((a) => `<item><title>${x(a.title)}</title><link>${x(`${base}/${lang}/a/${a.slug}`)}</link><guid isPermaLink="true">${x(`${base}/${lang}/a/${a.slug}`)}</guid><pubDate>${new Date(a.published_at).toUTCString()}</pubDate><description>${x(a.summary)}</description>${a.tags.map((g) => `<category>${x(tagName(g, lang))}</category>`).join('')}</item>`).join('');
  const body = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${x(T[lang].siteName)}</title><link>${x(`${base}/${lang}/`)}</link><description>${x(t.tagline)}</description><language>${lang}</language>${items}</channel></rss>`;
  return new Response(body, { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': cc(600, 300) } });
}

// Sitemaps: /sitemap.xml is an index of one sitemap per language; each URL lists its other-language versions.
function sitemapIndex(env) {
  const base = env.SITE_URL || '';
  return xml(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${LANGS.map((l) => `<sitemap><loc>${base}/sitemap-${l}.xml</loc></sitemap>`).join('')}</sitemapindex>`);
}

async function sitemap(env, lang) {
  const base = env.SITE_URL || '';
  const [{ results: arts }, { results: tags }] = await Promise.all([
    env.DB.prepare(`SELECT a.slug, a.updated_at, a.published_at, (SELECT group_concat(o.lang) FROM article_i18n o WHERE o.article_id = a.id) AS langs
      FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
      WHERE a.status = 'published' ORDER BY a.published_at DESC LIMIT 5000`).bind(lang).all(),
    env.DB.prepare(`SELECT DISTINCT x.tag_slug AS slug FROM article_tags x JOIN articles a ON a.id = x.article_id AND a.status = 'published'`).all(),
  ]);
  const entry = (fn, langs, lastmod) => `<url><loc>${esc(base + fn(lang))}</loc>${lastmod ? `<lastmod>${esc(String(lastmod).slice(0, 10))}</lastmod>` : ''}${langs
    .map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(base + fn(l))}"/>`).join('')}</url>`;
  const urls = [
    entry((l) => `/${l}/`, LANGS, arts[0]?.published_at),
    entry((l) => sectionPath('dev', l), LANGS),
    entry((l) => sectionPath('ratings', l), LANGS),
    entry((l) => sectionPath('about', l), LANGS),
    ...tags.map((g) => entry((l) => `/${l}/tag/${g.slug}`, LANGS)),
    ...arts.map((a) => entry((l) => `/${l}/a/${a.slug}`, LANGS.filter((l) => String(a.langs || '').split(',').includes(l)), a.updated_at || a.published_at)),
  ];
  return xml(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join('')}</urlset>`);
}

const langParam = (url) => (LANGS.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'tr');

async function api(env, url) {
  const lang = langParam(url);
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
  const { rows } = await listArticles(env, lang, { tag: url.searchParams.get('tag') || undefined, limit });
  return Response.json({ lang, items: rows.map((a) => ({ ...a, url: `${env.SITE_URL || ''}/${lang}/a/${a.slug}`, tags: a.tags.map((g) => g.slug) })) }, {
    headers: { 'cache-control': cc(300), 'access-control-allow-origin': '*' },
  });
}

async function apiSearch(env, url) {
  const lang = langParam(url);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 120);
  const res = q ? await search(env, lang, q, { tag: url.searchParams.get('tag') || null, limit: 20 }) : { rows: [], loose: false };
  return Response.json({ q, lang, loose: res.loose, items: res.rows.map((r) => ({ id: r.id, story_id: r.story_id, title: r.title, summary: r.summary, published_at: r.published_at, url: `${env.SITE_URL || ''}/${lang}/a/${r.slug}` })) }, {
    headers: { 'cache-control': cc(TTL.search), 'access-control-allow-origin': '*' },
  });
}

// Small, bounded list for duplicate checks (see docs/EDITORIAL.md, "Duplicate check"): only the last N days,
// only the fields a dedup decision needs. Never cached, so a story written a minute ago is already in it.
async function apiRecent(env, url) {
  const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get('days') || '30', 10) || 30));
  const { results } = await env.DB.prepare(`SELECT a.id, a.story_id, a.primary_url, a.is_development, a.published_at, a.organization,
      substr(COALESCE(e.title, t.title), 1, 90) AS title_en,
      (SELECT group_concat(lang) FROM article_i18n WHERE article_id = a.id) AS langs
    FROM articles a LEFT JOIN article_i18n e ON e.article_id = a.id AND e.lang = 'en' LEFT JOIN article_i18n t ON t.article_id = a.id AND t.lang = 'tr'
    WHERE a.published_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now', ?1) ORDER BY a.published_at DESC LIMIT 400`).bind(`-${days} days`).all();
  return Response.json({ days, count: results.length, items: results }, { headers: { 'cache-control': 'no-store' } });
}

async function route(request, env) {
  const url = new URL(request.url);
  const p = url.pathname;
  if (p === '/') {
    const al = (request.headers.get('accept-language') || '').toLowerCase();
    const lang = al.split(',').map((x) => x.trim().slice(0, 2)).find((x) => LANGS.includes(x)) || 'tr';
    return Response.redirect(`${url.origin}/${lang}/`, 302);
  }
  if (p === '/api/articles') return api(env, url);
  if (p === '/api/recent') return apiRecent(env, url);
  if (p === '/api/search') return apiSearch(env, url);
  if (p === '/sitemap.xml') return sitemapIndex(env);
  let m;
  if ((m = p.match(new RegExp(`^/sitemap-(${LANG_RE})\\.xml$`)))) return sitemap(env, m[1]);
  if ((m = p.match(/^\/cover\/([a-z0-9-]+)\.svg$/))) return cover(env, m[1]);
  if ((m = p.match(/^\/media\/([a-z0-9-]+)$/))) return media(env, m[1]);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/?$`)))) return listingPage(env, m[1], url);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/tag/([a-z0-9-]+)/?$`)))) return listingPage(env, m[1], url, { tagSlug: m[2] });
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/a/([a-z0-9-]+)/?$`)))) return articlePage(env, m[1], m[2], url);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/rss\\.xml$`)))) return rss(env, m[1]);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/([a-z-]+)/?$`)))) {
    const [, lang, seg] = m;
    const key = slugKey(lang, seg);
    if (key === 'about') return aboutPage(env, lang);
    if (key === 'ratings') return ratings(env, lang);
    if (key === 'dev') return listingPage(env, lang, url, { section: 'dev' });
    if (key === 'search') return searchPage(env, lang, url);
    // Another language's slug (e.g. /en/hakkinda): send to this language's page, keeping the query.
    const other = Object.keys(SLUGS).find((k) => Object.values(SLUGS[k]).includes(seg));
    if (other) return Response.redirect(`${url.origin}${sectionPath(other, lang)}${url.search}`, 301);
  }
  const first = p.split('/')[1];
  return notFound(env, LANGS.includes(first) ? first : 'tr');
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const cache = caches.default;
    // The deploy's version id is part of the key, so a new deploy never serves pages cached
    // with the previous layout (that once hid the tab bar on the rankings page for 30 minutes).
    const keyUrl = new URL(request.url);
    keyUrl.searchParams.set('__v', env.CF_VERSION_METADATA?.id || 'dev');
    const key = new Request(keyUrl.toString(), { method: 'GET' });
    const hit = await cache.match(key);
    if (hit) return hit;
    let res;
    try {
      res = await route(request, env);
    } catch (e) {
      console.error(e);
      return new Response('Temporary error', { status: 503, headers: { 'retry-after': '30' } });
    }
    const cacheable = res.status === 200 && request.method === 'GET' && !/no-store/.test(res.headers.get('cache-control') || '');
    if (cacheable) ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  },
  async scheduled(event, env, ctx) {
    // One job per run keeps each run well inside the free plan's CPU limit.
    ctx.waitUntil((async () => (await ratingsDue(env)) ? runRatings(env) : runFeeds(env))());
  },
};
