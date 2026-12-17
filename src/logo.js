// Company/lab icons for org tags (see migrations/0009_org_sites.sql). The icon is the one the company's
// own site publishes for itself (declared touch icon or favicon), fetched server-side so readers never
// contact third parties, served unchanged and cached at the edge. Raster only: an SVG from another site
// is never served from this origin. Any failure gives 404 and pages keep the lettered badge.
const OK_TYPES = /^image\/(png|x-icon|vnd\.microsoft\.icon|webp|jpeg|gif)\b/;
const MAX_BYTES = 150 * 1024;
const HOST_RE = /^[a-z0-9.-]{3,80}$/;
const UA = 'Mozilla/5.0 (compatible; AI-Haber-icon/1.0; +https://ai.senel.tr/tr/hakkinda)';
const WEEK = 7 * 86400;

function declaredIcons(html, base) {
  const out = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    const rel = (tag.match(/\brel\s*=\s*["']?([^"'>]+)/i) || [])[1]?.toLowerCase() || '';
    if (!/\bicon\b|apple-touch-icon/.test(rel) || /mask-icon/.test(rel)) continue;
    const href = (tag.match(/\bhref\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    if (!href) continue;
    const type = (tag.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || '';
    const sizes = (tag.match(/\bsizes\s*=\s*["']?([^"'>]+)/i) || [])[1] || '';
    let u;
    try { u = new URL(href.replace(/&amp;/g, '&'), base); } catch (_) { continue; }
    if (u.protocol !== 'https:' || /svg/i.test(type) || /\.svg(\?|$)/i.test(u.pathname)) continue;
    const px = Math.max(0, ...sizes.split(/\s+/).map((s) => parseInt(s, 10) || 0));
    out.push({ url: u.toString(), score: (rel.includes('apple-touch-icon') ? 1000 : 0) + Math.min(px, 512) });
  }
  return out.sort((a, b) => b.score - a.score).map((x) => x.url);
}

async function getImage(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'image/png,image/webp,image/*;q=0.8' }, redirect: 'follow', cf: { cacheTtl: WEEK } });
  if (!res.ok) return null;
  const type = (res.headers.get('content-type') || '').toLowerCase();
  if (!OK_TYPES.test(type)) return null;
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 64 || buf.byteLength > MAX_BYTES) return null;
  return { buf, type: type.split(';')[0] };
}

// Only the start of the page, up to </head>: icons are declared there, and reading or scanning a whole
// home page (some are several hundred KB) would blow the free plan's CPU limit for one request.
async function headOf(res, limit = 64 * 1024) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let html = '';
  while (html.length < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    html += dec.decode(value, { stream: true });
    if (/<\/head>/i.test(html.slice(-2000 - value.length))) break;
  }
  reader.cancel().catch(() => {});
  const end = html.search(/<\/head>/i);
  return end > 0 ? html.slice(0, end) : html.slice(0, limit);
}

async function findIcon(site) {
  const base = `https://${site}/`;
  const tried = new Set();
  let candidates = [];
  try {
    const res = await fetch(base, { headers: { 'user-agent': UA, accept: 'text/html' }, redirect: 'follow', cf: { cacheTtl: 86400 } });
    if (res.ok && (res.headers.get('content-type') || '').includes('html')) {
      candidates = declaredIcons(await headOf(res), res.url || base);
    }
  } catch (_) { /* fall through to the usual paths */ }
  candidates = [...candidates.slice(0, 4), `${base}apple-touch-icon.png`, `${base}favicon.ico`, `${base}favicon.png`];
  for (const url of candidates) {
    if (tried.has(url)) continue;
    tried.add(url);
    try { const img = await getImage(url); if (img) return img; } catch (_) { /* next */ }
  }
  return null;
}

export async function orgLogo(env, ctx, slug) {
  const row = await env.DB.prepare("SELECT site FROM tags WHERE slug = ?1 AND kind = 'org'").bind(slug).first();
  const site = String(row?.site || '').toLowerCase();
  const miss = (age) => new Response('Not found', { status: 404, headers: { 'cache-control': `public, max-age=${age}`, 'x-content-type-options': 'nosniff' } });
  if (!HOST_RE.test(site)) return miss(3600);
  // Own cache entry, independent of the deploy version, so a deploy does not refetch every icon.
  const key = new Request(`https://logo-cache.invalid/v2/${slug}/${site}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return new Response(hit.body, hit);
  const img = await findIcon(site);
  const res = img
    ? new Response(img.buf, { headers: { 'content-type': img.type, 'cache-control': `public, max-age=${WEEK}`, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } })
    : miss(6 * 3600);
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
