import { LANGS, LANG_META, T, ABOUT, PRIVACY, SLUGS, OLD_SLUGS, slugKey, tagName } from './i18n.js';
import { layout, card, slider, md, speakable, speakSections, esc, plain, fmtDate, ttsButton, favButton, followButton, sinceVisit, shareBlock, searchForm, orgText, orgBadge, STAR, BELL, profStrip } from './render.js';
import { ratingsPage, BOARD_NAMES } from './ratings.js';
import { BOARDS } from './feeds.js';
import { glossaryPage, loadTerms, linkTerms } from './glossary.js';
import { timelinePage } from './releases.js';
import { pushApi, runPush } from './push.js';
import { coverSvg } from './cover.js';
import { orgLogo } from './logo.js';
import { search, highlight } from './search.js';
import { runFeeds, runRatings, ratingsDue } from './feeds.js';
import { snap, putSnap, expireSnaps, ensureSchema } from './snap.js';
import { apiDevelopments, apiMatch, upcomingPage, icsFile, systemPage } from './extras.js';
import { hit as statHit, statsPage, rollupStats } from './stats.js';
import { latestDaily, SUN, dailyData, dailyBody, dailyLd, dailyArchiveData, dailyArchiveBody, dailyPath, dayLabel } from './daily.js';
import { loadPron } from './pronounce.js';
import { latestDigest, digestData, digestBody, digestLd, archiveData, archiveBody, weeklyPath, weekRange, CALENDAR } from './weekly.js';

const PAGE_SIZE = 12;
const LANG_RE = LANGS.join('|');
const DEV_TAG = 'developer'; // the "For developers" section lists articles with this tag
// Sections that list one topic tag on their own page (with their own tab): key -> tag slug.
const SECTION_TAGS = { dev: DEV_TAG, health: 'health' };
const SECTION_TEXT = { dev: ['dev', 'devIntro'], health: ['health', 'healthIntro'] };
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com; style-src 'self' 'sha256-ksm9Ts0g1pJZcm9CzaNUhbSU7lOL3S4K1fWuXS7lzyM=' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='; script-src 'self' https://static.cloudflareinsights.com https://www.googletagmanager.com; connect-src 'self' https://cloudflareinsights.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

// Caching: `edge` is how long this data centre's cache (caches.default, honours s-maxage) keeps a page,
// so most views never reach D1. `browser` stays short so readers see new stories soon after a routine insert.
// See CLAUDE.md "Caching and limits".
// Countries where analytics cookies need consent first: EU and EEA, UK, Switzerland, Turkey (KVKK).
// Unknown or anonymised locations (XX, T1 = Tor) are treated the same way.
const CONSENT_CC = new Set(['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH','TR','XX','T1']);
const consentNeeded = (cc) => CONSENT_CC.has(cc);
const TTL = { list: 300, article: 10800, search: 60, searchEmpty: 3600, about: 86400, ratings: 1800, notFound: 60, weekly: 1800, daily: 1800 };
const cc = (edge, browser = Math.min(edge, 60)) => `public, max-age=${browser}, s-maxage=${edge}`;
const html = (body, status = 200, edge = TTL.list) => new Response(body, {
  status,
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cc(edge), ...SECURITY_HEADERS },
});
const xml = (body, edge = 6 * 3600) => new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': cc(edge, 600) } });
const allLangs = (fn) => Object.fromEntries(LANGS.map((l) => [l, fn(l)]));
const sectionPath = (key, l) => `/${l}/${SLUGS[key][l]}`;
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

const ARTICLE_COLS = `a.id, a.slug, a.story_id, a.kind, a.is_development, a.organization, a.published_at, a.updated_at, a.primary_url, a.featured_rank, a.audience, a.format, a.created_at, i.title, i.summary`;
const TAG_COLS = `t.slug, t.name_tr, t.name_en, t.name_de, t.hue, t.kind, t.mark, t.logo, t.site`;

async function attachTags(env, rows) {
  if (!rows.length) return rows;
  const { results } = await env.DB.prepare(
    `SELECT at.article_id, ${TAG_COLS} FROM article_tags at JOIN tags t ON t.slug = at.tag_slug
     WHERE at.article_id IN (SELECT value FROM json_each(?1)) ORDER BY at.position`
  ).bind(JSON.stringify(rows.map((r) => r.id))).all();
  const by = new Map();
  for (const r of results) (by.get(r.article_id) || by.set(r.article_id, []).get(r.article_id)).push(r);
  // Topic tags and company/lab tags (kind = 'org', migrations/0008_org_tags.sql) are kept apart.
  for (const r of rows) { const all = by.get(r.id) || []; r.tags = all.filter((g) => g.kind !== 'org'); r.orgs = all.filter((g) => g.kind === 'org'); }
  return rows;
}

// The home slider always holds up to 10 stories (owner's rule 2026-12-20, docs/EDITORIAL.md "Featured"): it is never
// left empty when featuring windows run out. Stories are ordered by "heat":
//   * actively featured first: featured_until in the future and published in the last 72 hours (+1000);
//   * then importance (featured_rank: 100 breaking, 50 major, 30 solid, 10 notable, 0 unrated) divided by
//     (1 + age in days), so a big story slides toward the end as it gets older instead of dropping out at once.
// Only stories from the last SLIDER_DAYS days take part. The same SQL picks the slider and keeps those stories out of
// the date-ordered home list (on every page of it), so nothing shows twice and paging stays consistent.
const NOW_SQL = `strftime('%Y-%m-%dT%H:%M:%SZ','now')`;
const FEATURED_WINDOW_SQL = `strftime('%Y-%m-%dT%H:%M:%SZ','now','-72 hours')`;
const isFeat = (x) => `(${x}.featured_until IS NOT NULL AND ${x}.featured_until > ${NOW_SQL} AND ${x}.published_at >= ${FEATURED_WINDOW_SQL})`;
const heat = (x) => `((CASE WHEN ${isFeat(x)} THEN 1000 ELSE 0 END) + COALESCE(${x}.featured_rank, 0) * 1.0 / (1 + MAX(0, julianday('now') - julianday(${x}.published_at))))`;
const FEATURED_MAX = 10;
const SLIDER_DAYS = 21;
const SLIDER_IDS = `SELECT s.id FROM articles s WHERE s.status = 'published' AND s.published_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-${SLIDER_DAYS} days')
  ORDER BY ${heat('s')} DESC, s.published_at DESC, s.id DESC LIMIT ${FEATURED_MAX}`;
async function featuredArticles(env, lang) {
  const { results } = await env.DB.prepare(`SELECT ${ARTICLE_COLS}, ${isFeat('a')} AS hot FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
    WHERE a.id IN (${SLIDER_IDS}) ORDER BY ${heat('a')} DESC, a.published_at DESC, a.id DESC`).bind(lang).all();
  return attachTags(env, results);
}

// Listing pages are read newest first by publication date and paged with a cursor (published_at~id), not OFFSET,
// so page 500 costs the same D1 reads as page 1 (index idx_articles_pub_id). `before` reads older rows,
// `after` reads newer rows (for the "newer" link). `page` is the old OFFSET form, kept for links already out there.
const CURSOR_RE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)(?:~([a-z0-9-]{1,120}))?$/;
export const parseCursor = (s) => { const m = CURSOR_RE.exec(String(s || '')); return m ? { p: m[1], id: m[2] || '' } : null; };
const cursorOf = (r) => `${r.published_at}~${r.id}`;
const MAX_OFFSET_PAGE = 10;

async function listArticles(env, lang, { tag, page = 1, limit = PAGE_SIZE, excludeFeatured = false, before = null, after = null } = {}) {
  const notFeatured = excludeFeatured ? ` AND a.id NOT IN (${SLIDER_IDS})` : '';
  const join = tag ? ' JOIN article_tags x ON x.article_id = a.id AND x.tag_slug = ?3' : '';
  const binds = [lang, limit + 1, tag || ''];
  let where = '', order = 'a.published_at DESC, a.id DESC', off = '';
  if (after) { where = ' AND (a.published_at > ?4 OR (a.published_at = ?4 AND a.id > ?5))'; order = 'a.published_at ASC, a.id ASC'; binds.push(after.p, after.id); }
  else if (before) { where = ' AND (a.published_at < ?4 OR (a.published_at = ?4 AND a.id < ?5))'; binds.push(before.p, before.id); }
  else if (page > 1) { off = ` OFFSET ${(Math.min(page, MAX_OFFSET_PAGE) - 1) * limit}`; }
  const { results } = await env.DB.prepare(`SELECT ${ARTICLE_COLS} FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1${join}
      WHERE a.status = 'published'${tag ? '' : ' AND ?3 = ?3'}${notFeatured}${where} ORDER BY ${order} LIMIT ?2${off}`).bind(...binds).all();
  const more = results.length > limit;
  let rows = results.slice(0, limit);
  if (after) rows = rows.reverse();
  return {
    rows: await attachTags(env, rows),
    hasMore: after ? true : more, // older rows exist
    hasNewer: after ? more : Boolean(before) || page > 1,
    next: rows.length ? cursorOf(rows[rows.length - 1]) : null,
    prev: rows.length ? cursorOf(rows[0]) : null,
  };
}

// Both tag lists count over every published story, so they are read from a snapshot (src/snap.js): one row instead of
// thousands. The cron marks them old whenever a story is added (cronSnapshots), and they expire after an hour anyway.
const TAGS_MAX_AGE = 12 * 3600e3;
// Both counts look only at recent stories (article ids start with the date, so this is a range on the
// (tag_slug, article_id) index): the cost stays flat however large the archive grows (owner's rule 2026-12-30).
const sinceId = (days) => new Date(Date.now() - days * 86400e3).toISOString().slice(0, 10);
const POPULAR_DAYS = 180, ORG_DAYS = 365;
const popularTags = async (env) => ({ results: await snap(env, 'tags:popular', TAGS_MAX_AGE, async () => (await env.DB.prepare(`SELECT ${TAG_COLS}, COUNT(x.article_id) n FROM tags t JOIN article_tags x ON x.tag_slug = t.slug
  JOIN articles a ON a.id = x.article_id AND a.status = 'published' WHERE t.kind = 'topic' AND x.article_id >= ?1 GROUP BY t.slug ORDER BY n DESC LIMIT 14`).bind(sinceId(POPULAR_DAYS)).all()).results) });

// Companies and labs with at least one published story in the last ORG_DAYS days, most covered first.
const orgTags = async (env) => ({ results: await snap(env, 'tags:org', TAGS_MAX_AGE, async () => (await env.DB.prepare(`SELECT ${TAG_COLS}, COUNT(x.article_id) n, MAX(a.published_at) last FROM tags t JOIN article_tags x ON x.tag_slug = t.slug
  JOIN articles a ON a.id = x.article_id AND a.status = 'published' WHERE t.kind = 'org' AND x.article_id >= ?1 GROUP BY t.slug ORDER BY n DESC, last DESC`).bind(sinceId(ORG_DAYS)).all()).results) });

// The companies chip closes the topic bar on every listing; it is "on" on the companies page and on a company's tag page.
const orgsChip = (lang, on) => `<a class="chip chip-orgs${on ? ' on' : ''}" href="${sectionPath('orgs', lang)}"${on === 'page' ? ' aria-current="page"' : ''}>${BUILDING}<span>${esc(T[lang].orgs)}</span></a>`;
const BUILDING = '<svg class="org-glyph" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 21V5l8-3v19M12 9l8 3v9M2 21h20M7 8h2M7 12h2M7 16h2M15 14h2M15 17h2"/></svg>';

async function orgsPage(env, lang) {
  const t = T[lang];
  const [{ results: orgs }, { results: tags }] = await Promise.all([orgTags(env), popularTags(env)]);
  const weeklyChip = `<a class="chip chip-weekly" href="${weeklyPath(lang)}">${CALENDAR}<span>${esc(t.weekly)}</span></a>`;
  const tagBar = `<nav class="tagbar" aria-label="${esc(t.tags)}">${weeklyChip}<a class="chip" href="/${lang}/">${esc(t.all)}</a>${tags
    .map((g) => `<a class="chip" href="/${lang}/tag/${g.slug}">${esc(tagName(g, lang))}</a>`).join('')}${orgsChip(lang, 'page')}</nav>`;
  const tiles = orgs.map((g) => `<li><a class="org-tile glass" href="/${lang}/tag/${g.slug}">${orgBadge(g)}<span class="org-name">${esc(tagName(g, lang))}</span><span class="org-n">${esc(g.n === 1 ? t.storyOne : fill(t.storyCount, { n: g.n }))}</span></a></li>`).join('');
  const body = `<section class="hero"><h1>${esc(t.orgsTitle)}</h1><p>${esc(t.orgsIntro)}</p></section>${tagBar}${orgs.length ? `<ul class="org-grid">${tiles}</ul>` : `<p class="empty">${esc(t.empty)}</p>`}`;
  return html(layout({ lang, env, title: t.orgsTitle, description: t.orgsIntro, path: sectionPath('orgs', lang), body, alts: allLangs((l) => sectionPath('orgs', l)) }), 200, TTL.list);
}

// Favorites live only in the reader's browser (localStorage). The server sends an empty shell and
// public/app.js fills it; nothing about a reader's favorites ever reaches the server.
async function favsPage(env, lang) {
  const t = T[lang];
  const body = `<section class="hero"><h1>${esc(t.favsTitle)}</h1><p>${esc(t.favsIntro)}</p></section>
<div class="favs" data-lang="${lang}" data-remove="${esc(t.favRemove)}" data-removed="${esc(t.favRemoved)}" data-count="${esc(t.favsCount)}">
  <p class="favs-count" hidden></p>
  <div class="grid favs-grid"></div>
  <div class="favs-empty glass" hidden>
    <span class="favs-empty-ic">${STAR}</span>
    <h2>${esc(t.favsEmptyTitle)}</h2>
    <p>${esc(t.favsEmpty)}</p>
    <a class="btn" href="/${lang}/">${esc(t.favsBrowse)}</a>
  </div>
  <noscript><p class="empty">${esc(t.favsNoJs)}</p></noscript>
</div>
<section class="follows glass" data-lang="${lang}" data-new="${esc(t.followNew)}" data-new-n="${esc(t.followNewN)}" data-none="${esc(t.followNone)}" data-unfollow="${esc(t.followUnfollow)}" data-removed="${esc(t.followRemoved)}" aria-labelledby="follows-h" hidden>
  <h2 id="follows-h">${esc(t.followsTitle)}</h2>
  <ul class="follows-list"></ul>
  <p class="follows-empty muted">${esc(t.followsEmpty)}</p>
</section>`;
  return html(layout({ lang, env, title: t.favs, description: t.favsIntro, path: sectionPath('favs', lang), body, alts: allLangs((l) => sectionPath('favs', l)), noindex: true }), 200, TTL.about);
}

// Notification inbox: filled in the browser from IndexedDB, which public/sw.js writes when a notification
// arrives (opened or not). Nothing about it reaches the server; this page is the same for everyone.
async function inboxPage(env, lang) {
  const t = T[lang];
  const body = `<section class="hero"><h1>${esc(t.inbox)}</h1><p>${esc(t.inboxIntro)}</p></section>
<div class="inbox" data-lang="${lang}" data-count="${esc(t.inboxCount)}" data-allread="${esc(t.inboxAllRead)}" data-new="${esc(t.inboxNewLabel)}" data-removed="${esc(t.inboxRemoved)}"
  data-k-daily="${esc(t.inboxDaily)}" data-k-alert="${esc(t.inboxAlert)}" data-k-weekly="${esc(t.inboxWeekly)}" data-k-news="${esc(t.inboxNews)}">
  <div class="inbox-bar" hidden><p class="inbox-count" role="status"></p><button type="button" class="btn inbox-all">${esc(t.inboxMarkAll)}</button></div>
  <ol class="inbox-list"></ol>
  <div class="favs-empty inbox-empty glass" hidden>
    <span class="favs-empty-ic">${BELL}</span>
    <h2>${esc(t.inboxEmptyTitle)}</h2>
    <p>${esc(t.inboxEmpty)}</p>
  </div>
  <p class="inbox-foot" hidden><button type="button" class="linkish inbox-clear">${esc(t.inboxClear)}</button></p>
  <noscript><p class="empty">${esc(t.inboxNoJs)}</p></noscript>
</div>`;
  return html(layout({ lang, env, title: t.inbox, description: t.inboxIntro, path: sectionPath('inbox', lang), body, alts: allLangs((l) => sectionPath('inbox', l)), noindex: true }), 200, TTL.about);
}

// Links new stories to company/lab tags by the names in tags.match (see migrations/0008_org_tags.sql).
// Only stories written in the last 3 days are scanned (created_at, so a story with an older source date is included),
// and only when one was added (cronSnapshots), so the cost stays flat as the archive grows. Idempotent.
async function linkOrgTags(env) {
  await env.DB.prepare(`INSERT OR IGNORE INTO article_tags (article_id, tag_slug, position)
    SELECT a.id, t.slug, 10 FROM articles a JOIN tags t ON t.kind = 'org' AND t.match IS NOT NULL JOIN json_each(t.match) j
    WHERE a.created_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-3 days')
      AND (' · ' || TRIM(REPLACE(REPLACE(REPLACE(a.organization, ' ve diğerleri', ''), ' and others', ''), ' und weitere', '')) || ' · ') LIKE ('% · ' || j.value || ' · %')`).run();
}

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
// Home page: a sideways strip of round company badges between the slider and the latest stories.
// A coloured ring marks companies with a story in the last 48 hours; the last circle opens the companies page.
const STRIP_MAX = 16;
function orgStrip(orgs, lang) {
  if (!orgs?.length) return '';
  const t = T[lang];
  const fresh = Date.now() - 48 * 3600 * 1000;
  const items = orgs.slice(0, STRIP_MAX).map((g) => {
    const isNew = Date.parse(g.last) >= fresh;
    return `<li><a class="ostory${isNew ? ' new' : ''}" href="/${lang}/tag/${g.slug}"><span class="story-ring">${orgBadge(g, 56)}</span><span class="story-name">${esc(tagName(g, lang))}</span>${isNew ? `<span class="sr-only">, ${esc(t.orgNew)}</span>` : ''}</a></li>`;
  }).join('');
  const more = `<li><a class="ostory story-all" href="${sectionPath('orgs', lang)}"><span class="story-ring"><span class="story-more">${BUILDING}</span></span><span class="story-name">${esc(t.all)}</span></a></li>`;
  return `<nav class="stories" aria-label="${esc(t.orgsTitle)}"><ul>${items}${more}</ul></nav>`;
}

// Home page: one row of compact tiles for the latest daily summary (30 h) and the latest weekly digest.
// Each tile is one link to the full page; the daily tile has its own listen button beside the link.
// With one summary the tile spans the row; with none the row is left out.
const SHARE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
const INFO_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';
const NEW_WEEKLY_MS = 7 * 86400e3;
function summaryRow(day, digest, lang, now = Date.now()) {
  const t = T[lang];
  const tiles = [];
  if (day) {
    tiles.push(`<div class="sum-tile glass"><a class="sum-link" href="${dailyPath(lang, day.id)}"><span class="sum-ic sum-sun">${SUN}</span><span class="sum-txt"><span class="sum-eye"><span class="sum-mini sum-sun" aria-hidden="true">${SUN}</span>${esc(t.daily)}</span><span class="sum-title">${esc(day.title)}</span><span class="sum-sub"><time datetime="${esc(day.id)}">${esc(dayLabel(day.id, lang, false))}</time></span></span></a>${ttsButton(lang, day.speech, t.dailyListen, 'small sum-tts')}</div>`);
  }
  if (digest) {
    const fresh = now - Date.parse(digest.published_at) <= NEW_WEEKLY_MS;
    tiles.push(`<div class="sum-tile glass"><a class="sum-link" href="${weeklyPath(lang, digest.id)}"><span class="sum-ic sum-cal">${CALENDAR}</span><span class="sum-txt"><span class="sum-eye"><span class="sum-mini sum-cal" aria-hidden="true">${CALENDAR}</span>${esc(t.weekly)}${fresh ? ` <span class="sum-new">${esc(t.newBadge)}</span>` : ''}</span><span class="sum-title">${esc(digest.title)}</span><span class="sum-sub">${esc(weekRange(digest.week_start, digest.week_end, lang))}</span></span></a></div>`);
  }
  if (!tiles.length) return '';
  return `<section class="sum-row${tiles.length === 1 ? ' one' : ''}" aria-labelledby="sum-h"><h2 id="sum-h" class="sr-only">${esc(t.summaries)}</h2>${tiles.join('')}</section>`;
}

async function listingPage(env, lang, url, { tagSlug = null, section = null } = {}) {
  const t = T[lang];
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const before = parseCursor(url.searchParams.get('before'));
  const after = before ? null : parseCursor(url.searchParams.get('after'));
  const deep = Boolean(before || after || page > 1);
  const filterTag = SECTION_TAGS[section] || tagSlug;
  let tag = null;
  if (tagSlug) {
    tag = await env.DB.prepare(`SELECT ${TAG_COLS} FROM tags t WHERE t.slug = ?1`).bind(tagSlug).first();
    if (!tag) return notFound(env, lang);
  }
  const base = section ? sectionPath(section, lang) : tagSlug ? `/${lang}/tag/${tagSlug}` : `/${lang}/`;
  if (page > MAX_OFFSET_PAGE) return Response.redirect(`${url.origin}${base}`, 301);
  // Home page: the slider's stories (SLIDER_IDS) stay out of the date-ordered list on every page. Other listings show everything.
  const isHome = !filterTag;
  const [featured, list, { results: tags }, digest, orgs, day] = await Promise.all([
    isHome && !deep ? featuredArticles(env, lang) : Promise.resolve([]),
    listArticles(env, lang, { tag: filterTag, page, before, after, excludeFeatured: isHome }),
    popularTags(env),
    isHome && !deep ? latestDigest(env, lang).catch(() => null) : Promise.resolve(null),
    isHome && !deep ? orgTags(env).then((r) => r.results).catch(() => []) : Promise.resolve([]),
    isHome && !deep ? latestDaily(env, lang).catch(() => null) : Promise.resolve(null),
  ]);
  const { rows, hasMore, hasNewer } = list;
  // Paging back up with ?after= to the newest rows: that is the first page, so go there (it has the slider).
  if (after && !hasNewer) return Response.redirect(`${url.origin}${base}`, 302);
  const alts = allLangs((l) => (section ? sectionPath(section, l) : tagSlug ? `/${l}/tag/${tagSlug}` : `/${l}/`));
  const weeklyChip = `<a class="chip chip-weekly" href="${weeklyPath(lang)}">${CALENDAR}<span>${esc(t.weekly)}</span></a>`;
  // The home page has the weekly tile in the summary row, so its tag bar leaves the weekly chip out.
  const tagBar = section ? '' : `<nav class="tagbar" aria-label="${esc(t.tags)}">${isHome && !deep ? '' : weeklyChip}<a class="chip${tagSlug ? '' : ' on'}" href="/${lang}/"${tagSlug || deep ? '' : ' aria-current="page"'}>${esc(t.all)}</a>${tags
    .map((g) => `<a class="chip${g.slug === tagSlug ? ' on' : ''}" href="/${lang}/tag/${g.slug}"${g.slug === tagSlug && !deep ? ' aria-current="page"' : ''}>${esc(tagName(g, lang))}</a>`).join('')}${orgsChip(lang, tag?.kind === 'org')}</nav>`;
  const heading = SECTION_TEXT[section] ? t[SECTION_TEXT[section][0]] : tag ? tagName(tag, lang) : t.latest;
  let cards = '';
  if (!rows.length) cards = featured.length ? '' : `<p class="empty">${esc(t.empty)}</p>`;
  else if (featured.length) cards = `<h2 class="section-title">${esc(t.latest)}</h2><div class="grid">${rows.map((r) => card(r, lang)).join('')}</div>`;
  else if (!deep && isHome) cards = card(rows[0], lang, true) + `<div class="grid">${rows.slice(1).map((r) => card(r, lang)).join('')}</div>`;
  else cards = `<div class="grid">${rows.map((r) => card(r, lang)).join('')}</div>`;
  const q = (k, v) => `${base}?${k}=${encodeURIComponent(v)}`;
  const newerHref = page > 1 ? `${base}${page > 2 ? `?page=${page - 1}` : ''}` : list.prev ? q('after', list.prev) : base;
  const pager = (hasNewer || hasMore) ? `<nav class="pager">${hasNewer ? `<a href="${esc(newerHref)}" rel="prev">← ${esc(t.newer)}</a>` : '<span></span>'}${hasMore && list.next ? `<a href="${esc(q('before', list.next))}" rel="next">${esc(t.older)} →</a>` : ''}</nav>` : '';
  const heroTitle = featured.length ? t.featured : heading;
  const isOrg = tag?.kind === 'org';
  const intro = SECTION_TEXT[section] ? t[SECTION_TEXT[section][1]] : isOrg ? fill(t.orgIntro, { name: heading }) : t.tagline;
  const body = `<section class="hero${isOrg ? ' hero-org' : ''}">${isOrg ? orgBadge(tag, 56) : ''}<div><h1>${esc(heroTitle)}</h1><p>${esc(intro)}</p></div></section>${isHome && !deep ? summaryRow(day, digest, lang) + profStrip(lang) + (featured.length ? slider(featured, lang) : '') + sinceVisit(lang) + orgStrip(orgs, lang) + tagBar : tagBar}${cards}${pager}`;
  const title = section || tag ? heading : '';
  return html(layout({
    lang, env, title, description: SECTION_TEXT[section] ? t[SECTION_TEXT[section][1]] : isOrg ? fill(t.orgIntro, { name: heading }) : undefined, path: url.pathname, canonical: base, body, alts,
    jsonld: isHome && !deep ? websiteLd(env, lang) : null, noindex: deep,
  }));
}

async function weeklyPage(env, lang, id, url) {
  const t = T[lang];
  const data = await digestData(env, lang, id);
  if (!data) return notFound(env, lang);
  const base = env.SITE_URL || '';
  const alts = Object.fromEntries(LANGS.filter((l) => data.langs.includes(l)).map((l) => [l, weeklyPath(l, id)]));
  const range = weekRange(data.w.week_start, data.w.week_end, lang);
  return html(layout({
    lang, env, title: `${t.weekly}: ${range}`, description: data.w.intro, path: url.pathname, canonical: weeklyPath(lang, id),
    body: digestBody(data, lang, base), alts, jsonld: digestLd(data, lang, base, t.siteName), og: { type: 'article', published: data.w.published_at },
  }), 200, TTL.weekly);
}

async function dailyPage(env, lang, id, url) {
  const t = T[lang];
  const data = await dailyData(env, lang, id);
  if (!data) return notFound(env, lang);
  const base = env.SITE_URL || '';
  const alts = Object.fromEntries(LANGS.filter((l) => data.langs.includes(l)).map((l) => [l, dailyPath(l, id)]));
  return html(layout({
    lang, env, title: `${t.daily}: ${dayLabel(id, lang, false)}`, description: data.d.intro, path: url.pathname, canonical: dailyPath(lang, id),
    body: dailyBody(data, lang, base), alts, jsonld: dailyLd(data, lang, base, t.siteName), og: { type: 'article', published: data.d.published_at },
  }), 200, TTL.daily);
}

async function dailyArchive(env, lang, url) {
  const t = T[lang];
  const page = Math.max(1, Math.min(50, parseInt(url.searchParams.get('page') || '1', 10) || 1));
  const data = await dailyArchiveData(env, lang, page).catch(() => ({ rows: [], hasMore: false }));
  return html(layout({
    lang, env, title: t.daily, description: t.dailyArchiveIntro, path: url.pathname, canonical: dailyPath(lang),
    body: dailyArchiveBody(data, lang, page), alts: allLangs((l) => dailyPath(l)), noindex: page > 1,
  }), 200, TTL.list);
}

async function weeklyArchive(env, lang, url) {
  const t = T[lang];
  const page = Math.max(1, Math.min(50, parseInt(url.searchParams.get('page') || '1', 10) || 1));
  const data = await archiveData(env, lang, page);
  return html(layout({
    lang, env, title: t.weekly, description: t.weeklyArchiveIntro, path: url.pathname, canonical: weeklyPath(lang),
    body: archiveBody(data, lang, page), alts: allLangs((l) => weeklyPath(l)), noindex: page > 1,
  }), 200, TTL.list);
}

// Related stories: other stories sharing the most tags (the same story's updates are already in the timeline). Cheap, no AI.
// The search reads every story that shares a tag (about 1,300 rows on 2026-12-28), so its result (the ids, the same for
// every language) is kept as a snapshot `rel:<id>`: recomputed daily for stories of the last two weeks, weekly after that.
// Candidates come only from the last RELATED_DAYS days (range on the tag index), so one computation reads at most
// the tag rows of a year, not of the whole archive.
const RELATED_DAYS = 365;
async function relatedArticles(env, lang, a) {
  const young = Date.now() - Date.parse(a.published_at) < 14 * 86400e3;
  const ids = await snap(env, `rel:${a.id}`, (young ? 1 : 7) * 86400e3, async () => (await env.DB.prepare(`SELECT a.id, COUNT(*) AS shared FROM article_tags x
      JOIN articles a ON a.id = x.article_id AND a.status = 'published' AND a.id != ?1 AND a.story_id != ?2
    WHERE x.tag_slug IN (SELECT tag_slug FROM article_tags WHERE article_id = ?1) AND x.article_id >= ?3
    GROUP BY a.id ORDER BY shared DESC, a.published_at DESC LIMIT 3`).bind(a.id, a.story_id, sinceId(RELATED_DAYS)).all()).results.map((r) => r.id));
  if (!ids.length) return [];
  const { results } = await env.DB.prepare(`SELECT ${ARTICLE_COLS} FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
    WHERE a.id IN (SELECT value FROM json_each(?2)) AND a.status = 'published'`).bind(lang, JSON.stringify(ids)).all();
  const order = new Map(ids.map((id, n) => [id, n]));
  results.sort((x, y) => order.get(x.id) - order.get(y.id));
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
  const [[withTags], { results: sources }, { results: timeline }, { results: imgs }, { results: langs }, related, terms] = await Promise.all([
    attachTags(env, [a]),
    env.DB.prepare('SELECT url, title, publisher, kind, role, lang FROM sources WHERE article_id = ?1 ORDER BY position, id').bind(a.id).all(),
    env.DB.prepare(`SELECT a.slug, a.published_at, a.created_at, a.is_development, i.title FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
      WHERE a.story_id = ?2 AND a.status = 'published' ORDER BY a.published_at LIMIT 100`).bind(lang, a.story_id).all(),
    env.DB.prepare(`SELECT g.*, m.width, m.height FROM article_images g JOIN media m ON m.id = g.media_id WHERE g.article_id = ?1 ORDER BY g.position`).bind(a.id).all(),
    env.DB.prepare('SELECT lang FROM article_i18n WHERE article_id = ?1').bind(a.id).all(),
    relatedArticles(env, lang, a),
    loadTerms(env, lang).catch(() => []),
  ]);
  const figs = new Map(imgs.map((g) => [g.position, g]));
  const have = new Set(langs.map((r) => r.lang));
  const alts = Object.fromEntries(LANGS.filter((l) => have.has(l)).map((l) => [l, `/${l}/a/${a.slug}`]));
  const url0 = `${base}/${lang}/a/${a.slug}`;
  const tagChips = withTags.tags.map((g) => `<a class="chip" href="/${lang}/tag/${g.slug}">${esc(tagName(g, lang))}</a>`).join('')
    + (withTags.orgs || []).map((g) => `<a class="chip chip-org" href="/${lang}/tag/${g.slug}">${orgBadge(g, 22)}<span>${esc(tagName(g, lang))}</span></a>`).join('');
  const srcList = sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener" target="_blank"${s.lang && s.lang !== lang ? ` lang="${esc(s.lang)}"` : ''}>${esc(s.title)}</a><span class="pub">${esc(s.publisher)}${s.kind === 'primary' ? ` · ${esc(t.primary)}` : s.role === 'press' ? ` · ${esc(t.srcPress)}` : s.role === 'community' ? ` · ${esc(t.srcCommunity)}` : ''}</span></li>`).join('');
  // Newest write time in this story: a reader who follows it has seen everything up to here (public/app.js).
  const latest = timeline.reduce((m, x) => (x.created_at > m ? x.created_at : m), a.created_at || '');
  const tl = timeline.length > 1 ? `<section class="timeline"><h2>${esc(t.timeline)}</h2><ol>${timeline.map((x) => `<li class="${x.slug === a.slug ? 'here' : ''}"><time datetime="${esc(x.published_at)}">${esc(fmtDate(x.published_at, lang))}</time>${x.slug === a.slug ? `<span aria-current="page">${esc(x.title)}</span>` : `<a href="/${lang}/a/${esc(x.slug)}">${esc(x.title)}</a>`}</li>`).join('')}</ol></section>` : '';
  const isDev = withTags.tags.some((g) => g.slug === DEV_TAG);
  const isHealth = !isDev && withTags.tags.some((g) => g.slug === SECTION_TAGS.health);
  const crumb2 = isDev ? `<li><a href="${sectionPath('dev', lang)}">${esc(t.dev)}</a></li>`
    : isHealth ? `<li><a href="${sectionPath('health', lang)}">${esc(t.health)}</a></li>`
    : withTags.tags[0] ? `<li><a href="/${lang}/tag/${withTags.tags[0].slug}">${esc(tagName(withTags.tags[0], lang))}</a></li>` : '';
  const rel = related.length ? `<section class="related" aria-labelledby="rel-h"><h2 id="rel-h">${esc(t.related)}</h2><div class="grid">${related.map((r) => card(r, lang, false, 'h3')).join('')}</div></section>` : '';
  const body = `<nav class="crumbs" aria-label="${esc(t.breadcrumb)}"><ol><li><a href="/${lang}/">${esc(t.home)}</a></li>${crumb2}</ol></nav>
<article class="story" data-read-slug="${esc(a.slug)}" data-story="${esc(a.story_id)}" data-latest="${esc(latest)}">
  <div class="meta">
    ${a.kind === 'breaking' ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}
    ${a.is_development ? `<span class="badge dev">${esc(t.development)}</span>` : ''}
    ${a.format === 'reaction' ? `<span class="badge react">${esc(t.reaction)}</span>` : ''}
    <span class="org">${esc(orgText(a.organization, lang))}</span><span class="dot">·</span><time datetime="${esc(a.published_at)}" title="${esc(t.published)}">${esc(fmtDate(a.published_at, lang))}</time>
  </div>
  <h1>${esc(a.title)}</h1>
  <figure class="hero-cover"><img src="/cover/${esc(a.id)}.svg" alt="" width="1200" height="630"><figcaption class="ai-pill">${INFO_ICON}<span>${esc(t.coverNote)}</span></figcaption></figure>
  <div class="lead-row">
    <p class="lead">${esc(a.summary)}</p>
  </div>
  <div class="tts-row">
    ${ttsButton(lang, `${plain(a.title)}. ${plain(a.summary)}`, t.listen)}
    ${ttsButton(lang, speakSections(a.title, a.summary, a.body, figs, lang), t.listenAll, 'ghost')}
    ${favButton(a, lang, 'small')}
    ${followButton(a, lang, latest)}
    <button type="button" class="sh-quick" data-url="${esc(url0)}" data-title="${esc(a.title)}" data-done="${esc(t.copied)}" aria-label="${esc(t.share)}" hidden>${SHARE_ICON}<span class="sh-tip" aria-hidden="true">${esc(t.share)}</span></button>
  </div>
  ${a.format === 'reaction' ? `<p class="note info-note react-note">${INFO_ICON}<span>${esc(t.reactionNote)}</span></p>` : ''}
  <div class="prose">${linkTerms(md(a.body, figs, lang), terms, lang)}</div>
  ${tl}
  <section class="sources"><h2>${esc(t.sources)}</h2><ol>${srcList}</ol><p class="note info-note">${INFO_ICON}<span>${esc(t.disclaimer)}</span></p></section>
  <div class="chips">${tagChips}</div>
  ${shareBlock(lang, url0, a.title)}
</article>
${rel}`;
  const section = withTags.tags[0] ? tagName(withTags.tags[0], lang) : undefined;
  const jsonld = [{
    '@context': 'https://schema.org',
    '@type': a.format === 'reaction' ? 'AnalysisNewsArticle' : 'NewsArticle',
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
    lang, env, title: a.title, description: a.summary, path: url.pathname, canonical: `/${lang}/a/${a.slug}`, body, alts, jsonld, section: isDev ? 'dev' : isHealth ? 'health' : 'news',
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

function simplePage(env, lang, key, { title, description, body }, ttl) {
  return html(layout({ lang, env, title, description, path: sectionPath(key, lang), body, alts: allLangs((l) => sectionPath(key, l)) }), 200, ttl);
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

// Sitemaps: /sitemap.xml is an index of per-language sitemaps; each URL lists its other-language versions.
// Articles are split into chunks of SITEMAP_CHUNK (sitemap-tr.xml, sitemap-tr-2.xml, ...) so no file nears
// the 50,000-URL limit and no query reads more than one chunk.
const SITEMAP_CHUNK = 2000;
async function sitemapIndex(env) {
  const base = env.SITE_URL || '';
  // Counting every article is the one full scan left, so it is a snapshot (12 h, marked old when a story is added).
  const results = await snap(env, 'sitemap:count', 12 * 3600e3, async () => (await env.DB.prepare(`SELECT i.lang, COUNT(*) AS n FROM article_i18n i JOIN articles a ON a.id = i.article_id AND a.status = 'published' GROUP BY i.lang`).all()).results);
  const count = Object.fromEntries(results.map((r) => [r.lang, r.n]));
  const locs = LANGS.flatMap((l) => {
    const chunks = Math.max(1, Math.ceil((count[l] || 0) / SITEMAP_CHUNK));
    return Array.from({ length: chunks }, (_, k) => `${base}/sitemap-${l}${k ? `-${k + 1}` : ''}.xml`);
  });
  return xml(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs.map((u) => `<sitemap><loc>${u}</loc></sitemap>`).join('')}</sitemapindex>`);
}

async function sitemap(env, lang, chunk = 1) {
  const base = env.SITE_URL || '';
  const first = chunk === 1;
  const [{ results: arts }, { results: tags }, { results: weeks }, { results: days }] = await Promise.all([
    env.DB.prepare(`SELECT a.slug, a.updated_at, a.published_at, (SELECT group_concat(o.lang) FROM article_i18n o WHERE o.article_id = a.id) AS langs
      FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
      WHERE a.status = 'published' ORDER BY a.published_at DESC, a.id DESC LIMIT ?2 OFFSET ?3`).bind(lang, SITEMAP_CHUNK, (chunk - 1) * SITEMAP_CHUNK).all(),
    first ? snap(env, 'sitemap:tags', 12 * 3600e3, async () => (await env.DB.prepare(`SELECT DISTINCT x.tag_slug AS slug FROM article_tags x JOIN articles a ON a.id = x.article_id AND a.status = 'published'`).all()).results).then((results) => ({ results })) : { results: [] },
    first ? env.DB.prepare(`SELECT w.id, w.published_at, (SELECT group_concat(d.lang) FROM weekly_digest_i18n d WHERE d.digest_id = w.id) AS langs
      FROM weekly_digests w WHERE w.status = 'published' ORDER BY w.week_start DESC LIMIT 500`).all().catch(() => ({ results: [] })) : { results: [] },
    first ? env.DB.prepare(`SELECT d.id, d.published_at, (SELECT group_concat(x.lang) FROM daily_digest_i18n x WHERE x.digest_id = d.id) AS langs
      FROM daily_digests d WHERE d.status = 'published' ORDER BY d.id DESC LIMIT 1000`).all().catch(() => ({ results: [] })) : { results: [] },
  ]);
  if (!first && !arts.length) return new Response('Not found', { status: 404 });
  const entry = (fn, langs, lastmod) => `<url><loc>${esc(base + fn(lang))}</loc>${lastmod ? `<lastmod>${esc(String(lastmod).slice(0, 10))}</lastmod>` : ''}${langs
    .map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(base + fn(l))}"/>`).join('')}</url>`;
  const urls = [
    ...(first ? [
      entry((l) => `/${l}/`, LANGS, arts[0]?.published_at),
      entry((l) => sectionPath('dev', l), LANGS),
      entry((l) => sectionPath('health', l), LANGS),
      entry((l) => sectionPath('ratings', l), LANGS),
      entry((l) => sectionPath('about', l), LANGS),
      entry((l) => sectionPath('orgs', l), LANGS),
      entry((l) => sectionPath('glossary', l), LANGS),
      entry((l) => sectionPath('timeline', l), LANGS),
      entry((l) => sectionPath('privacy', l), LANGS),
      entry((l) => weeklyPath(l), LANGS, weeks[0]?.published_at),
      ...weeks.map((w) => entry((l) => weeklyPath(l, w.id), LANGS.filter((l) => String(w.langs || '').split(',').includes(l)), w.published_at)),
      entry((l) => dailyPath(l), LANGS, days[0]?.published_at),
      ...days.map((d) => entry((l) => dailyPath(l, d.id), LANGS.filter((l) => String(d.langs || '').split(',').includes(l)), d.published_at)),
      ...tags.map((g) => entry((l) => `/${l}/tag/${g.slug}`, LANGS)),
    ] : []),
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
// status IN (...) lets the planner use idx_articles_pub_id; without it the query read the whole table
// (measured 2026-12-30 on a 10,000-article copy: 10,360 rows vs 724).
async function apiRecent(env, url) {
  const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get('days') || '30', 10) || 30));
  const { results } = await env.DB.prepare(`SELECT a.id, a.story_id, a.primary_url, a.is_development, a.format, a.published_at, a.organization,
      substr(COALESCE(e.title, t.title), 1, 90) AS title_en,
      (SELECT group_concat(lang) FROM article_i18n WHERE article_id = a.id) AS langs
    FROM articles a LEFT JOIN article_i18n e ON e.article_id = a.id AND e.lang = 'en' LEFT JOIN article_i18n t ON t.article_id = a.id AND t.lang = 'tr'
    WHERE a.status IN ('published','draft','hidden') AND a.published_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now', ?1) ORDER BY a.published_at DESC LIMIT 600`).bind(`-${days} days`).all();
  return Response.json({ days, count: results.length, items: results }, { headers: { 'cache-control': 'no-store' } });
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const p = url.pathname;
  if (p === '/') {
    const al = (request.headers.get('accept-language') || '').toLowerCase();
    const lang = al.split(',').map((x) => x.trim().slice(0, 2)).find((x) => LANGS.includes(x)) || 'tr';
    return Response.redirect(`${url.origin}/${lang}/`, 302);
  }
  if (p === '/api/articles') return api(env, url);
  if (p === '/api/recent') return apiRecent(env, url);
  if (p === '/api/developments') return apiDevelopments(env, url);
  if (p === '/api/match') return apiMatch(env, url);
  if (p === '/stats/sistem') {
    const res = await systemPage(env);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
    return res;
  }
  if (p === '/api/search') return apiSearch(env, url);
  if (p === '/stats') {
    const res = await statsPage(env, url);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
    return res;
  }
  if (p === '/sitemap.xml') return sitemapIndex(env);
  let m;
  if ((m = p.match(new RegExp(`^/sitemap-(${LANG_RE})(?:-(\\d{1,3}))?\\.xml$`)))) return sitemap(env, m[1], Math.max(1, Number(m[2] || 1)));
  if ((m = p.match(/^\/cover\/([a-z0-9-]+)\.svg$/))) return cover(env, m[1]);
  if ((m = p.match(new RegExp(`^/ics/(${LANG_RE})/([a-z0-9-]{1,120})\\.ics$`)))) return (await icsFile(env, m[1], m[2])) || notFound(env, m[1]);
  if ((m = p.match(/^\/media\/([a-z0-9-]+)$/))) return media(env, m[1]);
  if ((m = p.match(/^\/logo\/([a-z0-9-]{1,40})$/))) return orgLogo(env, ctx, m[1]);
  // Read-aloud text is rewritten with the pronunciation dictionary (src/pronounce.js); load the routine-added rows first.
  if (LANGS.includes(p.split('/')[1])) await loadPron(env).catch(() => {});
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/?$`)))) return listingPage(env, m[1], url);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/tag/([a-z0-9-]+)/?$`)))) return listingPage(env, m[1], url, { tagSlug: m[2] });
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/a/([a-z0-9-]+)/?$`)))) return articlePage(env, m[1], m[2], url);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/rss\\.xml$`)))) return rss(env, m[1]);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/([a-z-]+)/(\\d{4}-w\\d{2})/?$`))) && slugKey(m[1], m[2]) === 'weekly') return weeklyPage(env, m[1], m[3], url);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/([a-z-]+)/(\\d{4}-\\d{2}-\\d{2})/?$`))) && slugKey(m[1], m[2]) === 'daily') return dailyPage(env, m[1], m[3], url);
  if ((m = p.match(new RegExp(`^/(${LANG_RE})/([a-z-]+)/?$`)))) {
    const [, lang, seg] = m;
    const key = slugKey(lang, seg);
    if (key === 'about') return aboutPage(env, lang);
    if (key === 'ratings') return ratings(env, lang);
    if (key === 'dev') return listingPage(env, lang, url, { section: 'dev' });
    if (key === 'health') return listingPage(env, lang, url, { section: 'health' });
    if (key === 'search') return searchPage(env, lang, url);
    if (key === 'weekly') return weeklyArchive(env, lang, url);
    if (key === 'daily') return dailyArchive(env, lang, url);
    if (key === 'orgs') return orgsPage(env, lang);
    if (key === 'upcoming') return html(await upcomingPage(env, lang), 200, TTL.list);
    if (key === 'favs') return favsPage(env, lang);
    if (key === 'inbox') return inboxPage(env, lang);
    if (key === 'privacy') {
      const t = T[lang];
      return simplePage(env, lang, 'privacy', { title: t.privacy, description: t.privacy, body: `<article class="story"><h1>${esc(t.privacy)}</h1><div class="prose">${md(PRIVACY[lang])}</div></article>` }, TTL.about);
    }
    if (key === 'glossary') return simplePage(env, lang, 'glossary', await glossaryPage(env, lang), TTL.ratings);
    if (key === 'timeline') return simplePage(env, lang, 'timeline', await timelinePage(env, lang, BOARD_NAMES, BOARDS), TTL.ratings);
    // Another language's slug (e.g. /en/hakkinda): send to this language's page, keeping the query.
    const other = Object.keys(SLUGS).find((k) => Object.values(SLUGS[k]).includes(seg)) || OLD_SLUGS[seg];
    if (other) return Response.redirect(`${url.origin}${sectionPath(other, lang)}${url.search}`, 301);
  }
  const first = p.split('/')[1];
  return notFound(env, LANGS.includes(first) ? first : 'tr');
}

// Page URLs keep only the query parameters a page reads, so link-preview and tracking parameters (fbclid, utm_*, ...)
// do not split the cache into copies that are each built from D1 again. Other paths (API, stats, sitemaps) keep theirs.
const PAGE_PARAMS = new Set(['page', 'before', 'after', 'q', 'tag']);
const PAGE_PATH_RE = new RegExp(`^/(${LANG_RE})(/|$)`);
function cacheUrl(raw) {
  const u = new URL(raw);
  if (!PAGE_PATH_RE.test(u.pathname)) return u;
  const keep = [...u.searchParams].filter(([k]) => PAGE_PARAMS.has(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  u.search = '';
  for (const [k, v] of keep) u.searchParams.append(k, v);
  return u;
}
const STALE_KEEP = 7 * 86400;

// When a page cannot be built: the last good copy if this data centre has one, else a short static notice
// (public/unavailable.html) instead of a bare error. Never cached, so the real page returns as soon as D1 answers.
async function fallback(request, env, cache, staleKey) {
  const old = await cache.match(staleKey).catch(() => null);
  if (old) {
    const res = new Response(old.body, old);
    res.headers.set('cache-control', 'no-store');
    res.headers.set('x-served-stale', '1');
    return res;
  }
  try {
    const page = await env.ASSETS.fetch(new Request(new URL('/unavailable.html', request.url)));
    if (page.ok) return new Response(page.body, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '300', ...SECURITY_HEADERS } });
  } catch (_) { /* fall through */ }
  return new Response('Temporary error', { status: 503, headers: { 'retry-after': '300', 'cache-control': 'no-store' } });
}

// Cron: when a story was added since the last look (MAX(created_at) on its index, one row), link company tags and
// mark the shared snapshots old. Before 2026-12-28 both ran on every 15-minute run and read about 9,000 rows each time.
async function cronSnapshots(env) {
  await ensureSchema(env);
  const { last } = (await env.DB.prepare('SELECT MAX(created_at) last FROM articles').first()) || {};
  const seen = await env.DB.prepare("SELECT value, updated_at FROM site_cache WHERE key = 'sys:articles-seen'").first().catch(() => null);
  const old = !seen || Date.now() - Date.parse(seen.updated_at) > 6 * 3600e3;
  if (!old && seen.value === JSON.stringify(last || '')) return;
  await linkOrgTags(env);
  await expireSnaps(env);
  await putSnap(env, 'sys:articles-seen', last || '');
}

export default {
  async fetch(request, env, ctx) {
    // Visitor beacon from public/app.js (see src/stats.js). Never cached, never blocks the page.
    if (request.method === 'POST' && new URL(request.url).pathname === '/api/hit') {
      try { return await statHit(request, env); } catch (e) { console.error(e); return new Response(null, { status: 204 }); }
    }
    // Whether this visitor's country needs a cookie banner before Google Analytics (app.js asks once per
    // visit; pages are cached for everyone, so the country cannot be written into the HTML).
    if (new URL(request.url).pathname === '/api/geo') {
      const cc = String(request.cf?.country || 'XX').toUpperCase();
      return new Response(JSON.stringify({ consent: consentNeeded(cc) }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    }
    if (new URL(request.url).pathname === '/api/push') {
      try { return await pushApi(request, env); } catch (e) { console.error(e); return new Response('{"error":"server"}', { status: 500, headers: { 'content-type': 'application/json' } }); }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const cache = caches.default;
    // The deploy's version id is part of the key, so a new deploy never serves pages cached
    // with the previous layout (that once hid the tab bar on the rankings page for 30 minutes).
    const keyUrl = cacheUrl(request.url);
    keyUrl.searchParams.set('__v', env.CF_VERSION_METADATA?.id || 'dev');
    const key = new Request(keyUrl.toString(), { method: 'GET' });
    const hit = await cache.match(key);
    if (hit) return hit;
    // A second copy of each page, kept for a week under a key without the version id: shown only when the page
    // cannot be built (for example when D1's daily read limit is used up), so readers get the last good copy.
    const staleUrl = cacheUrl(request.url);
    staleUrl.searchParams.set('__stale', '1');
    const staleKey = new Request(staleUrl.toString(), { method: 'GET' });
    let res;
    try {
      res = await route(request, env, ctx);
    } catch (e) {
      console.error(e);
      return fallback(request, env, cache, staleKey);
    }
    const cacheable = res.status === 200 && request.method === 'GET' && !/no-store/.test(res.headers.get('cache-control') || '');
    if (cacheable) {
      ctx.waitUntil(cache.put(key, res.clone()));
      if (/^text\/html/.test(res.headers.get('content-type') || '')) {
        const copy = new Response(res.clone().body, res);
        copy.headers.set('cache-control', `public, max-age=0, s-maxage=${STALE_KEEP}`);
        ctx.waitUntil(cache.put(staleKey, copy));
      }
    }
    return res;
  },
  async scheduled(event, env, ctx) {
    // One job per run keeps each run well inside the free plan's CPU limit.
    // The stats rollup is tiny (it only acts once per finished day), so it runs alongside.
    ctx.waitUntil((async () => {
      try { await rollupStats(env); } catch (e) { console.error('stats rollup', e); }
      try { await cronSnapshots(env); } catch (e) { console.error('snapshots', e); }
      // Web push: only acts when the FCM_SA secret is set and something new is due (src/push.js).
      try { await runPush(env); } catch (e) { console.error('push', e); }
      if (await ratingsDue(env)) return runRatings(env);
      // Epoch AI (src/epoch.js) is off: epoch.ai does not answer range requests, and reading the whole
      // zip does not fit the free plan's CPU limit.
      return runFeeds(env);
    })());
  },
};
