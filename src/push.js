// Web push through Firebase Cloud Messaging (project ainews-e2450).
// Readers turn notifications on in the settings sheet of the installed app (public/app.js + public/push.js).
// The page sends its FCM token and language to /api/push; the cron puts the token on the topic of its
// language and sends one notification per language topic, so a send never loops over readers.
// Sending needs the secret FCM_SA (the service account JSON, added by the owner with `wrangler secret put`);
// without it tokens are only stored and nothing is sent.
import { LANGS, SLUGS } from './i18n.js';

const PROJECT = 'ainews-e2450';
const TOPIC = (lang) => `news-${lang}`;
const MAX_ARTICLES_PER_DAY = 2;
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

async function send(env, lang, { title, body, url, tag }) {
  const at = await accessToken(env);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${at}`, 'content-type': 'application/json' },
    // Data only: sw.js shows the notification itself, in the reader's language, and opens url on tap.
    body: JSON.stringify({ message: { topic: TOPIC(lang), data: { title, body, url, tag }, webpush: { headers: { Urgency: 'normal', TTL: '43200' }, fcm_options: { link: url } } } }),
  });
  if (!r.ok) throw new Error(`send ${lang} ${r.status} ${(await r.text()).slice(0, 200)}`);
}

const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };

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
  // 2. The weekly digest, once, after the weekly routine publishes it.
  const wk = await env.DB.prepare(`SELECT d.id FROM weekly_digests d WHERE d.status = 'published'
    AND d.published_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-36 hours')
    AND NOT EXISTS (SELECT 1 FROM push_log l WHERE l.kind = 'weekly' AND l.ref = d.id) ORDER BY d.published_at DESC LIMIT 1`).first();
  if (wk) {
    const { results: tx } = await env.DB.prepare('SELECT lang, title, intro FROM weekly_digest_i18n WHERE digest_id = ?').bind(wk.id).all();
    await logged(env, 'weekly', wk.id, async () => {
      for (const t of tx) if (LANGS.includes(t.lang)) await send(env, t.lang, { title: clip(t.title, 80), body: clip(t.intro, 160), url: `${site}/${t.lang}/${SLUGS.weekly[t.lang]}/${wk.id}`, tag: `weekly-${wk.id}` });
    });
    return;
  }
  // 3. A newly featured story, at most MAX_ARTICLES_PER_DAY a day (Istanbul day), never older than 12 hours.
  const today = await env.DB.prepare(`SELECT COUNT(*) n FROM push_log WHERE kind = 'article' AND date(sent_at, '+3 hours') = date('now', '+3 hours')`).first();
  if ((today?.n || 0) >= MAX_ARTICLES_PER_DAY) return;
  const a = await env.DB.prepare(`SELECT a.id, a.slug FROM articles a WHERE a.status = 'published'
    AND a.featured_until IS NOT NULL AND a.featured_until > strftime('%Y-%m-%dT%H:%M:%SZ','now')
    AND a.created_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-12 hours') AND a.published_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-48 hours')
    AND NOT EXISTS (SELECT 1 FROM push_log l WHERE l.kind = 'article' AND l.ref = a.id)
    ORDER BY a.featured_rank DESC, a.published_at DESC LIMIT 1`).first();
  if (!a) return;
  const { results: tx } = await env.DB.prepare('SELECT lang, title, summary FROM article_i18n WHERE article_id = ?').bind(a.id).all();
  await logged(env, 'article', a.id, async () => {
    for (const t of tx) if (LANGS.includes(t.lang)) await send(env, t.lang, { title: clip(t.title, 80), body: clip(t.summary, 160), url: `${site}/${t.lang}/a/${a.slug}`, tag: `a-${a.id}` });
  });
}

async function logged(env, kind, ref, fn) {
  // Log first so a crash half-way can never send the same notification twice.
  await env.DB.prepare('INSERT OR IGNORE INTO push_log (kind, ref, status) VALUES (?, ?, ?)').bind(kind, ref, 'sending').run();
  let status = 'ok';
  try { await fn(); } catch (e) { status = `error: ${String(e.message || e).slice(0, 200)}`; console.error('push send', e); }
  await env.DB.prepare('UPDATE push_log SET status = ? WHERE kind = ? AND ref = ?').bind(status, kind, ref).run();
}
