// Features added 2026-12-30 (owner's request): follow a story, new since the last visit, upcoming dates with
// "add to calendar", and the owner's system status page. The owner's rule for all of them: the server cost must not
// grow with the archive, and every query has a limit. Each query below reads a bounded window (by date on an index,
// or a small table) and is read from a snapshot or the edge cache where it runs often. docs/FOLLOW.md, docs/UPCOMING.md.
import { T, SLUGS, LANGS, LANG_META } from './i18n.js';
import { esc, layout } from './render.js';
import { snap } from './snap.js';

const json = (data, cache) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });
const pickLang = (url) => (LANGS.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'tr');

// ---------------------------------------------------------------- follow a story
// One short list for everyone: the newest development of every story written in the last DEV_DAYS days, at most DEV_MAX.
// The device compares the stories it follows (localStorage follow-v1) with it; nothing about the reader is sent.
// Cost: one snapshot row per language (recomputed when the cron sees a new story, at most every 6 h otherwise), and the
// response is edge-cached for 10 minutes. The query reads only stories created in the window: INDEXED BY is needed, the
// planner otherwise walks idx_articles_pub_id and reads the whole table (measured 2026-12-30: 10,360 rows vs 225).
export const DEV_DAYS = 45;
export const DEV_MAX = 150;
export async function apiDevelopments(env, url) {
  const lang = pickLang(url);
  const items = await snap(env, `devs:${lang}`, 6 * 3600e3, async () => {
    const { results } = await env.DB.prepare(`SELECT a.story_id AS s, a.slug, a.created_at AS c, substr(i.title, 1, 140) AS t
      FROM articles a INDEXED BY idx_articles_created JOIN article_i18n i ON i.article_id = a.id AND i.lang = ?1
      WHERE a.created_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-${DEV_DAYS} days') AND a.status = 'published' AND a.is_development = 1
      ORDER BY a.created_at DESC LIMIT ${DEV_MAX}`).bind(lang).all();
    const seen = new Set();
    return results.filter((r) => (seen.has(r.s) ? false : seen.add(r.s)));
  });
  return json({ days: DEV_DAYS, items }, 'public, max-age=300, s-maxage=600');
}

// ---------------------------------------------------------------- archive check for the news routine
// Finds older articles about the same thing, so a development of a story older than /api/recent's window is linked to
// it (docs/EDITORIAL.md, step 2). English titles and summaries only, every word must match, at most 6 words and 8
// results; the FTS index reads only the doclists of those words, so the cost does not grow with the whole archive
// (measured: docs/STATE.md 2026-12-30). Edge-cached for an hour, so repeated questions cost nothing.
export async function apiMatch(env, url) {
  const words = [...new Set((String(url.searchParams.get('q') || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{2,}/g) || []))].slice(0, 6);
  if (!words.length) return json({ q: [], items: [] }, 'public, max-age=60, s-maxage=3600');
  const match = `{title summary} : (${words.map((w) => `"${w}"`).join(' AND ')})`;
  const { results } = await env.DB.prepare(`SELECT a.id, a.story_id, a.slug, a.is_development, a.published_at, a.primary_url, substr(i.title, 1, 140) AS title_en
    FROM (SELECT article_id, rank FROM search_fts WHERE search_fts MATCH ?1 AND lang = 'en' ORDER BY rank LIMIT 8) m
    JOIN articles a ON a.id = m.article_id AND a.status = 'published' JOIN article_i18n i ON i.article_id = a.id AND i.lang = 'en'
    ORDER BY m.rank`).bind(match).all();
  return json({ q: words, items: results }, 'public, max-age=60, s-maxage=3600');
}

// ---------------------------------------------------------------- upcoming dates
// Table events + event_i18n (migrations/0018_events.sql), written by the news routine (docs/EDITORIAL.md "Upcoming
// dates"). The page reads events from EV_BACK days ago onward on idx_events_date, at most EV_MAX, so its cost does
// not grow with past events.
export const EV_MAX = 100;
const EV_BACK = 60;
const istToday = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const dayNum = (d) => Math.round(Date.parse(`${d}T12:00:00Z`) / 86400e3);
const fmtDay = (d, lang, opts) => new Intl.DateTimeFormat(LANG_META[lang].locale, { timeZone: 'UTC', ...opts }).format(new Date(`${d}T12:00:00Z`));

export async function upcomingEvents(env, lang) {
  const { results } = await env.DB.prepare(`SELECT e.id, e.starts_on, e.ends_on, e.kind, e.organization, e.source_url, a.slug AS article_slug, i.title, i.note
    FROM events e JOIN event_i18n i ON i.event_id = e.id AND i.lang = ?1 LEFT JOIN articles a ON a.id = e.article_id AND a.status = 'published'
    WHERE e.status = 'published' AND e.starts_on >= date('now', '-${EV_BACK} days') AND COALESCE(e.ends_on, e.starts_on) >= ?2
    ORDER BY e.starts_on, e.id LIMIT ${EV_MAX}`).bind(lang, istToday()).all();
  return results;
}

export async function upcomingPage(env, lang) {
  const t = T[lang];
  const rows = await upcomingEvents(env, lang);
  const today = istToday();
  const when = (e) => {
    if (e.starts_on <= today) return e.ends_on && e.ends_on > today ? `${t.evOngoing}, ${t.evUntil.replace('{d}', fmtDay(e.ends_on, lang, { day: 'numeric', month: 'long' }))}` : t.evToday;
    const n = dayNum(e.starts_on) - dayNum(today);
    return n === 1 ? t.evTomorrow : t.evInDays.replace('{n}', n);
  };
  let month = '';
  const items = rows.map((e) => {
    const m = e.starts_on.slice(0, 7);
    const head = m !== month ? `${month ? '</ol>' : ''}<h2 class="ev-month">${esc(fmtDay(e.starts_on, lang, { month: 'long', year: 'numeric' }))}</h2><ol class="ev-list">` : '';
    month = m;
    const range = e.ends_on && e.ends_on !== e.starts_on ? ` – ${fmtDay(e.ends_on, lang, { day: 'numeric', month: 'short' })}` : '';
    return `${head}<li class="ev glass" id="ev-${esc(e.id)}">
  <div class="ev-date" aria-hidden="true"><span class="ev-day">${esc(fmtDay(e.starts_on, lang, { day: 'numeric' }))}</span><span class="ev-mon">${esc(fmtDay(e.starts_on, lang, { month: 'short' }))}</span></div>
  <div class="ev-body">
    <div class="meta"><span class="badge ev-k ev-${esc(e.kind)}">${esc(t.evKinds[e.kind] || t.evKinds.other)}</span>${e.organization ? `<span class="org">${esc(e.organization)}</span><span class="dot">·</span>` : ''}<time datetime="${esc(e.starts_on)}">${esc(fmtDay(e.starts_on, lang, { day: 'numeric', month: 'long', year: 'numeric' }))}${esc(range)}</time><span class="dot">·</span><span class="ev-when">${esc(when(e))}</span></div>
    <h3 class="card-title">${esc(e.title)}</h3>
    ${e.note ? `<p class="summary">${esc(e.note)}</p>` : ''}
    <div class="ev-acts"><a class="btn small ev-cal" href="/ics/${lang}/${esc(e.id)}.ics" aria-label="${esc(t.addCalLabel.replace('{x}', e.title))}">${CAL_PLUS}<span>${esc(t.addCal)}</span></a><a class="ev-link" href="${esc(e.source_url)}" rel="noopener" target="_blank">${esc(t.evSource)}</a>${e.article_slug ? `<a class="ev-link" href="/${lang}/a/${esc(e.article_slug)}">${esc(t.evStory)}</a>` : ''}</div>
  </div>
</li>`;
  }).join('') + (rows.length ? '</ol>' : '');
  const body = `<section class="hero"><h1>${esc(t.upcomingTitle)}</h1><p>${esc(t.upcomingIntro)}</p></section>
<div class="upcoming">${rows.length ? items : `<p class="empty glass">${esc(t.upcomingEmpty)}</p>`}</div>`;
  const path = `/${lang}/${SLUGS.upcoming[lang]}`;
  return layout({ lang, env, title: t.upcomingTitle, description: t.upcomingIntro, path, body, alts: Object.fromEntries(LANGS.map((l) => [l, `/${l}/${SLUGS.upcoming[l]}`])) });
}
const CAL_PLUS = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 3v4M16 3v4M3.5 10h17M12 12.5v5M9.5 15h5"/></svg>';

// iCalendar file for one event (all-day dates). Opens the device's calendar app ("add to calendar" on iPhone).
const icsText = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) {
  const out = []; let cur = ''; let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > 74) { out.push(cur); cur = ' '; bytes = 1; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n');
}
const ymd = (d) => d.replace(/-/g, '');
const nextDay = (d) => new Date(Date.parse(`${d}T12:00:00Z`) + 86400e3).toISOString().slice(0, 10);
export async function icsFile(env, lang, id) {
  const t = T[lang];
  const e = await env.DB.prepare(`SELECT e.id, e.starts_on, e.ends_on, e.source_url, e.updated_at, i.title, i.note FROM events e
    JOIN event_i18n i ON i.event_id = e.id AND i.lang = ?1 WHERE e.id = ?2 AND e.status = 'published'`).bind(lang, id).first();
  if (!e) return null;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//ai.senel.tr//${t.upcomingTitle}//${lang.toUpperCase()}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${e.id}@ai.senel.tr`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(e.starts_on)}`, `DTEND;VALUE=DATE:${ymd(nextDay(e.ends_on || e.starts_on))}`,
    `SUMMARY:${icsText(e.title)}`, `DESCRIPTION:${icsText(`${e.note ? `${e.note}\n\n` : ''}${t.evSource}: ${e.source_url}`)}`, `URL:${e.source_url}`,
    'TRANSP:TRANSPARENT', 'END:VEVENT', 'END:VCALENDAR',
  ];
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `inline; filename="${e.id}.ics"`, 'cache-control': 'public, max-age=3600, s-maxage=86400' },
  });
}

// ---------------------------------------------------------------- owner's system status (/stats/sistem)
// Unlisted like /stats (robots.txt disallows /stats, noindex, no-store). Shows nothing private: no subscriber tokens,
// no secrets, no visitor data. D1 and Worker usage need a read-only Cloudflare token as the secret CF_STATS_TOKEN
// (Account Analytics: Read); without it that box says how to add one. All queries are bounded (indexes, small tables).
const D1_READ_LIMIT = 5e6, D1_WRITE_LIMIT = 1e5, REQ_LIMIT = 1e5;
let usageMemo = { at: 0, v: null };
async function usage(env) {
  if (!env.CF_STATS_TOKEN) return null;
  if (Date.now() - usageMemo.at < 5 * 60e3 && usageMemo.v) return usageMemo.v;
  const acct = '79e99b4e97555f88f9e93c353e1d0ff9';
  const db = 'b3185182-2b91-4e23-be59-7456c47f1e1d';
  const day = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 6 * 86400e3).toISOString().slice(0, 10);
  const query = `query($a:String!,$d:Date!,$f:Date!,$db:String!){viewer{accounts(filter:{accountTag:$a}){
    d1:d1AnalyticsAdaptiveGroups(limit:10,filter:{date_geq:$f,date_leq:$d,databaseId:$db},orderBy:[date_ASC]){sum{rowsRead rowsWritten} dimensions{date}}
    w:workersInvocationsAdaptive(limit:10,filter:{date_geq:$f,date_leq:$d},orderBy:[date_ASC]){sum{requests errors} dimensions{date}}}}}`;
  try {
    const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { authorization: `Bearer ${env.CF_STATS_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables: { a: acct, d: day, f: from, db } }) });
    const j = await r.json();
    const a = j?.data?.viewer?.accounts?.[0];
    if (!a) return { error: (j?.errors?.[0]?.message || `HTTP ${r.status}`).slice(0, 160) };
    const reqs = new Map();
    for (const x of a.w || []) { const k = x.dimensions.date; const o = reqs.get(k) || { requests: 0, errors: 0 }; o.requests += x.sum.requests; o.errors += x.sum.errors; reqs.set(k, o); }
    const v = { day, days: (a.d1 || []).map((x) => ({ date: x.dimensions.date, read: x.sum.rowsRead, written: x.sum.rowsWritten, ...(reqs.get(x.dimensions.date) || {}) })) };
    usageMemo = { at: Date.now(), v };
    return v;
  } catch (e) { return { error: String(e.message || e).slice(0, 160) }; }
}

const n = (x) => new Intl.NumberFormat('tr-TR').format(x || 0);
const ago = (iso) => {
  if (!iso) return 'hiç';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (m < 60) return `${m} dk önce`;
  if (m < 48 * 60) return `${Math.round(m / 60)} saat önce`;
  return `${Math.round(m / 1440)} gün önce`;
};
const ist = (iso) => (iso ? new Date(Date.parse(iso) + 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '–');

export async function systemPage(env) {
  const db = env.DB;
  const safe = (p, d) => p.catch((e) => { console.error('status', e); return d; });
  const [use, last, day1, day7, feeds, inbox, snaps, push, subs, rat, daily, weekly, evs] = await Promise.all([
    usage(env),
    safe(db.prepare('SELECT MAX(created_at) AS c FROM articles').first(), {}),
    safe(db.prepare("SELECT COUNT(*) AS n FROM articles WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-1 day')").first(), {}),
    safe(db.prepare("SELECT COUNT(*) AS n FROM articles WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-7 days')").first(), {}),
    safe(db.prepare('SELECT feed, last_run, last_status, last_count FROM feed_state ORDER BY feed LIMIT 200').all(), { results: [] }),
    safe(db.prepare("SELECT COUNT(*) AS n FROM feed_items WHERE status = 'new'").first(), {}),
    safe(db.prepare("SELECT key, updated_at FROM site_cache WHERE key < 'rel:' OR key >= 'rel;' ORDER BY key LIMIT 50").all(), { results: [] }),
    safe(db.prepare('SELECT kind, ref, sent_at, status FROM push_log ORDER BY sent_at DESC LIMIT 1').first(), null),
    safe(db.prepare('SELECT COUNT(*) AS n FROM push_subs').first(), {}),
    safe(db.prepare('SELECT MAX(fetched_at) AS f FROM ratings').first(), {}),
    safe(db.prepare("SELECT id, published_at FROM daily_digests WHERE status = 'published' ORDER BY id DESC LIMIT 1").first(), null),
    safe(db.prepare("SELECT id, published_at FROM weekly_digests WHERE status = 'published' ORDER BY week_start DESC LIMIT 1").first(), null),
    safe(db.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM events WHERE status = 'published' AND starts_on >= date('now') LIMIT 500)").first(), {}),
  ]);
  const staleMs = 26 * 3600e3;
  const rssFeeds = feeds.results.filter((f) => !f.feed.startsWith('ratings'));
  const bad = feeds.results.filter((f) => f.last_status !== 'ok' || !f.last_run || Date.now() - Date.parse(f.last_run) > staleMs);
  const row = (k, v, tone = '') => `<tr${tone ? ` class="${tone}"` : ''}><th scope="row">${k}</th><td>${v}</td></tr>`;
  const pct = (a, b) => `${Math.round((a / b) * 1000) / 10}%`;
  const today = use && !use.error ? use.days.find((d) => d.date === use.day) || { read: 0, written: 0, requests: 0 } : null;
  const usageBox = !env.CF_STATS_TOKEN
    ? `<p>Günlük veritabanı ve istek sayıları için Cloudflare'den salt okunur bir anahtar gerekiyor. Eklemek istersen: Cloudflare panelinde <b>My Profile › API Tokens › Create Token › Custom token</b>, izin olarak yalnızca <b>Account › Account Analytics › Read</b>, hesap olarak bu hesap. Sonra <b>Workers &amp; Pages › ai-news › Settings › Variables and Secrets</b> altında <b>CF_STATS_TOKEN</b> adıyla <b>Secret</b> olarak ekle. Anahtar bu sayfada hiçbir zaman gösterilmez.</p>`
    : use.error ? `<p class="st-warn">Cloudflare'den okunamadı: ${esc(use.error)}</p>`
      : `<table class="st-table">${row('Okunan satır (bugün, UTC)', `${n(today.read)} / ${n(D1_READ_LIMIT)} (${pct(today.read, D1_READ_LIMIT)})`, today.read > 0.7 * D1_READ_LIMIT ? 'st-bad' : '')}
${row('Yazılan satır (bugün)', `${n(today.written)} / ${n(D1_WRITE_LIMIT)} (${pct(today.written, D1_WRITE_LIMIT)})`, today.written > 0.7 * D1_WRITE_LIMIT ? 'st-bad' : '')}
${row('Worker isteği (bugün)', `${n(today.requests)} / ${n(REQ_LIMIT)} (${pct(today.requests || 0, REQ_LIMIT)})`, (today.requests || 0) > 0.7 * REQ_LIMIT ? 'st-bad' : '')}</table>
<table class="st-table st-days"><thead><tr><th>Gün</th><th>Okunan</th><th>Yazılan</th><th>İstek</th></tr></thead><tbody>${use.days.slice().reverse().map((d) => `<tr><td>${esc(d.date)}</td><td>${n(d.read)}</td><td>${n(d.written)}</td><td>${n(d.requests)}</td></tr>`).join('')}</tbody></table>
<p class="muted small">Sınırlar her gün 03:00'te (İstanbul) sıfırlanır. Sayılar Cloudflare'den gelir, birkaç dakika gecikebilir.</p>`;
  const lastOld = !last.c || Date.now() - Date.parse(last.c) > 14 * 3600e3;
  const body = `<section class="stat-page st-page">
  <h1>Sistem durumu</h1>
  <p class="muted">Yalnızca site sahibi için, listelenmeyen sayfa. Saatler İstanbul saati. <a href="/stats">Ziyaretçi istatistikleri</a></p>
  <div class="glass stat-box"><h2>Ücretsiz plan kullanımı</h2>${usageBox}</div>
  <div class="glass stat-box"><h2>Haber turları</h2><table class="st-table">
${row('Son yazılan haber', `${esc(ist(last.c))} (${esc(ago(last.c))})`, lastOld ? 'st-bad' : '')}
${row('Son 24 saatte yazılan', n(day1.n))}${row('Son 7 günde yazılan', n(day7.n))}
${row('Bekleyen kaynak haberi (kutu)', n(inbox.n))}
${row('Son günün özeti', daily ? `${esc(daily.id)} (${esc(ago(daily.published_at))})` : 'yok')}
${row('Son haftanın özeti', weekly ? `${esc(weekly.id)} (${esc(ago(weekly.published_at))})` : 'yok')}
${row('Yaklaşan tarih sayısı', n(evs.n))}</table>
  <p class="muted small">Haber turları her gün 08:33 ve 20:33'te çalışır. Son haber 14 saatten eskiyse satır kırmızı olur.</p></div>
  <div class="glass stat-box"><h2>Kaynaklar</h2>
  <p>${n(rssFeeds.length - bad.filter((f) => !f.feed.startsWith('ratings')).length)} / ${n(rssFeeds.length)} haber kaynağı sorunsuz okunuyor.${rat.f ? ` Sıralama verisi ${esc(ago(rat.f))} yenilendi.` : ''}</p>
  ${bad.length ? `<table class="st-table st-bad-list"><thead><tr><th>Kaynak</th><th>Son deneme</th><th>Durum</th></tr></thead><tbody>${bad.map((f) => `<tr class="st-bad"><td>${esc(f.feed)}</td><td>${esc(ist(f.last_run))}</td><td>${esc(f.last_status || 'hiç çalışmadı')}</td></tr>`).join('')}</tbody></table>` : '<p>Okunamayan ya da 26 saatten uzun süredir denenmeyen kaynak yok.</p>'}</div>
  <div class="glass stat-box"><h2>Önbellek ve bildirim</h2><table class="st-table">
${snaps.results.map((s) => row(`Hazır sonuç: ${esc(s.key)}`, s.updated_at.startsWith('1970') ? 'yeniden hesaplanacak' : esc(ago(s.updated_at)))).join('')}
${row('Bildirim abonesi', n(subs.n))}
${row('Son bildirim', push ? `${esc(push.kind)}, ${esc(ist(push.sent_at))} (${esc(push.status || '')})` : 'yok')}
${row('Yayındaki sürüm', esc((env.CF_VERSION_METADATA?.id || 'dev').slice(0, 8)))}</table></div>
</section>`;
  return new Response(layout({ lang: 'tr', env, title: 'Sistem durumu', path: '/stats/sistem', body, noindex: true }), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}
