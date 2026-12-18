// Web push through Firebase Cloud Messaging (project ainews-e2450).
// Readers turn notifications on in the settings sheet of the installed app (public/app.js + public/push.js).
// The page sends its FCM token and language to /api/push; the cron puts the token on the topic of its
// language and sends one notification per language topic, so a send never loops over readers.
// Sending needs the secret FCM_SA (the service account JSON, added by the owner with `wrangler secret put`);
// without it tokens are only stored and nothing is sent.
import { LANGS, SLUGS } from './i18n.js';

const PROJECT = 'ainews-e2450';
const TOPIC = (lang) => `news-${lang}`;
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const TOKEN_RE = /^[A-Za-z0-9_:\-]{20,400}$/;

export async function pushApi(request, env) {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'origin' }, 403);
  let b;
  try { b = JSON.parse(await request.text()); } catch (_) { return json({ error: 'bad json' }, 400); }
  const token = String(b.token || '');
  if (!TOKEN_RE.test(token)) return json({ error: 'token' }, 400);
  if (b.off) {
    await env.DB.prepare('DELETE FROM push_subs WHERE token = ?').bind(token).run();
    if (env.FCM_SA) { try { await topicEdit(env, 'batchRemove', [token], LANGS.map(TOPIC)); } catch (e) { console.error('push off', e); } }
    return json({ ok: true });
  }
  const lang = LANGS.includes(b.lang) ? b.lang : 'tr';
  await env.DB.prepare(`INSERT INTO push_subs (token, lang) VALUES (?, ?)
    ON CONFLICT(token) DO UPDATE SET lang = excluded.lang, topic_ok = CASE WHEN push_subs.lang = excluded.lang THEN push_subs.topic_ok ELSE 0 END,
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')`).bind(token, lang).run();
  return json({ ok: true, sending: !!env.FCM_SA });
}

// --- Google OAuth for the service account (RS256 JWT signed with WebCrypto) ---
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlStr = (s) => b64url(new TextEncoder().encode(s));
let cached = { token: '', exp: 0 };
async function accessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cached.token && cached.exp - 60 > now) return cached.token;
  const sa = JSON.parse(env.FCM_SA);
  const head = b64urlStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64urlStr(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claim}`));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${head}.${claim}.${b64url(sig)}` });
  if (!r.ok) throw new Error(`oauth ${r.status}`);
  const j = await r.json();
  cached = { token: j.access_token, exp: now + (j.expires_in || 3600) };
  return cached.token;
}

// Topic membership (Instance ID server API). One call per topic for up to 1000 tokens.
async function topicEdit(env, op, tokens, topics) {
  const at = await accessToken(env);
  for (const t of topics) {
    const r = await fetch(`https://iid.googleapis.com/iid/v1:${op}`, { method: 'POST', headers: { authorization: `Bearer ${at}`, access_token_auth: 'true', 'content-type': 'application/json' }, body: JSON.stringify({ to: `/topics/${t}`, registration_tokens: tokens }) });
    if (!r.ok) throw new Error(`${op} ${t} ${r.status}`);
  }
}

async function send(env, lang, { title, body, url, tag, kind = '' }) {
  const at = await accessToken(env);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${at}`, 'content-type': 'application/json' },
    // Data only: sw.js shows the notification itself, in the reader's language, and opens url on tap.
    body: JSON.stringify({ message: { topic: TOPIC(lang), data: { title, body, url, tag, kind, ts: new Date().toISOString() }, webpush: { headers: { Urgency: 'normal', TTL: '43200' }, fcm_options: { link: url } } } }),
  });
  if (!r.ok) throw new Error(`send ${lang} ${r.status} ${(await r.text()).slice(0, 200)}`);
}

const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };

// --- Which notification goes out, and when (rules in docs/PUSH.md, "Sending rules") ---
// Each language topic has its own clock: a send happens only between 09:00 and 21:30 in the
// zone most of its readers live in. Outside that window nothing is sent; what is due waits for
// the next window if it is still fresh. Topics cannot know each reader's own clock.
const ZONE = { tr: 'Europe/Istanbul', en: 'Europe/London', de: 'Europe/Berlin' };
const WINDOW = [9 * 60, 21 * 60 + 30]; // minutes after local midnight: from 09:00 up to 21:30
const MAX_PER_DAY = 2; // every kind together (daily summary, alert, weekly digest), per local day
const DAILY_MIN_ITEMS = 3; // a summary with fewer items is a quiet day: no notification
const FRESH_H = { daily: 16, alert: 12, weekly: 36 };

const localParts = (zone, ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
};
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString().slice(0, 19) + 'Z';

// What one language topic gets on this run, if anything. Pure, so it can be tested on its own.
// sent: rows of push_log from the last 30 hours for this language ({kind, sent_at}).
// due: { daily, alert, weekly } candidates (or null) that are fresh and not sent yet in this language.
export function pick({ lang, now = Date.now(), sent, due }) {
  const { day, min } = localParts(ZONE[lang], now);
  if (min < WINDOW[0] || min >= WINDOW[1]) return null;
  const today = sent.filter((r) => localParts(ZONE[lang], Date.parse(r.sent_at)).day === day);
  if (today.length >= MAX_PER_DAY) return null;
  if (due.daily) return 'daily';
  // One slot a day stays free for the daily summary until it has gone out, so at most one
  // alert or weekly digest goes out on a normal day.
  const dailyDone = today.some((r) => r.kind === 'daily');
  if (today.length + (dailyDone ? 0 : 1) >= MAX_PER_DAY) return null;
  if (due.alert) return 'alert';
  if (due.weekly) return 'weekly';
  return null;
}

// Called from the cron. Cheap when there is nothing to do.
export async function runPush(env) {
  if (!env.FCM_SA) return;
  const site = env.SITE_URL || 'https://ai.senel.tr';
  // 1. New or moved tokens onto their language topic (and off the others).
  const { results: pending } = await env.DB.prepare('SELECT token, lang FROM push_subs WHERE topic_ok = 0 LIMIT 200').all();
  for (const lang of LANGS) {
    const toks = pending.filter((p) => p.lang === lang).map((p) => p.token);
    if (!toks.length) continue;
    try {
      await topicEdit(env, 'batchRemove', toks, LANGS.filter((l) => l !== lang).map(TOPIC));
      await topicEdit(env, 'batchAdd', toks, [TOPIC(lang)]);
      await env.DB.batch(toks.map((t) => env.DB.prepare('UPDATE push_subs SET topic_ok = 1 WHERE token = ? AND lang = ?').bind(t, lang)));
    } catch (e) { console.error('push topics', e); }
  }
  // 2. Nothing to do outside every language's window: no further queries.
  const now = Date.now();
  const open = LANGS.filter((l) => { const m = localParts(ZONE[l], now).min; return m >= WINDOW[0] && m < WINDOW[1]; });
  if (!open.length) return;

  // push_log.ref is '<lang>:<id>' from 2026-12-18 on; older rows (no prefix) count for every language.
  // Skipped rows and failed sends reached nobody, so they do not count toward the limit.
  const { results: log } = await env.DB.prepare("SELECT kind, ref, sent_at FROM push_log WHERE sent_at >= ? AND kind NOT LIKE '%-skip' AND (status = 'ok' OR status = 'sending')").bind(ago(30)).all();
  const sentRefs = new Set((await env.DB.prepare('SELECT kind, ref FROM push_log WHERE sent_at >= ?').bind(ago(48)).all()).results.map((r) => `${r.kind}|${r.ref}`));
  const isSent = (kind, lang, id) => sentRefs.has(`${kind}|${lang}:${id}`) || sentRefs.has(`${kind}|${id}`) || (kind === 'alert' && sentRefs.has(`article|${id}`));

  // Candidates, newest first. Text comes per language below.
  const daily = (await env.DB.prepare(`SELECT d.id FROM daily_digests d WHERE d.status = 'published' AND d.published_at >= ?
    AND COALESCE(d.push, CASE WHEN (SELECT COUNT(*) FROM daily_digest_items i WHERE i.digest_id = d.id) >= ? THEN 1 ELSE 0 END) = 1
    ORDER BY d.id DESC LIMIT 2`).bind(ago(FRESH_H.daily), DAILY_MIN_ITEMS).all()).results;
  const alerts = (await env.DB.prepare(`SELECT a.id, a.slug FROM articles a WHERE a.status = 'published' AND a.push_alert = 1
    AND a.created_at >= ? AND a.published_at >= ? ORDER BY a.created_at DESC LIMIT 3`).bind(ago(FRESH_H.alert), ago(48)).all()).results;
  const weekly = (await env.DB.prepare(`SELECT d.id FROM weekly_digests d WHERE d.status = 'published' AND d.published_at >= ?
    ORDER BY d.published_at DESC LIMIT 1`).bind(ago(FRESH_H.weekly)).all()).results;

  for (const lang of open) {
    const mine = log.filter((r) => !/^[a-z]{2}:/.test(r.ref) || r.ref.startsWith(`${lang}:`));
    const due = {
      daily: daily.find((d) => !isSent('daily', lang, d.id)) || null,
      alert: alerts.find((a) => !isSent('alert', lang, a.id)) || null,
      weekly: weekly.find((w) => !isSent('weekly', lang, w.id)) || null,
    };
    const kind = pick({ lang, now, sent: mine, due });
    if (!kind) continue;
    const item = due[kind];
    let msg = null;
    if (kind === 'daily') {
      const t = await env.DB.prepare('SELECT title, intro FROM daily_digest_i18n WHERE digest_id = ? AND lang = ?').bind(item.id, lang).first();
      if (t) msg = { title: clip(t.title, 80), body: clip(t.intro, 160), url: `${site}/${lang}/${SLUGS.daily[lang]}/${item.id}`, tag: `daily-${item.id}` };
    } else if (kind === 'alert') {
      const t = await env.DB.prepare('SELECT title, summary FROM article_i18n WHERE article_id = ? AND lang = ?').bind(item.id, lang).first();
      if (t) msg = { title: clip(t.title, 80), body: clip(t.summary, 160), url: `${site}/${lang}/a/${item.slug}`, tag: `a-${item.id}` };
    } else {
      const t = await env.DB.prepare('SELECT title, intro FROM weekly_digest_i18n WHERE digest_id = ? AND lang = ?').bind(item.id, lang).first();
      if (t) msg = { title: clip(t.title, 80), body: clip(t.intro, 160), url: `${site}/${lang}/${SLUGS.weekly[lang]}/${item.id}`, tag: `weekly-${item.id}` };
    }
    // No text in this language: log it as skipped so the slot is not taken and it is not tried again.
    if (!msg) { await env.DB.prepare('INSERT OR IGNORE INTO push_log (kind, ref, status) VALUES (?, ?, ?)').bind(`${kind}-skip`, `${lang}:${item.id}`, 'no text').run(); continue; }
    await logged(env, kind, `${lang}:${item.id}`, () => send(env, lang, { ...msg, kind }));
  }
}

async function logged(env, kind, ref, fn) {
  // Log first so a crash half-way can never send the same notification twice.
  await env.DB.prepare('INSERT OR IGNORE INTO push_log (kind, ref, status) VALUES (?, ?, ?)').bind(kind, ref, 'sending').run();
  let status = 'ok';
  try { await fn(); } catch (e) { status = `error: ${String(e.message || e).slice(0, 200)}`; console.error('push send', e); }
  await env.DB.prepare('UPDATE push_log SET status = ? WHERE kind = ? AND ref = ?').bind(status, kind, ref).run();
}
