// First-party, cookieless visitor counts (see docs/STATS.md and migrations/0006_stats.sql).
// The page sends one small beacon per page view to POST /api/hit. A visitor is a device for one day:
// sha256(day salt | IP | user agent). The salt changes every Istanbul day and is deleted at rollup,
// so no id outlives its day and nothing here can follow a person across days.
import { layout, esc } from './render.js';

const DAY_MS = 864e5;
// Turkey has used UTC+3 all year since 2016.
export const istDay = (t = Date.now()) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);

const BOT_UA = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|python|curl|wget|java\/|go-http|okhttp|axios|node-fetch|phantom|puppeteer|playwright|selenium|scrapy|httpclient|facebookexternalhit|whatsapp|telegram|discord|slack|linkedin|embedly|quora|vkshare|skype/i;
// Hosting and cloud networks: real readers rarely browse from these, test browsers and scrapers do.
const DATACENTER = /amazon|aws|google cloud|google llc|microsoft|azure|digitalocean|hetzner|ovh|linode|oracle|alibaba|tencent|vultr|choopa|scaleway|contabo|leaseweb|m247|datacamp|hostinger|ionos|kamatera|packet|equinix|zenlayer|psychz|colocrossing/i;
const PATH_OK = /^\/(tr|en|de)(\/[a-z0-9-]{1,80}){0,3}\/?$/;

const device = (ua) => (/ipad|tablet|kindle|silk/i.test(ua) ? 'tablet' : /mobi|iphone|ipod|android/i.test(ua) ? 'mobile' : 'desktop');

async function sha16(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function daySalt(env, day) {
  const fresh = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT OR IGNORE INTO stat_salt (day, salt) VALUES (?1, ?2)').bind(day, fresh).run();
  const row = await env.DB.prepare('SELECT salt FROM stat_salt WHERE day = ?1').bind(day).first();
  return row.salt;
}

const noContent = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

export async function hit(request, env) {
  const site = new URL(env.SITE_URL || 'https://ai.senel.tr').host;
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== site) return noContent();
  const text = (await request.text()).slice(0, 600);
  let data;
  try { data = JSON.parse(text); } catch (_) { return noContent(); }
  const path = String(data.p || '');
  if (!PATH_OK.test(path)) return noContent();

  const ua = request.headers.get('user-agent') || '';
  const ip = request.headers.get('cf-connecting-ip') || '';
  const cf = request.cf || {};
  let excluded = null;
  if (!ua || BOT_UA.test(ua)) excluded = 'bot';
  else if (data.w) excluded = 'automation';
  else if (DATACENTER.test(cf.asOrganization || '')) excluded = 'datacenter';

  const day = istDay();
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const vid = await sha16(`${await daySalt(env, day)}|${ip}|${ua}`);
  const lang = path.split('/')[1];
  const app = data.a ? 1 : 0;
  const ref = String(data.r || '').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 80);

  const stmts = [env.DB.prepare(`INSERT INTO stat_visitor (day, vid, country, device, lang, app, excluded, views, first_at, last_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8, ?8)
      ON CONFLICT (day, vid) DO UPDATE SET views = views + 1, last_at = ?8, app = max(app, ?6)`)
    .bind(day, vid, cf.country || null, device(ua), lang, app, excluded, now)];
  if (!excluded) {
    stmts.push(env.DB.prepare(`INSERT INTO stat_page (day, path, views) VALUES (?1, ?2, 1)
      ON CONFLICT (day, path) DO UPDATE SET views = views + 1`).bind(day, path.replace(/\/$/, '') || '/'));
    if (ref && ref !== site) {
      stmts.push(env.DB.prepare(`INSERT INTO stat_ref (day, host, visits) VALUES (?1, ?2, 1)
        ON CONFLICT (day, host) DO UPDATE SET visits = visits + 1`).bind(day, ref));
    }
  }
  await env.DB.batch(stmts);
  return noContent();
}

// Summary of one day that still has per-visitor rows (today, or a day not yet rolled up).
async function liveDay(env, day) {
  const db = env.DB;
  const [tot, ctry, dev, lng] = await db.batch([
    db.prepare(`SELECT count(*) FILTER (WHERE excluded IS NULL) AS visitors,
        coalesce(sum(views) FILTER (WHERE excluded IS NULL), 0) AS views,
        count(*) FILTER (WHERE excluded IS NULL AND app = 1) AS app_visitors,
        count(*) FILTER (WHERE excluded IS NOT NULL) AS excluded
      FROM stat_visitor WHERE day = ?1`).bind(day),
    db.prepare(`SELECT country AS k, count(*) AS n FROM stat_visitor WHERE day = ?1 AND excluded IS NULL GROUP BY 1 ORDER BY 2 DESC`).bind(day),
    db.prepare(`SELECT device AS k, count(*) AS n FROM stat_visitor WHERE day = ?1 AND excluded IS NULL GROUP BY 1 ORDER BY 2 DESC`).bind(day),
    db.prepare(`SELECT lang AS k, count(*) AS n FROM stat_visitor WHERE day = ?1 AND excluded IS NULL GROUP BY 1 ORDER BY 2 DESC`).bind(day),
  ]);
  const obj = (r) => Object.fromEntries(r.results.map((x) => [x.k || '?', x.n]));
  return { day, ...tot.results[0], by_country: obj(ctry), by_device: obj(dev), by_lang: obj(lng) };
}

// Cron: turn each finished day into one stat_day row, then delete its salt and per-visitor rows.
// Page and referrer counts stay, they hold no visitor ids. Cheap when there is nothing to do.
export async function rollupStats(env) {
  const today = istDay();
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT day FROM stat_visitor WHERE day < ?1 UNION SELECT day FROM stat_salt WHERE day < ?1 ORDER BY 1 LIMIT 7`).bind(today).all();
  for (const { day } of results) {
    const s = await liveDay(env, day);
    await env.DB.batch([
      env.DB.prepare(`INSERT OR REPLACE INTO stat_day (day, visitors, views, app_visitors, excluded, by_country, by_device, by_lang, rolled_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, strftime('%Y-%m-%dT%H:%M:%SZ','now'))`)
        .bind(day, s.visitors, s.views, s.app_visitors, s.excluded, JSON.stringify(s.by_country), JSON.stringify(s.by_device), JSON.stringify(s.by_lang)),
      env.DB.prepare('DELETE FROM stat_visitor WHERE day = ?1').bind(day),
      env.DB.prepare('DELETE FROM stat_salt WHERE day = ?1').bind(day),
    ]);
  }
  return results.length;
}

const DEV_TR = { mobile: 'Telefon', tablet: 'Tablet', desktop: 'Bilgisayar' };
const LANG_TR = { tr: 'Türkçe', en: 'English', de: 'Deutsch' };
const MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 366;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
const fmtDay = (d) => `${Number(d.slice(8, 10))} ${MONTHS_TR[Number(d.slice(5, 7)) - 1]}`;
const fmtNum = (n) => Number(n || 0).toLocaleString('tr-TR');

// The date filter (owner's request 2026-12-22): ?r=today (default), 7d, month, or custom with ?from=&to=
// (YYYY-MM-DD, Istanbul days). Invalid or reversed dates fall back to today; ranges are capped at a year and at today.
export function statRange(url, today = istDay()) {
  const q = url ? url.searchParams : new URLSearchParams();
  const r = q.get('r') || (q.get('from') || q.get('to') ? 'custom' : 'today');
  if (r === '7d') return { r, from: addDays(today, -6), to: today };
  if (r === 'month') return { r, from: `${today.slice(0, 8)}01`, to: today };
  if (r === 'custom') {
    let from = q.get('from') || '', to = q.get('to') || '';
    if (!DAY_RE.test(to) || to > today) to = today;
    if (!DAY_RE.test(from) || from > to) from = to;
    if (daysBetween(from, to) >= MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1));
    return { r, from, to };
  }
  return { r: 'today', from: today, to: today };
}

// Sum of {key: count} objects (device-days when they come from several days).
const merge = (objs) => {
  const out = {};
  for (const o of objs) for (const [k, n] of Object.entries(o || {})) out[k] = (out[k] || 0) + (n || 0);
  return out;
};
const parse = (j) => { try { return JSON.parse(j || '{}') || {}; } catch (_) { return {}; } };

// List with a small bar per row. The CSP allows no style attributes, so the bar is SVG with presentation attributes.
const list = (o, name = (k) => k, max = 8) => {
  const rows = Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, max);
  if (!rows.length) return '<p class="muted">Bu aralıkta veri yok.</p>';
  const top = rows[0][1] || 1;
  return `<ul class="stat-list">${rows.map(([k, n]) => `<li><span>${esc(name(k))}</span><b>${fmtNum(n)}</b><svg class="stat-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" rx="2" class="sb-bg"/><rect width="${Math.max(2, Math.round((n / top) * 100))}" height="4" rx="2" class="sb-fg"/></svg></li>`).join('')}</ul>`;
};

// Bar chart of one series. Labels go under the chart as HTML, so the SVG can stretch to any width.
function barChart(points, { label, cls = 'sc-a', unit = '' }) {
  const n = points.length;
  if (!n) return '';
  const max = Math.max(1, ...points.map((p) => p.v));
  const W = 300, H = 90, gap = n > 40 ? 0.5 : n > 14 ? 1.5 : 3, bw = (W - gap * (n - 1)) / n;
  const bars = points.map((p, i) => {
    const h = p.v ? Math.max(2, (p.v / max) * (H - 4)) : 0;
    return `<rect x="${(i * (bw + gap)).toFixed(2)}" y="${(H - h).toFixed(2)}" width="${bw.toFixed(2)}" height="${h.toFixed(2)}" rx="${Math.min(2, bw / 3).toFixed(2)}" class="${cls}"><title>${esc(p.t)}: ${fmtNum(p.v)}${unit}</title></rect>`;
  }).join('');
  const total = points.reduce((a, p) => a + p.v, 0);
  const mid = n > 2 ? `<span>${esc(points[Math.floor(n / 2)].t)}</span>` : '';
  return `<figure class="stat-chart">
    <figcaption><span>${esc(label)}</span><b>${fmtNum(total)}</b></figcaption>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(`${label}: en yüksek ${fmtNum(max)}${unit}, toplam ${fmtNum(total)}`)}"><line x1="0" y1="${H - 0.5}" x2="${W}" y2="${H - 0.5}" class="sc-base"/>${bars}</svg>
    <div class="stat-axis"><span>${esc(points[0].t)}</span>${mid}<span>${esc(points[n - 1].t)}</span></div>
  </figure>`;
}

// Owner page, not linked from the site and kept out of search engines. Only totals, never a visitor.
export async function statsPage(env, url) {
  const today = istDay();
  const { r, from, to } = statRange(url, today);
  const db = env.DB;
  // Rolled-up days come from stat_day; any day in the range that still has per-visitor rows (today, or yesterday
  // before the cron's rollup) is read live from stat_visitor.
  const [past, liveDays, pages, refs, hours, first] = await Promise.all([
    db.prepare('SELECT day, visitors, views, app_visitors, excluded, by_country, by_device, by_lang FROM stat_day WHERE day BETWEEN ?1 AND ?2').bind(from, to).all(),
    db.prepare('SELECT DISTINCT day FROM stat_visitor WHERE day BETWEEN ?1 AND ?2').bind(from, to).all(),
    db.prepare('SELECT path AS k, sum(views) AS n FROM stat_page WHERE day BETWEEN ?1 AND ?2 GROUP BY path ORDER BY n DESC LIMIT 10').bind(from, to).all(),
    db.prepare('SELECT host AS k, sum(visits) AS n FROM stat_ref WHERE day BETWEEN ?1 AND ?2 GROUP BY host ORDER BY n DESC LIMIT 10').bind(from, to).all(),
    from === to
      ? db.prepare(`SELECT CAST(strftime('%H', first_at, '+3 hours') AS INTEGER) AS h, count(*) AS n FROM stat_visitor WHERE day = ?1 AND excluded IS NULL GROUP BY h`).bind(from).all()
      : Promise.resolve({ results: [] }),
    db.prepare('SELECT min(day) AS d FROM (SELECT day FROM stat_day UNION SELECT day FROM stat_visitor)').first(),
  ]);
  const byDay = new Map(past.results.map((d) => [d.day, { ...d, by_country: parse(d.by_country), by_device: parse(d.by_device), by_lang: parse(d.by_lang) }]));
  for (const { day } of liveDays.results) if (!byDay.has(day)) byDay.set(day, await liveDay(env, day));
  // Counting started on the first day in the tables: days before it are left out of charts and sums, not shown as zero.
  const start = first && first.d && first.d > from && first.d <= to ? first.d : from;
  const span = daysBetween(start, to) + 1;
  const days = [];
  for (let i = 0; i < span; i++) {
    const d = addDays(start, i);
    days.push(byDay.get(d) || { day: d, visitors: 0, views: 0, app_visitors: 0, excluded: 0, by_country: {}, by_device: {}, by_lang: {} });
  }
  const sum = (k) => days.reduce((a, d) => a + (d[k] || 0), 0);
  const one = from === to;
  const obj = (res) => Object.fromEntries(res.results.map((x) => [x.k, x.n]));
  const tile = (n, label) => `<div class="stat-tile glass"><b>${fmtNum(n)}</b><span>${label}</span></div>`;
  const chip = (key, text) => `<a class="chip${r === key ? ' on' : ''}" href="/stats${key === 'today' ? '' : `?r=${key}`}"${r === key ? ' aria-current="page"' : ''}>${text}</a>`;
  const startNote = start !== from ? ` Sayım ${fmtDay(start)} tarihinde başladı, öncesi yok.` : '';
  const rangeText = one ? `${fmtDay(from)} ${from.slice(0, 4)}${from === today ? ', bugün' : ''}` : `${fmtDay(from)} – ${fmtDay(to)} ${to.slice(0, 4)} (${daysBetween(from, to) + 1} gün)`;

  const charts = one
    ? barChart([...Array(24).keys()].map((h) => ({ t: `${String(h).padStart(2, '0')}:00`, v: (hours.results.find((x) => x.h === h) || {}).n || 0 })), { label: 'Saate göre yeni cihaz', unit: ' cihaz' })
    : barChart(days.map((d) => ({ t: fmtDay(d.day), v: d.visitors })), { label: 'Günlük tekil cihaz', unit: ' cihaz' })
      + barChart(days.map((d) => ({ t: fmtDay(d.day), v: d.views })), { label: 'Günlük sayfa görüntüleme', cls: 'sc-b' });
  const hourNote = one && from !== today && !liveDays.results.length ? '<p class="muted small">Saatlik dağılım yalnızca bugün ve henüz kapanmamış günler için var; kapanan günlerde saat bilgisi silinir.</p>' : '';

  const body = `<section class="stat-page">
  <h1>Ziyaretçi istatistikleri</h1>
  <nav class="stat-filter glass" aria-label="Tarih aralığı">
    <div class="chips">${chip('today', 'Bugün')}${chip('7d', 'Son 7 gün')}${chip('month', 'Bu ay')}</div>
    <form class="stat-range" method="get" action="/stats">
      <input type="hidden" name="r" value="custom">
      <label><span>Başlangıç</span><input type="date" name="from" value="${esc(from)}" max="${esc(today)}" required></label>
      <label><span>Bitiş</span><input type="date" name="to" value="${esc(to)}" max="${esc(today)}" required></label>
      <button class="btn" type="submit">Uygula</button>
    </form>
  </nav>
  <p class="muted">${esc(rangeText)}, İstanbul saatiyle.${esc(startNote)}${to === today ? ' Bugünün sayıları sayfa açıldıkça güncellenir.' : ''}</p>
  <div class="stat-tiles">
    ${tile(sum('visitors'), one ? 'tekil cihaz' : 'cihaz-gün')}${tile(sum('views'), 'sayfa görüntüleme')}${tile(sum('app_visitors'), one ? 'uygulamadan açan cihaz' : 'uygulamadan, cihaz-gün')}${tile(sum('excluded'), 'sayılmayan (bot, test)')}
  </div>
  <div class="stat-charts">${charts}</div>
  ${hourNote}
  <div class="stat-grid">
    <div class="glass stat-box"><h2>Ülke</h2>${list(merge(days.map((d) => d.by_country)))}</div>
    <div class="glass stat-box"><h2>Cihaz</h2>${list(merge(days.map((d) => d.by_device)), (k) => DEV_TR[k] || k)}</div>
    <div class="glass stat-box"><h2>Dil</h2>${list(merge(days.map((d) => d.by_lang)), (k) => LANG_TR[k] || k)}</div>
    <div class="glass stat-box"><h2>En çok açılan sayfalar</h2>${list(obj(pages), (k) => k, 10)}</div>
    <div class="glass stat-box"><h2>Gelinen siteler</h2>${list(obj(refs), (k) => k, 10)}</div>
  </div>
  ${one ? '' : `<div class="glass stat-box"><h2>Günlük</h2>
    <table class="stat-table"><thead><tr><th>Gün</th><th>Tekil cihaz</th><th>Görüntüleme</th><th>Uygulama</th><th>Sayılmayan</th></tr></thead>
    <tbody>${days.slice().reverse().map((d) => `<tr><td>${esc(d.day)}</td><td>${fmtNum(d.visitors)}</td><td>${fmtNum(d.views)}</td><td>${fmtNum(d.app_visitors)}</td><td>${fmtNum(d.excluded)}</td></tr>`).join('')}</tbody></table>
  </div>`}
  <p class="muted small">Tekil cihaz, aynı gün içinde aynı ağ ve aynı tarayıcıdan gelen ziyaretleri bir sayar. Kimlik günlük değişen bir anahtarla üretilir, gün bitince silinir. Bu yüzden günler arası tekil kişi sayılamaz; birden çok gün seçildiğinde "cihaz-gün" günlük tekil cihazların toplamıdır, ülke, cihaz ve dil sayıları da öyle. Çerez yok, IP saklanmaz. Botlar, otomasyon tarayıcıları ve veri merkezi ağları sayılmaz.</p>
</section>`;
  return new Response(layout({ lang: 'tr', env, title: 'Ziyaretçi istatistikleri', path: '/stats', body, noindex: true }), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}
