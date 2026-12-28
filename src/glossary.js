// Glossary: short explanations of technical terms, written by us in tr/en/de (tables glossary, glossary_i18n).
// Article pages link the first mention of each known term; a tap opens the explanation (public/app.js), and without
// JavaScript the link goes to the glossary page. New terms are added as rows (see docs/EDITORIAL.md), no code change.
import { SLUGS, LANG_META } from './i18n.js';
import { esc } from './render.js';
import { snap } from './snap.js';

const CACHE_MS = 10 * 60e3;
const cache = {};

const L = {
  tr: { title: 'Terimler', intro: 'Haberlerde geçen teknik terimlerin kısa açıklamaları. Haber metinlerinde altı noktalı çizili bir terime dokunduğunuzda bu açıklama açılır.' },
  en: { title: 'Glossary', intro: 'Short explanations of technical terms used in our stories. In a story, tap a term with a dotted underline to see its explanation.' },
  de: { title: 'Glossar', intro: 'Kurze Erklärungen der Fachbegriffe in unseren Meldungen. In einem Artikel öffnet ein Tipp auf einen gepunktet unterstrichenen Begriff die Erklärung.' },
};

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function aliasRe(alias) {
  const a = alias.trim();
  if (!a) return null;
  const star = a.endsWith('*');
  const core = star ? a.slice(0, -1) : a;
  const caseSensitive = /[A-Z]/.test(core) && core === core.toUpperCase();
  const body = escRe(core).replace(/ /g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}${star ? '[\\p{L}\\p{M}]*' : ''}(?![\\p{L}\\p{N}])`, caseSensitive ? 'u' : 'iu');
}

export async function loadTerms(env, lang) {
  const c = cache[lang];
  if (c && Date.now() - c.at < CACHE_MS) return c.terms;
  // One site_cache row instead of reading every term on each uncached article (src/snap.js).
  const results = await snap(env, `terms:${lang}`, 6 * 3600e3, async () => (await env.DB.prepare('SELECT term_id id, name, match, short FROM glossary_i18n WHERE lang = ?1').bind(lang).all()).results);
  const terms = results.map((r) => ({ ...r, res: String(r.match || '').split('|').map(aliasRe).filter(Boolean) })).filter((t) => t.res.length);
  cache[lang] = { at: Date.now(), terms };
  return terms;
}

const SKIP = new Set(['a', 'code', 'pre', 'h1', 'h2', 'h3', 'h4', 'figcaption', 'button', 'script', 'style', 'kbd']);

// Links the first mention of each term in rendered article HTML. Only text outside links, code and headings is touched.
export function linkTerms(html, terms, lang, max = 12) {
  if (!terms.length) return html;
  const href = `/${lang}/${SLUGS.glossary[lang]}`;
  const used = new Set();
  const parts = String(html).split(/(<[^>]+>)/);
  let skip = 0;
  for (let i = 0; i < parts.length && used.size < max; i++) {
    const p = parts[i];
    if (p.startsWith('<')) {
      const m = p.match(/^<(\/?)([a-zA-Z0-9]+)/);
      if (m && SKIP.has(m[2].toLowerCase()) && !p.endsWith('/>')) skip = m[1] ? Math.max(0, skip - 1) : skip + 1;
      continue;
    }
    if (skip || !p.trim()) continue;
    const hits = [];
    for (const t of terms) {
      if (used.has(t.id)) continue;
      let best = null;
      for (const re of t.res) { const m = re.exec(p); if (m && (!best || m.index < best.index)) best = { index: m.index, len: m[0].length }; }
      if (best) hits.push({ ...best, t });
    }
    if (!hits.length) continue;
    hits.sort((a, b) => a.index - b.index || b.len - a.len);
    let out = '', pos = 0;
    for (const h of hits) {
      if (h.index < pos || used.size >= max) continue;
      used.add(h.t.id);
      out += p.slice(pos, h.index) + `<a class="term" href="${href}#${esc(h.t.id)}" data-term-name="${esc(h.t.name)}" data-term-def="${esc(h.t.short)}">${p.slice(h.index, h.index + h.len)}</a>`;
      pos = h.index + h.len;
    }
    parts[i] = out + p.slice(pos);
  }
  return parts.join('');
}

export async function glossaryPage(env, lang) {
  const l = L[lang] || L.en;
  const { results } = await env.DB.prepare('SELECT term_id id, name, short FROM glossary_i18n WHERE lang = ?1').bind(lang).all();
  const coll = new Intl.Collator(LANG_META[lang].locale, { sensitivity: 'base' });
  results.sort((a, b) => coll.compare(a.name, b.name));
  const body = `<article class="story">
  <h1>${esc(l.title)}</h1>
  <p class="lead">${esc(l.intro)}</p>
  <dl class="glossary">${results.map((r) => `<div id="${esc(r.id)}"><dt>${esc(r.name)}</dt><dd>${esc(r.short)}</dd></div>`).join('')}</dl>
</article>`;
  return { title: l.title, description: l.intro, body };
}
