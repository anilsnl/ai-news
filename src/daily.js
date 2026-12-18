// Daily summary ("Günün özeti"): one page per Istanbul day, an archive, and a card at the top of the home page.
// Data model: migrations/0012_daily.sql. How a summary is written (and its speech script): docs/DAILY.md.
import { T, LANG_META, SLUGS } from './i18n.js';
import { esc, ttsButton, orgText, shareBlock } from './render.js';
import { CALENDAR } from './weekly.js';

const g = (d) => `<svg class="wk-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
export const SUN = g('M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4');
const CHEVRON = '<svg class="wk-chev" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>';

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
export const dailyPath = (lang, id) => `/${lang}/${SLUGS.daily[lang]}${id ? `/${id}` : ''}`;
const loc = (lang) => (LANG_META[lang] || LANG_META.en).locale;
// id is the Istanbul date 'YYYY-MM-DD'; format it as a calendar date (no time zone shift).
export const dayLabel = (id, lang, weekday = true) => new Intl.DateTimeFormat(loc(lang), { ...(weekday ? { weekday: 'long' } : {}), day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${id}T12:00:00Z`));
const monthLabel = (id, lang) => new Intl.DateTimeFormat(loc(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${id}T12:00:00Z`));

const COLS = `d.id, d.published_at, i.title, i.intro, i.speech,
  (SELECT COUNT(*) FROM daily_digest_items c WHERE c.digest_id = d.id) AS n`;

// The home card: the newest published summary, shown for 30 hours after it was published.
export async function latestDaily(env, lang, now = Date.now()) {
  const d = await env.DB.prepare(`SELECT ${COLS} FROM daily_digests d JOIN daily_digest_i18n i ON i.digest_id = d.id AND i.lang = ?1
    WHERE d.status = 'published' ORDER BY d.id DESC LIMIT 1`).bind(lang).first();
  if (!d || now - Date.parse(d.published_at) > 30 * 3600e3) return null;
  return d;
}

export function dailyCard(d, lang) {
  if (!d) return '';
  const t = T[lang];
  return `<section class="day-card glass" aria-labelledby="day-card-h">
  <p class="wk-eyebrow">${SUN}<span>${esc(t.daily)} · <time datetime="${esc(d.id)}">${esc(dayLabel(d.id, lang, false))}</time></span></p>
  <h2 id="day-card-h"><a href="${dailyPath(lang, d.id)}">${esc(d.title)}</a></h2>
  <p class="day-intro">${esc(d.intro)}</p>
  <div class="day-actions">${ttsButton(lang, d.speech, t.dailyListen)}<a class="btn ghost" href="${dailyPath(lang, d.id)}">${esc(t.dailyRead)}${CHEVRON}</a></div>
</section>`;
}

// Top day strip: 21 calendar days. It ends today (Istanbul) unless the page's day is older than that window.
const DAY_MS = 864e5;
const STRIP_DAYS = 21;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
export const istanbulToday = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date(now));
function dayWindow(id, today) {
  const t = Date.parse(`${today}T00:00:00Z`), s = Date.parse(`${id}T00:00:00Z`);
  const end = t - s > (STRIP_DAYS - 1) * DAY_MS ? Math.min(t, s + Math.floor(STRIP_DAYS / 2) * DAY_MS) : t;
  return { from: isoDay(end - (STRIP_DAYS - 1) * DAY_MS), to: isoDay(end), today };
}

export async function dailyData(env, lang, id) {
  const d = await env.DB.prepare(`SELECT ${COLS} FROM daily_digests d JOIN daily_digest_i18n i ON i.digest_id = d.id AND i.lang = ?1
    WHERE d.id = ?2 AND d.status = 'published'`).bind(lang, id).first();
  if (!d) return null;
  const [{ results: items }, prev, next, { results: langs }] = await Promise.all([
    env.DB.prepare(`SELECT x.position, a.slug, a.organization, a.published_at, a.kind, t.title, b.blurb
      FROM daily_digest_items x JOIN articles a ON a.id = x.article_id AND a.status = 'published'
      JOIN article_i18n t ON t.article_id = a.id AND t.lang = ?2
      LEFT JOIN daily_digest_item_i18n b ON b.digest_id = x.digest_id AND b.article_id = x.article_id AND b.lang = ?2
      WHERE x.digest_id = ?1 ORDER BY x.position`).bind(id, lang).all(),
    env.DB.prepare(`SELECT id FROM daily_digests WHERE status = 'published' AND id < ?1 ORDER BY id DESC LIMIT 1`).bind(id).first(),
    env.DB.prepare(`SELECT id FROM daily_digests WHERE status = 'published' AND id > ?1 ORDER BY id ASC LIMIT 1`).bind(id).first(),
    env.DB.prepare('SELECT lang FROM daily_digest_i18n WHERE digest_id = ?1').bind(id).all(),
  ]);
  const win = dayWindow(id, istanbulToday());
  const { results: have } = await env.DB.prepare(`SELECT d.id FROM daily_digests d JOIN daily_digest_i18n i ON i.digest_id = d.id AND i.lang = ?1
    WHERE d.status = 'published' AND d.id BETWEEN ?2 AND ?3`).bind(lang, win.from, win.to).all();
  const strip = { ...win, have: have.map((r) => r.id) };
  return { d, items, prev, next, strip, langs: langs.map((r) => r.lang) };
}

// Horizontal day picker above the header. Days without a summary in this language are shown dimmed and are not links.
function dayStrip(strip, id, lang) {
  if (!strip) return '';
  const t = T[lang];
  const loc = (LANG_META[lang] || LANG_META.en).locale;
  const wd = new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' });
  const have = new Set(strip.have);
  const yday = isoDay(Date.parse(`${strip.today}T00:00:00Z`) - DAY_MS);
  const cells = [];
  for (let ms = Date.parse(`${strip.from}T00:00:00Z`), end = Date.parse(`${strip.to}T00:00:00Z`); ms <= end; ms += DAY_MS) {
    const day = isoDay(ms);
    const top = day === strip.today ? t.today : day === yday ? t.yesterday : wd.format(new Date(ms));
    const inner = `<span class="dsw-w">${esc(top)}</span><span class="dsw-n">${Number(day.slice(8))}</span>`;
    if (day === id) cells.push(`<li><a class="dsw-d on" href="${dailyPath(lang, day)}" aria-current="page" aria-label="${esc(dayLabel(day, lang))}">${inner}</a></li>`);
    else if (have.has(day)) cells.push(`<li><a class="dsw-d" href="${dailyPath(lang, day)}" aria-label="${esc(dayLabel(day, lang))}">${inner}</a></li>`);
    else cells.push(`<li aria-hidden="true"><span class="dsw-d off">${inner}</span></li>`);
  }
  // Leading empty days before the first summary are dropped, keeping at least 7 cells.
  const first = cells.findIndex((c) => !c.startsWith('<li aria-hidden'));
  cells.splice(0, Math.max(0, Math.min(first, cells.length - 7)));
  return `<nav class="dsw" aria-label="${esc(t.dayStrip)}"><ol class="dsw-list">${cells.join('')}</ol><a class="dsw-cal" href="${dailyPath(lang)}" aria-label="${esc(t.dailyArchive)}" title="${esc(t.dailyArchive)}">${CALENDAR}</a></nav>`;
}

export function dailyBody({ d, items, prev, next, strip }, lang, base) {
  const t = T[lang];
  const words = `${d.intro} ${items.map((r) => `${r.title} ${r.blurb || ''}`).join(' ')}`.split(/\s+/).length;
  const minutes = Math.max(1, Math.round(words / 200));
  const rows = items.map((r) => `<li class="wk-row">
    <p class="wk-row-meta"><span class="org">${esc(orgText(r.organization, lang))}</span>${r.kind === 'breaking' ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}</p>
    <h3><a href="/${lang}/a/${esc(r.slug)}">${esc(r.title)}</a></h3>
    ${r.blurb ? `<p>${esc(r.blurb)}</p>` : ''}${CHEVRON}
  </li>`).join('');
  const navCard = (x, rel, label) => (x ? `<a class="wk-nav-card glass" href="${dailyPath(lang, x.id)}" rel="${rel}"><span class="wk-nav-k">${esc(label)}</span><span>${esc(dayLabel(x.id, lang, false))}</span></a>` : '<span></span>');
  const url0 = `${base}${dailyPath(lang, d.id)}`;
  return `<nav class="crumbs" aria-label="${esc(t.breadcrumb)}"><ol><li><a href="/${lang}/">${esc(t.home)}</a></li><li><a href="${dailyPath(lang)}">${esc(t.daily)}</a></li></ol></nav>
<article class="wk day">
  ${dayStrip(strip, d.id, lang)}
  <header class="wk-hero glass">
    <p class="wk-eyebrow">${SUN}<span>${esc(t.daily)}</span></p>
    <h1><time datetime="${esc(d.id)}">${esc(dayLabel(d.id, lang))}</time></h1>
    <p class="wk-dek">${esc(d.title)}</p>
    <p class="wk-meta">${esc(fill(t.weeklyCount, { n: items.length }))}<span class="dot">·</span>${esc(fill(t.readMin, { n: minutes }))}</p>
    <div class="tts-row">${ttsButton(lang, d.speech, t.dailyListen)}</div>
    <p class="day-voice-tip info-note"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><span>${esc(t.dailyVoiceTip)}</span> <button type="button" class="linkish voice-open">${esc(t.readAloudSettings)}</button></p>
  </header>
  <p class="wk-intro">${esc(d.intro)}</p>
  <h2 class="sr-only">${esc(d.title)}</h2>
  <ol class="wk-list day-list">${rows}</ol>
  ${shareBlock(lang, url0, `${t.daily}: ${dayLabel(d.id, lang, false)}`)}
  <nav class="wk-nav" aria-label="${esc(t.dailyArchive)}">${navCard(prev, 'prev', t.prevDay)}${navCard(next, 'next', t.nextDay)}</nav>
  <p class="wk-archive-link"><a href="${dailyPath(lang)}">${esc(t.dailyArchive)}</a></p>
</article>`;
}

export function dailyLd({ d, items }, lang, base, siteName) {
  const url0 = `${base}${dailyPath(lang, d.id)}`;
  return [{
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: `${T[lang].daily}: ${d.title}`.slice(0, 110),
    description: d.intro,
    inLanguage: LANG_META[lang].locale,
    datePublished: d.published_at,
    url: url0,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url0 },
    image: [`${base}/og.png`],
    author: { '@type': 'Organization', name: siteName },
    publisher: { '@type': 'Organization', name: siteName, logo: { '@type': 'ImageObject', url: `${base}/icons/icon-512.png` } },
  }, {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: items.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: `${base}/${lang}/a/${r.slug}`, name: r.title })),
  }];
}

const ARCHIVE_SIZE = 30;
export async function dailyArchiveData(env, lang, page) {
  const { results } = await env.DB.prepare(`SELECT d.id, i.title,
      (SELECT COUNT(*) FROM daily_digest_items c WHERE c.digest_id = d.id) AS n
    FROM daily_digests d JOIN daily_digest_i18n i ON i.digest_id = d.id AND i.lang = ?1
    WHERE d.status = 'published' ORDER BY d.id DESC LIMIT ?2 OFFSET ?3`).bind(lang, ARCHIVE_SIZE + 1, (page - 1) * ARCHIVE_SIZE).all();
  return { rows: results.slice(0, ARCHIVE_SIZE), hasMore: results.length > ARCHIVE_SIZE };
}

export function dailyArchiveBody({ rows, hasMore }, lang, page) {
  const t = T[lang];
  const months = [];
  for (const r of rows) {
    const m = monthLabel(r.id, lang);
    if (!months.length || months[months.length - 1][0] !== m) months.push([m, []]);
    months[months.length - 1][1].push(r);
  }
  const list = months.map(([m, rs]) => `<section class="wk-month"><h2>${esc(m)}</h2><ol class="wk-weeks">${rs.map((r) => `<li class="wk-week glass">
    <h3><a href="${dailyPath(lang, r.id)}"><time datetime="${esc(r.id)}">${esc(dayLabel(r.id, lang))}</time></a></h3>
    <p class="wk-row-meta">${esc(fill(t.weeklyCount, { n: r.n }))}</p>
    <p class="wk-dek">${esc(r.title)}</p>${CHEVRON}
  </li>`).join('')}</ol></section>`).join('');
  const base = dailyPath(lang);
  const pager = (page > 1 || hasMore) ? `<nav class="pager">${page > 1 ? `<a href="${base}${page > 2 ? `?page=${page - 1}` : ''}" rel="prev">← ${esc(t.newer)}</a>` : '<span></span>'}${hasMore ? `<a href="${base}?page=${page + 1}" rel="next">${esc(t.older)} →</a>` : ''}</nav>` : '';
  return `<section class="hero"><h1>${esc(t.daily)}</h1><p>${esc(t.dailyArchiveIntro)}</p></section>${rows.length ? list : `<p class="empty">${esc(t.dailyEmpty)}</p>`}${pager}`;
}
