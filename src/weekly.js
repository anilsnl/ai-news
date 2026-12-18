// Weekly digest ("Haftanın özeti"): one page per ISO week, an archive, and the card on the home page.
// Data model: migrations/0005_weekly.sql. How a digest is written: docs/WEEKLY.md.
import { T, LANG_META, SLUGS } from './i18n.js';
import { esc, plain, ttsButton, orgText, fmtDate, shareBlock } from './render.js';
import { audienceOf, AUDIENCE_KEYS } from './profiles.js';

// Theme order on the page. Keys are stored in weekly_digest_items.theme; names live in T[lang].themes.
export const THEMES = ['models', 'developers', 'safety', 'policy', 'research', 'industry'];

const g = (d) => `<svg class="wk-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
export const CALENDAR = g('M5 6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17.5zM5 9.5h14M9 3.5v3M15 3.5v3M8.5 13h2M13.5 13h2M8.5 16h2');
const THEME_GLYPH = {
  models: g('M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7zM4.8 7.9 12 12l7.2-4.1M12 12v8.3'),
  developers: g('M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5'),
  safety: g('M12 3.5l7 2.8v5.2c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6.3zM9 12l2.2 2.2L15.5 10'),
  policy: g('M12 4v15.5M5 7.5h14M7.5 7.5 4.5 14a3 3 0 0 0 6 0zM16.5 7.5l-3 6.5a3 3 0 0 0 6 0zM8.5 19.5h7'),
  research: g('M9.5 3.5h5M10.5 3.5v5.2L5 18a1.6 1.6 0 0 0 1.4 2.5h11.2A1.6 1.6 0 0 0 19 18l-5.5-9.3V3.5M7.7 14.5h8.6'),
  industry: g('M4 20V10l5 3V10l5 3V6.5l6 3.5v10zM3 20h18'),
};
const CHEVRON = '<svg class="wk-chev" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>';

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
export const weekNum = (id) => Number(String(id).split('-w')[1]) || 0;
export const isoWeek = (id) => String(id).replace('-w', '-W');
export const weeklyPath = (lang, id) => `/${lang}/${SLUGS.weekly[lang]}${id ? `/${id}` : ''}`;

// "7–13 Aralık 2026", "30 Nov – 6 Dec 2026"
export function weekRange(start, end, lang) {
  const f = new Intl.DateTimeFormat((LANG_META[lang] || LANG_META.en).locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const a = new Date(`${start}T00:00:00Z`), b = new Date(`${end}T00:00:00Z`);
  try { return f.formatRange(a, b); } catch (_) { return `${f.format(a)} – ${f.format(b)}`; }
}
const monthLabel = (day, lang) => new Intl.DateTimeFormat((LANG_META[lang] || LANG_META.en).locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

const DIGEST_COLS = `w.id, w.week_start, w.week_end, w.published_at, d.title, d.intro,
  (SELECT COUNT(*) FROM weekly_digest_items c WHERE c.digest_id = w.id) AS n`;

export async function latestDigest(env, lang) {
  const w = await env.DB.prepare(`SELECT ${DIGEST_COLS} FROM weekly_digests w JOIN weekly_digest_i18n d ON d.digest_id = w.id AND d.lang = ?1
    WHERE w.status = 'published' ORDER BY w.week_start DESC LIMIT 1`).bind(lang).first();
  if (!w) return null;
  const { results } = await env.DB.prepare(`SELECT a.slug, i.title FROM weekly_digest_items x JOIN articles a ON a.id = x.article_id AND a.status = 'published'
    JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?2 WHERE x.digest_id = ?1 ORDER BY x.position LIMIT 3`).bind(w.id, lang).all();
  w.top = results;
  return w;
}

// Home card: a full card for the first four days after the digest is published, a slim banner after that,
// until the next Sunday's digest replaces it.
// Home page: a slim, dismissible notice in the tag bar for a week after a digest is published.
// It is rendered hidden; app.js shows it unless the reader closed this week's notice (localStorage),
// so a reader who closed it never sees it flash. The "week in review" chip stays in the bar.
export function weeklyNote(w, lang, now = Date.now()) {
  if (!w || now - Date.parse(w.published_at) > 7 * 86400e3) return '';
  const t = T[lang];
  const range = weekRange(w.week_start, w.week_end, lang);
  const x = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';
  return `<div class="wk-note glass" data-wk="${esc(w.id)}" hidden><a class="wk-note-link" href="${weeklyPath(lang, w.id)}">${CALENDAR}<span><strong>${esc(t.weeklyOut)}</strong> <span class="wk-slim-range">${esc(range)}</span></span>${CHEVRON}</a><button type="button" class="wk-note-x" aria-label="${esc(t.weeklyHide)}">${x}</button></div>`;
}

// Top week strip: 8 ISO weeks (Monday starts). It ends at this week (Istanbul) unless the page's week is older.
const DAY_MS = 864e5, WEEK_MS = 7 * DAY_MS, STRIP_WEEKS = 8;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const weekNoOf = (mondayMs) => { const th = new Date(mondayMs + 3 * DAY_MS); const y0 = Date.UTC(th.getUTCFullYear(), 0, 1); return Math.floor((th - y0) / WEEK_MS) + 1; };
const mondayOf = (day) => { const ms = Date.parse(`${day}T00:00:00Z`); return ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY_MS; };
function weekWindow(start, now = Date.now()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date(now));
  const cur = mondayOf(today), s = mondayOf(start);
  const end = cur - s > (STRIP_WEEKS - 1) * WEEK_MS ? Math.min(cur, s + 3 * WEEK_MS) : cur;
  return { from: isoDay(end - (STRIP_WEEKS - 1) * WEEK_MS), to: isoDay(end), current: isoDay(cur) };
}

export async function digestData(env, lang, id) {
  const w = await env.DB.prepare(`SELECT ${DIGEST_COLS} FROM weekly_digests w JOIN weekly_digest_i18n d ON d.digest_id = w.id AND d.lang = ?1
    WHERE w.id = ?2 AND w.status = 'published'`).bind(lang, id).first();
  if (!w) return null;
  // a.audience and the tag slugs say who each story is for (docs/PROFILES.md); the per-interest summaries come
  // from weekly_digest_profiles. Both ride along in queries this page already makes, batched in one round trip.
  const [{ results: items }, prev, next, { results: langs }, { results: profs }] = await Promise.all([
    env.DB.prepare(`SELECT x.position, x.theme, a.slug, a.organization, a.published_at, a.audience, i.title, b.blurb,
      (SELECT group_concat(t.tag_slug, ' ') FROM article_tags t WHERE t.article_id = a.id) AS tag_slugs
      FROM weekly_digest_items x JOIN articles a ON a.id = x.article_id AND a.status = 'published'
      JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?2
      LEFT JOIN weekly_digest_item_i18n b ON b.digest_id = x.digest_id AND b.article_id = x.article_id AND b.lang = ?2
      WHERE x.digest_id = ?1 ORDER BY x.position`).bind(id, lang).all(),
    env.DB.prepare(`SELECT w.id, w.week_start, w.week_end FROM weekly_digests w WHERE w.status = 'published' AND w.week_start < ?1 ORDER BY w.week_start DESC LIMIT 1`).bind(w.week_start).first(),
    env.DB.prepare(`SELECT w.id, w.week_start, w.week_end FROM weekly_digests w WHERE w.status = 'published' AND w.week_start > ?1 ORDER BY w.week_start ASC LIMIT 1`).bind(w.week_start).first(),
    env.DB.prepare('SELECT lang FROM weekly_digest_i18n WHERE digest_id = ?1').bind(id).all(),
    env.DB.prepare('SELECT profile, title, body FROM weekly_digest_profiles WHERE digest_id = ?1 AND lang = ?2').bind(id, lang).all(),
  ]);
  const win = weekWindow(w.week_start);
  const { results: have } = await env.DB.prepare(`SELECT w.id, w.week_start FROM weekly_digests w JOIN weekly_digest_i18n d ON d.digest_id = w.id AND d.lang = ?1
    WHERE w.status = 'published' AND w.week_start BETWEEN ?2 AND ?3`).bind(lang, win.from, win.to).all();
  const strip = { ...win, have };
  for (const r of items) r.aud = audienceOf(r);
  return { w, items, prev, next, strip, profs, langs: langs.map((r) => r.lang) };
}

// Horizontal week picker above the header. Weeks without a digest in this language are dimmed and are not links.
function weekStrip(strip, w, lang) {
  if (!strip) return '';
  const t = T[lang];
  const loc = (LANG_META[lang] || LANG_META.en).locale;
  const short = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const rng = (a, b) => { try { return short.formatRange(a, b); } catch (_) { return `${short.format(a)} – ${short.format(b)}`; } };
  const byStart = new Map(strip.have.map((r) => [r.week_start, r.id]));
  const last = isoDay(Date.parse(`${strip.current}T00:00:00Z`) - WEEK_MS);
  const cells = [];
  for (let ms = Date.parse(`${strip.from}T00:00:00Z`), end = Date.parse(`${strip.to}T00:00:00Z`); ms <= end; ms += WEEK_MS) {
    const start = isoDay(ms), endDay = isoDay(ms + 6 * DAY_MS);
    const range = rng(new Date(ms), new Date(ms + 6 * DAY_MS));
    const top = start === strip.current ? t.thisWeekStrip : start === last ? t.lastWeek : fill(t.weekNo, { n: weekNoOf(ms) });
    const id = start === w.week_start ? w.id : byStart.get(start);
    const inner = `<span class="dsw-w">${esc(top)}</span><span class="dsw-n">${esc(range)}</span>`;
    const label = esc(weekRange(start, endDay, lang));
    if (start === w.week_start) cells.push(`<li><a class="dsw-d dsw-wk on" href="${weeklyPath(lang, w.id)}" aria-current="page" aria-label="${label}">${inner}</a></li>`);
    else if (id) cells.push(`<li><a class="dsw-d dsw-wk" href="${weeklyPath(lang, id)}" aria-label="${label}">${inner}</a></li>`);
    else cells.push(`<li aria-hidden="true"><span class="dsw-d dsw-wk off">${inner}</span></li>`);
  }
  // Leading empty days before the first summary are dropped, keeping at least 4 cells.
  const first = cells.findIndex((c) => !c.startsWith('<li aria-hidden'));
  cells.splice(0, Math.max(0, Math.min(first, cells.length - 4)));
  return `<nav class="dsw" aria-label="${esc(t.weekStrip)}"><ol class="dsw-list">${cells.join('')}</ol><a class="dsw-cal" href="${weeklyPath(lang)}" aria-label="${esc(t.weeklyArchive)}" title="${esc(t.weeklyArchive)}">${CALENDAR}</a></nav>`;
}

// Per-interest summaries (docs/PROFILES.md, docs/WEEKLY.md "Interest summaries"). General is the digest's own intro.
// An interest gets a button when it has its own summary or at least one story of the week fits it. Without
// JavaScript only General shows, with every story; public/app.js switches on the device (no request) and
// starts on the reader's first interest.
const paras = (txt, cls) => String(txt || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p class="${cls}">${esc(p)}</p>`).join('');
function profBlock(w, items, profs, t) {
  const by = new Map((profs || []).map((r) => [r.profile, r]));
  const fits = (k) => items.filter((r) => (r.aud || '').split(' ').includes(k)).length;
  const keys = AUDIENCE_KEYS.filter((k) => by.has(k) || fits(k) > 0);
  const general = `<div class="wk-pv" data-p="general"><p class="wk-intro">${esc(w.intro)}</p></div>`;
  if (!keys.length) return general;
  const btn = (k, on) => `<button type="button" class="wk-pb" data-p="${k}" aria-pressed="${on ? 'true' : 'false'}" aria-controls="wk-pvs">${esc(t.profNames[k])}</button>`;
  const panel = (k) => {
    const r = by.get(k);
    return `<div class="wk-pv" data-p="${k}" hidden>${r ? `${r.title ? `<h2 class="wk-pv-h">${esc(r.title)}</h2>` : ''}${paras(r.body, 'wk-intro')}` : ''}</div>`;
  };
  return `<div class="wk-prof">
    <p class="wk-prof-l" id="wk-prof-l">${esc(t.profFor)}</p>
    <div class="wk-pbs" role="group" aria-labelledby="wk-prof-l">${btn('general', true)}${keys.map((k) => btn(k, false)).join('')}</div>
  </div>
  <div id="wk-pvs" class="wk-pvs">${general}${keys.map(panel).join('')}
    <p class="wk-pv-n" role="status" hidden></p>
    <p class="wk-pv-all" hidden><button type="button" class="btn ghost wk-pv-allb">${esc(fill(t.profAll, { n: items.length }))}</button></p>
  </div>`;
}

export function digestBody({ w, items, prev, next, strip, profs = [] }, lang, base) {
  const t = T[lang];
  const range = weekRange(w.week_start, w.week_end, lang);
  // themes in the order they first appear, so the most important item's theme comes first
  const order = [...new Set(items.map((r) => r.theme))].filter((k) => THEMES.includes(k));
  const groups = order.map((k) => [k, items.filter((r) => r.theme === k)]);
  const words = `${w.intro} ${items.map((r) => `${r.title} ${r.blurb || ''}`).join(' ')}`.split(/\s+/).length;
  const minutes = Math.max(1, Math.round(words / 200));
  const spoken = [`${t.weekly}. ${range}. ${plain(w.title)}. ${plain(w.intro)}`,
    ...groups.map(([k, rows]) => `${t.themes[k]}. ${rows.map((r) => `${plain(r.title)}. ${plain(r.blurb || '')}`).join(' ')}`)].join(' ');
  const jump = groups.length > 1 ? `<nav class="wk-jump" aria-label="${esc(t.weeklyThemes)}">${groups.map(([k, rows]) => `<a class="chip" href="#t-${k}" data-t="${k}">${esc(t.themes[k])}<span class="wk-n" aria-hidden="true">${rows.length}</span></a>`).join('')}</nav>` : '';
  const sections = groups.map(([k, rows]) => `<section class="wk-theme" id="t-${k}" aria-labelledby="h-${k}">
  <h2 id="h-${k}">${THEME_GLYPH[k] || ''}<span>${esc(t.themes[k])}</span><span class="wk-n"><span class="sr-only">, </span><span class="wk-cnt">${esc(fill(t.weeklyCount, { n: rows.length }))}</span></span></h2>
  <ol class="wk-list">${rows.map((r) => `<li class="wk-row" data-aud="${esc(r.aud || '')}">
    <p class="wk-row-meta"><span class="org">${esc(orgText(r.organization, lang))}</span><span class="dot">·</span><time datetime="${esc(r.published_at)}">${esc(fmtDate(r.published_at, lang))}</time></p>
    <h3><a href="/${lang}/a/${esc(r.slug)}">${esc(r.title)}</a></h3>
    ${r.blurb ? `<p>${esc(r.blurb)}</p>` : ''}${CHEVRON}
  </li>`).join('')}</ol>
</section>`).join('');
  // Every story from the week: the date-ordered list starting just after the week's Sunday.
  const end = new Date(`${w.week_end}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 1);
  const allHref = `/${lang}/?before=${end.toISOString().replace('.000Z', 'Z')}`;
  const navCard = (x, rel, label) => (x ? `<a class="wk-nav-card glass" href="${weeklyPath(lang, x.id)}" rel="${rel}"><span class="wk-nav-k">${esc(label)}</span><span>${esc(weekRange(x.week_start, x.week_end, lang))}</span></a>` : '<span></span>');
  const url0 = `${base}${weeklyPath(lang, w.id)}`;
  return `<nav class="crumbs" aria-label="${esc(t.breadcrumb)}"><ol><li><a href="/${lang}/">${esc(t.home)}</a></li><li><a href="${weeklyPath(lang)}">${esc(t.weekly)}</a></li></ol></nav>
<article class="wk" data-count="${esc(t.weeklyCount)}" data-shown="${esc(t.profShown)}">
  ${weekStrip(strip, w, lang)}
  <header class="wk-hero glass">
    <p class="wk-eyebrow">${CALENDAR}<span>${esc(t.weekly)} · ${esc(fill(t.weekNo, { n: weekNum(w.id) }))}</span></p>
    <h1><time datetime="${esc(isoWeek(w.id))}">${esc(range)}</time></h1>
    <p class="wk-dek">${esc(w.title)}</p>
    <p class="wk-meta">${esc(fill(t.weeklyCount, { n: items.length }))}<span class="dot">·</span>${esc(fill(t.readMin, { n: minutes }))}</p>
    <div class="tts-row">${ttsButton(lang, spoken, t.weeklyListen)}</div>
  </header>
  ${profBlock(w, items, profs, t)}
  ${jump}
  ${sections}
  <p class="wk-all"><a class="btn ghost" href="${allHref}">${esc(t.weeklyAllNews)}</a></p>
  ${shareBlock(lang, url0, `${t.weekly}: ${range}`)}
  <nav class="wk-nav" aria-label="${esc(t.weeklyArchive)}">${navCard(prev, 'prev', t.prevWeek)}${navCard(next, 'next', t.nextWeek)}</nav>
  <p class="wk-archive-link"><a href="${weeklyPath(lang)}">${esc(t.weeklyArchive)}</a></p>
</article>`;
}

export function digestLd({ w, items }, lang, base, siteName) {
  const url0 = `${base}${weeklyPath(lang, w.id)}`;
  return [{
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: `${T[lang].weekly}: ${weekRange(w.week_start, w.week_end, lang)}`.slice(0, 110),
    description: w.intro,
    inLanguage: LANG_META[lang].locale,
    datePublished: w.published_at,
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

const ARCHIVE_SIZE = 12;
export async function archiveData(env, lang, page) {
  const { results } = await env.DB.prepare(`SELECT ${DIGEST_COLS},
      (SELECT group_concat(i.title, '\u001f') FROM (SELECT x.article_id FROM weekly_digest_items x WHERE x.digest_id = w.id ORDER BY x.position LIMIT 2) y
        JOIN article_i18n i ON i.article_id = y.article_id AND i.lang = ?1) AS heads
    FROM weekly_digests w JOIN weekly_digest_i18n d ON d.digest_id = w.id AND d.lang = ?1
    WHERE w.status = 'published' ORDER BY w.week_start DESC LIMIT ?2 OFFSET ?3`).bind(lang, ARCHIVE_SIZE + 1, (page - 1) * ARCHIVE_SIZE).all();
  return { rows: results.slice(0, ARCHIVE_SIZE), hasMore: results.length > ARCHIVE_SIZE };
}

export function archiveBody({ rows, hasMore }, lang, page, now = Date.now()) {
  const t = T[lang];
  const months = [];
  for (const r of rows) {
    const m = monthLabel(r.week_end, lang);
    if (!months.length || months[months.length - 1][0] !== m) months.push([m, []]);
    months[months.length - 1][1].push(r);
  }
  const current = (r) => now - Date.parse(`${r.week_end}T00:00:00Z`) < 8 * 86400e3 && page === 1 && r === rows[0];
  const list = months.map(([m, rs]) => `<section class="wk-month"><h2>${esc(m)}</h2><ol class="wk-weeks">${rs.map((r) => `<li class="wk-week glass">
    <h3><a href="${weeklyPath(lang, r.id)}"><time datetime="${esc(isoWeek(r.id))}">${esc(weekRange(r.week_start, r.week_end, lang))}</time></a></h3>
    <p class="wk-row-meta">${esc(fill(t.weekNo, { n: weekNum(r.id) }))}<span class="dot">·</span>${esc(fill(t.weeklyCount, { n: r.n }))}${current(r) ? `<span class="badge new">${esc(t.thisWeek)}</span>` : ''}</p>
    <p class="wk-dek">${esc(r.title)}</p>
    ${r.heads ? `<ul class="wk-heads">${String(r.heads).split('\u001f').map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}${CHEVRON}
  </li>`).join('')}</ol></section>`).join('');
  const base = weeklyPath(lang);
  const pager = (page > 1 || hasMore) ? `<nav class="pager">${page > 1 ? `<a href="${base}${page > 2 ? `?page=${page - 1}` : ''}" rel="prev">← ${esc(t.newer)}</a>` : '<span></span>'}${hasMore ? `<a href="${base}?page=${page + 1}" rel="next">${esc(t.older)} →</a>` : ''}</nav>` : '';
  return `<section class="hero"><h1>${esc(t.weekly)}</h1><p>${esc(t.weeklyArchiveIntro)}</p></section>${rows.length ? list : `<p class="empty">${esc(t.weeklyEmpty)}</p>`}${pager}`;
}
