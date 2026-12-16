import { T } from './i18n.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Very small, safe markdown: escape first, then allow a few constructs.
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener nofollow" target="_blank">$1</a>');
}
export function md(text) {
  const out = [];
  let list = null;
  const flush = () => { if (list) { out.push(`<${list.t}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.t}>`); list = null; } };
  for (const block of String(text || '').replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    for (const line of lines) {
      const ul = line.match(/^\s*[-*]\s+(.*)$/), ol = line.match(/^\s*\d+\.\s+(.*)$/);
      if (ul || ol) {
        const t = ul ? 'ul' : 'ol';
        if (!list || list.t !== t) { flush(); list = { t, items: [] }; }
        list.items.push((ul || ol)[1]);
      } else {
        flush();
        const h = line.match(/^(#{2,3})\s+(.*)$/);
        if (h) out.push(`<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`);
        else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
      }
    }
    flush();
  }
  return out.join('\n');
}

export const plain = (s) => String(s || '')
  .replace(/\(https?:[^)]+\)/g, '')
  .replace(/^\s*(?:[-*]|\d+\.)\s+/gm, '')
  .replace(/[`*#>\[\]]/g, '')
  .replace(/\s*\n+\s*/g, '. ')
  .replace(/([.!?:;])\.\s/g, '$1 ')
  .replace(/\s{2,}/g, ' ')
  .trim();

export function fmtDate(iso, lang) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });
}

const speaker = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>`;

export function ttsButton(lang, text, label, extraClass = '') {
  const t = T[lang];
  return `<button class="tts ${extraClass}" type="button" data-tts="${esc(text)}" data-lang="${lang === 'tr' ? 'tr-TR' : 'en-US'}" data-label="${esc(label)}" data-stop="${esc(t.stop)}" aria-label="${esc(label)}" hidden>${speaker}<span>${esc(label)}</span></button>`;
}

export function layout({ lang, title, description, path, body, env, canonical, altPath }) {
  const t = T[lang];
  const other = lang === 'tr' ? 'en' : 'tr';
  const site = env.SITE_NAME || 'AI Haber';
  const base = env.SITE_URL || '';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#0a0c11">
<title>${esc(title ? `${title} · ${site}` : `${site} · ${t.tagline}`)}</title>
<meta name="description" content="${esc(description || t.tagline)}">
<link rel="canonical" href="${esc(base + (canonical || path))}">
${altPath ? `<link rel="alternate" hreflang="${other}" href="${esc(base + altPath)}">` : ''}
<link rel="alternate" type="application/rss+xml" title="${esc(site)} (${lang})" href="/${lang}/rss.xml">
<meta property="og:title" content="${esc(title || site)}">
<meta property="og:description" content="${esc(description || t.tagline)}">
<meta property="og:type" content="website">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css?v=1">
<script src="/app.js?v=1" defer></script>
</head>
<body>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="/${lang}/"><span class="logo" aria-hidden="true"></span><span>${esc(site)}</span></a>
    <nav class="nav">
      <a href="/${lang}/${t.aboutSlug}">${esc(t.about)}</a>
      <a class="lang" href="${esc(altPath || `/${other}/`)}" hreflang="${other}">${esc(t.switchLang)}</a>
    </nav>
  </div>
</header>
<main class="wrap">
${body}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <span>${esc(site)} · ${esc(t.tagline)}</span>
    <span><a href="/${lang}/rss.xml">${esc(t.rss)}</a> · <a href="/${lang}/${t.aboutSlug}">${esc(t.about)}</a></span>
  </div>
</footer>
</body>
</html>`;
}

export function card(a, lang, featured = false) {
  const t = T[lang];
  const tagChips = (a.tags || []).slice(0, 3).map((g) => `<a class="chip" href="/${lang}/tag/${esc(g.slug)}">${esc(lang === 'tr' ? g.name_tr : g.name_en)}</a>`).join('');
  return `<article class="card${featured ? ' featured' : ''}">
  <a class="cover" href="/${lang}/a/${esc(a.slug)}" tabindex="-1" aria-hidden="true"><img src="/cover/${esc(a.id)}.svg" alt="" loading="${featured ? 'eager' : 'lazy'}" width="1200" height="630"></a>
  <div class="card-body">
    <div class="meta">
      ${a.kind === 'breaking' ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}
      ${a.is_development ? `<span class="badge dev">${esc(t.development)}</span>` : ''}
      <span class="org">${esc(a.organization)}</span><span class="dot">·</span><time datetime="${esc(a.published_at)}">${esc(fmtDate(a.published_at, lang))}</time>
    </div>
    <h2><a href="/${lang}/a/${esc(a.slug)}">${esc(a.title)}</a></h2>
    <p class="summary">${esc(a.summary)}</p>
    <div class="card-foot">
      <div class="chips">${tagChips}</div>
      ${ttsButton(lang, `${plain(a.title)}. ${plain(a.summary)}`, t.listen, 'small')}
    </div>
  </div>
</article>`;
}
