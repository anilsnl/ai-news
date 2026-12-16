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
const list = (o, name = (k) => k, max = 8) => {
  const rows = Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, max);
  return rows.length ? `<ul class="stat-list">${rows.map(([k, n]) => `<li><span>${esc(name(k))}</span><b>${n}</b></li>`).join('')}</ul>` : '<p class="muted">Henüz veri yok.</p>';
};

// Owner page, not linked from the site and kept out of search engines. Only totals, never a visitor.
export async function statsPage(env) {
  const today = istDay();
  const since = istDay(Date.now() - 29 * DAY_MS);
  const [live, past, pages, refs] = await Promise.all([
    liveDay(env, today),
    env.DB.prepare('SELECT day, visitors, views, app_visitors, excluded FROM stat_day WHERE day >= ?1 ORDER BY day DESC').bind(since).all(),
    env.DB.prepare('SELECT path AS k, views AS n FROM stat_page WHERE day = ?1 ORDER BY views DESC LIMIT 10').bind(today).all(),
    env.DB.prepare('SELECT host AS k, sum(visits) AS n FROM stat_ref WHERE day >= ?1 GROUP BY host ORDER BY n DESC LIMIT 10').bind(since).all(),
  ]);
  const days = [live, ...past.results];
  const sum = (k, n) => days.slice(0, n).reduce((a, d) => a + (d[k] || 0), 0);
  const obj = (r) => Object.fromEntries(r.results.map((x) => [x.k, x.n]));
  const tile = (n, label) => `<div class="stat-tile glass"><b>${n}</b><span>${label}</span></div>`;
  const body = `<section class="stat-page">
  <h1>Ziyaretçi istatistikleri</h1>
  <p class="muted">Bugün (${esc(today)}, İstanbul saatiyle), sayfa açıldıkça güncellenir.</p>
  <div class="stat-tiles">
    ${tile(live.visitors, 'tekil cihaz')}${tile(live.views, 'sayfa görüntüleme')}${tile(live.app_visitors, 'uygulamadan açan cihaz')}${tile(live.excluded, 'sayılmayan (bot, test)')}
  </div>
  <div class="stat-tiles">
    ${tile(sum('visitors', 7), 'son 7 gün, cihaz-gün')}${tile(sum('views', 7), 'son 7 gün, görüntüleme')}${tile(sum('visitors', 30), 'son 30 gün, cihaz-gün')}
  </div>
  <div class="stat-grid">
    <div class="glass stat-box"><h2>Ülke (bugün)</h2>${list(live.by_country)}</div>
    <div class="glass stat-box"><h2>Cihaz (bugün)</h2>${list(live.by_device, (k) => DEV_TR[k] || k)}</div>
    <div class="glass stat-box"><h2>Dil (bugün)</h2>${list(live.by_lang, (k) => LANG_TR[k] || k)}</div>
    <div class="glass stat-box"><h2>En çok açılan sayfalar (bugün)</h2>${list(obj(pages), (k) => k, 10)}</div>
    <div class="glass stat-box"><h2>Gelinen siteler (30 gün)</h2>${list(obj(refs), (k) => k, 10)}</div>
  </div>
  <div class="glass stat-box"><h2>Günlük</h2>
    <table class="stat-table"><thead><tr><th>Gün</th><th>Tekil cihaz</th><th>Görüntüleme</th><th>Uygulama</th><th>Sayılmayan</th></tr></thead>
    <tbody>${days.map((d) => `<tr><td>${esc(d.day)}</td><td>${d.visitors}</td><td>${d.views}</td><td>${d.app_visitors}</td><td>${d.excluded}</td></tr>`).join('')}</tbody></table>
  </div>
  <p class="muted small">Tekil cihaz, aynı gün içinde aynı ağ ve aynı tarayıcıdan gelen ziyaretleri bir sayar. Kimlik günlük değişen bir anahtarla üretilir, gün bitince silinir. Bu yüzden günler arası tekil kişi sayılamaz; "cihaz-gün" günlük tekil cihazların toplamıdır. Çerez yok, IP saklanmaz. Botlar, otomasyon tarayıcıları ve veri merkezi ağları sayılmaz.</p>
</section>`;
  const res = new Response(layout({ lang: 'tr', env, title: 'Ziyaretçi istatistikleri', path: '/stats', body, noindex: true }), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
  return res;
}
