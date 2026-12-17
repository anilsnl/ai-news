import { splashLinks } from './splash.js';
import { T, LANGS, LANG_META, SLUGS, tagName } from './i18n.js';
const SPLASH_LINKS = splashLinks();
// Shown by the installed app until styles.css arrives (styles.css hides it), so a cold start never sits on a
// blank screen. Its CSS is inline, allowed by its sha256 in the CSP style-src (worker.js); change one, recompute the other.
export const BOOT_CSS = 'html,body{background:#0a0c11}#boot{display:none}@media (display-mode:standalone){#boot{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:#0a0c11;color:#eef1fa;font:600 30px/1 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;letter-spacing:-.01em}#boot svg{width:132px;height:132px}}';
const BOOT_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs><linearGradient id="bootg" x1="10" y1="54" x2="54" y2="10" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9a86ff"/><stop offset=".5" stop-color="#5aa8ff"/><stop offset="1" stop-color="#3de0d0"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="#0d1020"/><rect x=".75" y=".75" width="62.5" height="62.5" rx="14.3" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.5"/><path d="M25 25Q27.4 36.6 39 39Q27.4 41.4 25 53Q22.6 41.4 11 39Q22.6 36.6 25 25Z" fill="url(#bootg)"/><path d="M28.47 19.3A20 20 0 0 1 44.7 42.47M29.86 11.43A28 28 0 0 1 52.57 43.86" fill="none" stroke="url(#bootg)" stroke-width="4.6" stroke-linecap="round"/></svg>';

// Per-language field of a row, e.g. pick(img, 'alt', 'de') reads alt_de and falls back to alt_en.
const pick = (row, field, lang) => row[`${field}_${lang}`] || row[`${field}_en`] || row[`${field}_tr`] || '';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Very small, safe markdown: escape first, then allow a few constructs.
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener nofollow" target="_blank">$1</a>');
}
// A figure is placed in an article body as a line of its own: [[fig:1]] (see docs/EDITORIAL.md).
const FIG_LINE = /^\s*\[\[fig:(\d+)\]\]\s*$/;

export function figure(img, lang) {
  const t = T[lang];
  const alt = pick(img, 'alt', lang);
  const cap = pick(img, 'caption', lang);
  return `<figure class="fig">
  <img src="/media/${esc(img.media_id)}" alt="${esc(alt)}" width="${Number(img.width) || 1200}" height="${Number(img.height) || 675}" loading="lazy" decoding="async">
  <figcaption><span class="fig-cap">${esc(cap)}</span>
    <span class="fig-credit">${esc(t.imageCredit)}: <span lang="en">${esc(img.credit)}</span> · <a href="${esc(img.license_url)}" rel="noopener license" target="_blank">${esc(img.license)}</a> · <a href="${esc(img.source_url)}" rel="noopener" target="_blank">${esc(t.imageSource)}</a></span>
  </figcaption>
</figure>`;
}

export function md(text, figs = null, lang = 'tr') {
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
        const fm = line.match(FIG_LINE);
        if (fm) {
          const img = figs && figs.get(Number(fm[1]));
          if (img) out.push(figure(img, lang));
          continue;
        }
        const h = line.match(/^(#{2,3})\s+(.*)$/);
        if (h) {
          const kind = h[1].length === 2 ? sectionKind(h[2]) : null;
          if (kind) { out.push({ open: kind }); out.push(`<h2 class="sec-h">${inline(h[2])}</h2>`); }
          else { if (h[1].length === 2) out.push({ close: true }); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); }
        }
        else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
      }
    }
    flush();
  }
  // Wrap the "In depth" and "For developers" parts in their own panels, up to the next plain H2.
  const html = [];
  let open = false;
  for (const x of out) {
    if (typeof x === 'string') { html.push(x); continue; }
    if (open) { html.push('</section>'); open = false; }
    if (x.open) { html.push(`<section class="sec sec-${x.open}">`); open = true; }
  }
  if (open) html.push('</section>');
  return html.join('\n');
}

// Fixed section headings written by the editorial routine (docs/EDITORIAL.md), in tr/en/de.
const SECTION_HEADINGS = {
  deep: ['derinlemesine', 'in depth', 'im detail'],
  dev: ['yazılımcılar için ne anlama geliyor', 'what this means for developers', 'was das für entwickler bedeutet'],
};
function sectionKind(text) {
  const k = String(text).trim().replace(/[:.]$/, '').toLocaleLowerCase('tr');
  const k2 = String(text).trim().replace(/[:.]$/, '').toLowerCase();
  for (const [kind, list] of Object.entries(SECTION_HEADINGS)) if (list.includes(k) || list.includes(k2)) return kind;
  return null;
}

// Text for read-aloud: figures are read as "Image: <alt>. <caption>." in the page language.
export function speakable(text, figs, lang) {
  const t = T[lang];
  const withFigs = String(text || '').split('\n').map((line) => {
    const fm = line.match(FIG_LINE);
    if (!fm) return line;
    const img = figs && figs.get(Number(fm[1]));
    if (!img) return '';
    const alt = pick(img, 'alt', lang);
    const cap = pick(img, 'caption', lang);
    return `${t.imageSpoken}: ${alt}. ${cap}`;
  }).join('\n');
  return plain(withFigs);
}

// Read-aloud text split into sections for the player's "previous/next section" buttons.
// Sections are separated by a blank line: title and summary first, then each "## " part of the body.
// A body without such headings is split by paragraph instead.
export function speakSections(title, summary, body, figs, lang) {
  const head = `${plain(title)}. ${plain(summary)}`;
  const secs = [];
  let cur = [];
  for (const line of String(body || '').replace(/\r/g, '').split('\n')) {
    const h = line.match(/^##\s+(.*)$/);
    if (h) { if (cur.length) secs.push(cur); cur = [`${h[1].replace(/[:.]\s*$/, '')}.`]; } else cur.push(line);
  }
  if (cur.length) secs.push(cur);
  let parts = secs.map((x) => speakable(x.join('\n'), figs, lang)).filter((x) => x.replace(/[.\s]/g, ''));
  if (parts.length < 2) parts = String(body || '').replace(/\r/g, '').split(/\n{2,}/).map((x) => speakable(x, figs, lang)).filter((x) => x.replace(/[.\s]/g, ''));
  return [head, ...parts].join('\n\n');
}

export const plain = (s) => String(s || '')
  .replace(/\[\[fig:\d+\]\]/g, '')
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
  return d.toLocaleDateString((LANG_META[lang] || LANG_META.en).locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });
}

const speaker = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>`;

export function ttsButton(lang, text, label, extraClass = '') {
  const t = T[lang];
  return `<button class="tts ${extraClass}" type="button" data-tts="${esc(text)}" data-lang="${(LANG_META[lang] || LANG_META.en).voice}" data-label="${esc(label)}" data-stop="${esc(t.stop)}" aria-label="${esc(label)}" hidden>${speaker}<span>${esc(label)}</span></button>`;
}

export const STAR = '<svg class="star" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" fill-opacity="0" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>';

// Star button for favorites. Hidden until app.js runs; the data it stores is only what a card needs.
export function favButton(a, lang, extraClass = '') {
  const t = T[lang];
  const data = { id: a.id, slug: a.slug, lang, title: a.title, summary: a.summary, org: orgText(a.organization, lang), date: a.published_at };
  return `<button class="fav-btn ${extraClass}" type="button" data-fav="${esc(JSON.stringify(data))}" aria-pressed="false" aria-label="${esc(t.favAdd)}" title="${esc(t.favAdd)}" hidden>${STAR}${extraClass.includes('small') ? '' : `<span>${esc(t.favAdd)}</span>`}</button>`;
}

// Small original flag drawings for the language switcher (always shown next to the language name).
const FLAGS = {
  tr: '<svg class="flag" viewBox="0 0 30 20" width="20" height="14" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#e30a17"/><circle cx="11.2" cy="10" r="5" fill="#fff"/><circle cx="12.5" cy="10" r="4" fill="#e30a17"/><polygon fill="#fff" points="14.60,10.00 16.33,9.44 16.33,7.62 17.40,9.09 19.12,8.53 18.05,10.00 19.12,11.47 17.40,10.91 16.33,12.38 16.33,10.56"/></svg>',
  gb: '<svg class="flag" viewBox="0 0 60 40" width="20" height="14" aria-hidden="true" focusable="false"><rect width="60" height="40" fill="#012169"/><path d="M0,0 60,40M60,0 0,40" stroke="#fff" stroke-width="8"/><path d="M0,0 60,40M60,0 0,40" stroke="#c8102e" stroke-width="3"/><path d="M30,0v40M0,20h60" stroke="#fff" stroke-width="12"/><path d="M30,0v40M0,20h60" stroke="#c8102e" stroke-width="7"/></svg>',
  de: '<svg class="flag" viewBox="0 0 5 3" width="20" height="14" aria-hidden="true" focusable="false"><rect width="5" height="1" fill="#000"/><rect y="1" width="5" height="1" fill="#dd0000"/><rect y="2" width="5" height="1" fill="#ffce00"/></svg>',
};
// The organization line is written once for all languages; keep a trailing "and others" in the reader's language.
const OTHERS_WORD = { tr: 've diğerleri', en: 'and others', de: 'und weitere' };
export const orgText = (o, lang) => String(o || '').replace(/\s*(ve diğerleri|and others|und weitere)\s*$/i, () => ` ${OTHERS_WORD[lang] || OTHERS_WORD.en}`);

export const flag = (lang) => FLAGS[(LANG_META[lang] || {}).flag] || '';

const icon = {
  pause: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect fill="currentColor" x="6" y="6" width="12" height="12" rx="2"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  link: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 6l12 12M18 6 6 18"/></svg>',
  news: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M4 5.5A1.5 1.5 0 0 1 5.5 4h10A1.5 1.5 0 0 1 17 5.5V18a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2zM17 9h2.5a.5.5 0 0 1 .5.5V18a2 2 0 0 1-2 2"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M7.5 8.5h6M7.5 12h6M7.5 15.5h4"/></svg>',
  code: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/></svg>',
  chart: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M4 20h16"/><rect x="5.5" y="11" width="3.4" height="6.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="10.3" y="5" width="3.4" height="12.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="15.1" y="8.5" width="3.4" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
  search24: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20"/></svg>',
  install: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 4v10M7.5 10 12 14.5 16.5 10M5 18.5h14"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M15 5l-7 7 7 7"/></svg>',
  plusbox: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="1.9"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M12 8.5v7M8.5 12h7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M10.3 3.2h3.4l.5 2.4 1.6.9 2.3-.8 1.7 2.9-1.8 1.6v1.6l1.8 1.6-1.7 2.9-2.3-.8-1.6.9-.5 2.4h-3.4l-.5-2.4-1.6-.9-2.3.8-1.7-2.9 1.8-1.6v-1.6L4.2 8.6l1.7-2.9 2.3.8 1.6-.9z"/><circle cx="12" cy="12" r="2.9" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
  star24: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>',
  back10: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4.6 9.2A8 8 0 1 1 4 12M4.2 4.6v4.8H9"/><text x="12.6" y="15.4" text-anchor="middle" font-size="7.6" font-weight="700" fill="currentColor" font-family="system-ui,-apple-system,sans-serif">10</text></svg>',
  fwd10: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M19.4 9.2A8 8 0 1 0 20 12M19.8 4.6v4.8H15"/><text x="11.4" y="15.4" text-anchor="middle" font-size="7.6" font-weight="700" fill="currentColor" font-family="system-ui,-apple-system,sans-serif">10</text></svg>',
  prevSec: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6 5h2.2v14H6zM19 5.6v12.8L9.4 12z"/></svg>',
  nextSec: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M15.8 5H18v14h-2.2zM5 5.6v12.8L14.6 12z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><circle cx="12" cy="5.5" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="18.5" r="1.8" fill="currentColor"/></svg>',
};

// The brand mark: a spark (AI) sending out signal arcs (news). Same drawing as /favicon.svg.
const LOGO = `<svg class="logo" viewBox="0 0 64 64" width="30" height="30" aria-hidden="true" focusable="false"><rect width="64" height="64" rx="15" fill="#0d1020"/><rect x=".75" y=".75" width="62.5" height="62.5" rx="14.3" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/><defs><linearGradient id="lg" x1="10" y1="54" x2="54" y2="10" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9a86ff"/><stop offset=".5" stop-color="#5aa8ff"/><stop offset="1" stop-color="#3de0d0"/></linearGradient></defs><path d="M25 25Q27.4 36.6 39 39Q27.4 41.4 25 53Q22.6 41.4 11 39Q22.6 36.6 25 25Z" fill="url(#lg)"/><path d="M28.47 19.3A20 20 0 0 1 44.7 42.47M29.86 11.43A28 28 0 0 1 52.57 43.86" fill="none" stroke="url(#lg)" stroke-width="4.6" stroke-linecap="round"/></svg>`;

// Share glyphs: simple monochrome marks drawn for this site (no third-party logo files).
const SG = (inner) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">${inner}</svg>`;
const SHARE_GLYPHS = {
  native: SG('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
  copy: SG('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  done: SG('<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/>'),
  x: SG('<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M5 4.5l14 15M19 4.5 5 19.5"/>'),
  linkedin: SG('<rect x="3.5" y="3.5" width="17" height="17" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M8 10.5v6M8 7.6v.1M11.5 16.5v-6M11.5 13c0-1.7 1-2.6 2.3-2.6s2.2.9 2.2 2.6v3.5"/>'),
  whatsapp: SG('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5z"/><path fill="currentColor" d="M9.2 7.8c.3 0 .5 0 .7.5l.8 1.8c.1.3 0 .5-.1.7l-.6.7c.6 1.2 1.6 2.2 2.8 2.8l.7-.6c.2-.2.4-.2.7-.1l1.8.8c.4.2.5.4.5.7 0 1-1 2-2.2 2-3.4-.2-7-3.8-7.1-7.1 0-1.2 1-2.2 1.8-2.2z"/>'),
  telegram: SG('<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M20.5 4.5 3.5 11.2l5.3 2 2 5.8 3-3.4 4.6 3.4zM8.8 13.2l11.7-8.7-8.2 10.2"/>'),
  email: SG('<rect x="3.5" y="5.5" width="17" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M4.5 7.5l7.5 5.5 7.5-5.5"/>'),
};

/**
 * Share block: one row of round icon buttons. Each has its accessible name in a visually hidden span and a
 * small tooltip on hover/focus. The system share sheet and copy-link need JavaScript and appear only where
 * the browser supports them (app.js); the plain links work everywhere. No third-party scripts or tracking.
 */
export function shareBlock(lang, url, title) {
  const t = T[lang];
  const u = encodeURIComponent(url);
  const tt = encodeURIComponent(title);
  const ext = (key, label, href) => `<a class="sh-btn" href="${esc(href)}" target="_blank" rel="noopener noreferrer" >${SHARE_GLYPHS[key]}<span class="sh-tip" aria-hidden="true">${esc(label)}</span><span class="sr-only">${esc(label)} (${esc(t.newTab)})</span></a>`;
  return `<section class="share" aria-labelledby="share-h">
  <h2 id="share-h">${esc(t.share)}</h2>
  <div class="share-row">
    <button type="button" class="sh-btn sh-native" data-url="${esc(url)}" data-title="${esc(title)}" hidden>${SHARE_GLYPHS.native}<span class="sh-tip" aria-hidden="true">${esc(t.shareNative)}</span><span class="sr-only">${esc(t.shareNative)}</span></button>
    <button type="button" class="sh-btn sh-copy" data-url="${esc(url)}" data-done="${esc(t.copied)}" data-fail="${esc(t.copyFail)}" hidden><span class="sh-tip" aria-hidden="true">${esc(t.copyLink)}</span><span class="sh-i-copy">${SHARE_GLYPHS.copy}</span><span class="sh-i-done">${SHARE_GLYPHS.done}</span><span class="sr-only">${esc(t.copyLink)}</span></button>
    ${ext('x', t.shareX, `https://x.com/intent/post?text=${tt}&url=${u}`)}
    ${ext('linkedin', t.shareLinkedIn, `https://www.linkedin.com/sharing/share-offsite/?url=${u}`)}
    ${ext('whatsapp', t.shareWhatsApp, `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`)}
    ${ext('telegram', t.shareTelegram, `https://t.me/share/url?url=${u}&text=${tt}`)}
    <a class="sh-btn" href="mailto:?subject=${tt}&amp;body=${encodeURIComponent(`${title}\n\n${url}`)}" >${SHARE_GLYPHS.email}<span class="sh-tip" aria-hidden="true">${esc(t.email)}</span><span class="sr-only">${esc(t.email)}</span></a>
  </div>
  <p class="share-status" role="status" aria-live="polite"></p>
  <input class="share-url" type="text" readonly value="${esc(url)}" aria-label="${esc(t.copyLink)}" hidden>
</section>`;
}

/** Search form, used on the search page. */
export function searchForm(lang, q = '', tags = [], tag = '') {
  const t = T[lang];
  const opts = tags.map((g) => `<option value="${esc(g.slug)}"${g.slug === tag ? ' selected' : ''}>${esc(tagName(g, lang))}</option>`).join('');
  return `<form class="search-form glass" role="search" method="get" action="/${lang}/${SLUGS.search[lang]}">
  <label class="sf-q" for="sq"><span>${esc(t.searchLabel)}</span>
    <input id="sq" type="search" name="q" value="${esc(q)}" maxlength="120" autocomplete="off" enterkeyhint="search" aria-describedby="sq-hint"${q ? '' : ' autofocus'}></label>
  <label class="sf-tag" for="stag"><span>${esc(t.tagFilter)}</span>
    <select id="stag" name="tag"><option value="">${esc(t.anyTag)}</option>${opts}</select></label>
  <button type="submit" class="btn">${icon.search}<span>${esc(t.searchButton)}</span></button>
  <p id="sq-hint" class="sf-hint">${esc(t.searchHint)}</p>
</form>`;
}

// JSON-LD is a data block, not a script, so the strict CSP does not apply to it. Escape "<" so text can never close the tag.
const ldJson = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

/**
 * Page shell.
 * alts: { tr: '/tr/…', en: '/en/…', de: '/de/…' } for the same page in each language that exists (drives hreflang and the switcher).
 * og: { type: 'article'|'website', image, published, modified, section, tags }
 * jsonld: object or array of schema.org objects. noindex: true for 404s.
 */
// Cloudflare Web Analytics (cookieless, no personal data). The token is public by design; set it as the
// plain-text var CF_BEACON_TOKEN. Without it no beacon is rendered (local dev, tests).
function beacon(env) {
  const tok = env && env.CF_BEACON_TOKEN;
  if (!tok || !/^[a-f0-9]{32}$/.test(tok)) return '';
  return `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${tok}"}'></script>`;
}

export function layout({ lang, title, description, path, body, env, canonical, alts = {}, og = {}, jsonld = null, noindex = false, section: sectionHint = null }) {
  const t = T[lang];
  const site = t.siteName;
  const base = env.SITE_URL || '';
  const meta = LANG_META[lang];
  const fullTitle = title ? `${title} · ${site}` : `${site} · ${t.tagline}`;
  const desc = description || t.tagline;
  const canon = base + (canonical || path);
  const image = og.image || `${base}/og.png`;
  const hreflang = Object.entries(alts).map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${esc(base + p)}">`).join('\n')
    + (alts.en || alts.tr ? `\n<link rel="alternate" hreflang="x-default" href="${esc(base + (alts.en || alts.tr))}">` : '');
  const ogLocales = Object.keys(alts).filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${LANG_META[l].og}">`).join('');
  const tsOpts = [['s', t.tsS], ['m', t.tsM], ['l', t.tsL], ['xl', t.tsXL]];
  const switcher = `<button type="button" class="icon-btn set-btn" aria-haspopup="dialog" aria-controls="settings-sheet" aria-label="${esc(t.settings)}" title="${esc(t.settings)}">${icon.gear}</button>`;
  const settings = `<dialog class="sheet set-sheet" id="settings-sheet" aria-labelledby="set-h">
 <div class="sheet-card glass set-card">
  <div class="set-head"><h2 id="set-h">${esc(t.settings)}</h2><button type="button" class="icon-btn set-x" aria-label="${esc(t.close)}" title="${esc(t.close)}">${icon.close}</button></div>
  <section class="set-sec" aria-labelledby="set-lang-h"><h3 id="set-lang-h">${esc(t.language)}</h3>
   <ul class="set-langs">${LANGS.map((l) => `<li><a href="${esc(alts[l] || `/${l}/`)}" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="true"' : ''}>${flag(l)}<span>${esc(LANG_META[l].name)}</span>${l === lang ? '<svg class="langsw-check" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</a></li>`).join('')}</ul>
  </section>
  <fieldset class="set-sec set-ts"><legend><h3>${esc(t.textSize)}</h3></legend>
   <div class="seg">${tsOpts.map(([v, label], k) => `<label class="seg-${v}"><input type="radio" name="ts" value="${v}"${v === 'm' ? ' checked' : ''}><span aria-hidden="true">A</span><span class="sr-only">${esc(label)}</span></label>`).join('')}</div>
   <p class="set-sample">${esc(t.textSample)}</p>
  </fieldset>
  <div class="set-sec set-row set-zoom" hidden>
   <div><label for="set-zoom-in" class="set-lbl">${esc(t.pinchZoom)}</label><p id="set-zoom-d" class="set-hint">${esc(t.pinchZoomHint)}</p></div>
   <input type="checkbox" id="set-zoom-in" class="switch" role="switch" aria-describedby="set-zoom-d" checked>
  </div>
  <div class="set-sec set-row set-push" hidden>
   <div><label for="set-push-in" class="set-lbl">${esc(t.setPush)}</label><p id="set-push-d" class="set-hint">${esc(t.setPushHint)}</p></div>
   <input type="checkbox" id="set-push-in" class="switch" role="switch" aria-describedby="set-push-d">
  </div>
  <p class="set-push-msg set-hint" role="status" data-on="${esc(t.pushOn)}" data-off="${esc(t.pushOff)}" data-denied="${esc(t.pushDenied)}" data-error="${esc(t.pushError)}" data-install="${esc(t.pushInstall)}" hidden></p>
  <div class="set-sec set-row set-ga">
   <div><label for="set-ga-in" class="set-lbl">${esc(t.setAnalytics)}</label><p id="set-ga-d" class="set-hint">${esc(t.setAnalyticsHint)} <a href="/${lang}/${SLUGS.privacy[lang]}">${esc(t.privacy)}</a></p></div>
   <input type="checkbox" id="set-ga-in" class="switch" role="switch" aria-describedby="set-ga-d">
  </div>
  <p class="set-note">${esc(t.settingsNote)}</p>
 </div>
</dialog>`;
  // Which top-level section this page belongs to. Articles and tag pages belong to the news section.
  const home = `/${lang}/`;
  const secOf = (p) => {
    for (const k of ['dev', 'ratings', 'search', 'favs', 'about']) if (p.startsWith(`/${lang}/${SLUGS[k][lang]}`)) return k;
    return 'news';
  };
  // A page can name its section when the path alone does not say it (a developer article lives under /a/).
  const section = sectionHint || secOf(path);
  const isRoot = path === home || ['dev', 'ratings', 'search', 'favs'].some((k) => path === `/${lang}/${SLUGS[k][lang]}`);
  const hrefOf = (k) => (k === 'news' ? home : `/${lang}/${SLUGS[k][lang]}`);
  // aria-current="page" only on the exact page; a section that is merely active gets the class.
  const cur = (k) => (path === hrefOf(k) || (k === 'search' && section === 'search') ? ' aria-current="page"' : '') + (section === k ? ' class="on"' : '');
  const navLink = (key, label) => `<a href="${hrefOf(key)}"${cur(key)}>${esc(label)}</a>`;
  const tab = (key, ic, label) => `<a href="${hrefOf(key)}"${cur(key)}>${ic}<span>${esc(label)}</span></a>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#0a0c11">
<style>${BOOT_CSS}</style>
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
<link rel="canonical" href="${esc(canon)}">
${hreflang}
<link rel="alternate" type="application/rss+xml" title="${esc(site)} (${lang})" href="/${lang}/rss.xml">
<meta property="og:site_name" content="${esc(site)}">
<meta property="og:locale" content="${meta.og}">${ogLocales}
<meta property="og:type" content="${og.type || 'website'}">
<meta property="og:title" content="${esc(title || site)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canon)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(site)}">
${og.published ? `<meta property="article:published_time" content="${esc(og.published)}">` : ''}
${og.modified ? `<meta property="article:modified_time" content="${esc(og.modified)}">` : ''}
${og.section ? `<meta property="article:section" content="${esc(og.section)}">` : ''}
${(og.tags || []).map((x) => `<meta property="article:tag" content="${esc(x)}">`).join('')}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title || site)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/${lang === 'tr' ? 'manifest.webmanifest' : `manifest-${lang}.webmanifest`}">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="${esc(site)}">
${SPLASH_LINKS}
<script src="/prefs.js?v=1"></script>
<link rel="stylesheet" href="/styles.css?v=27">
<script src="/app.js?v=26" defer></script>${beacon(env)}
${jsonld ? ldJson(jsonld) : ''}
</head>
<body data-root="${isRoot ? 1 : 0}" data-home="${home}">
<div id="boot" aria-hidden="true">${BOOT_SVG}<span>${esc(site)}</span></div>
<a class="skip" href="#main">${esc(t.skip)}</a>
<div class="nav-veil" aria-hidden="true" hidden><div class="nav-veil-box glass"><span class="nav-spin"></span><span class="nav-veil-text">${esc(t.loadingPage)}</span></div></div>
<p class="sr-only nav-status" role="status" aria-live="polite" data-text="${esc(t.loadingPage)}"></p>
<div class="bg" aria-hidden="true"></div>
<header class="top">
  <div class="wrap top-in glass">
    <button type="button" class="back-btn" hidden aria-label="${esc(t.backBtn)}">${icon.back}<span>${esc(t.backBtn)}</span></button>
    <a class="brand" href="${home}">${LOGO}<span class="brand-name">${esc(site)}</span></a>
    <nav class="nav" aria-label="${esc(t.menu)}">
      ${navLink('news', t.news)}
      ${navLink('dev', t.devShort)}
      ${navLink('ratings', t.ratingsShort)}
      ${navLink('favs', t.favs)}
    </nav>
    <div class="top-tools">
      <a class="nav-search" href="${hrefOf('search')}"${cur('search')}>${icon.search}<span class="nav-search-t">${esc(t.search)}</span></a>
      <button type="button" class="install-btn" hidden aria-label="${esc(t.installShort)}" title="${esc(t.install)}">${icon.install}<span class="install-t">${esc(t.installShort)}</span></button>
      ${switcher}
    </div>
  </div>
</header>
<main class="wrap" id="main" tabindex="-1">
${body}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <span>${esc(site)} · ${esc(t.tagline)}</span>
    <span class="foot-langs" aria-label="${esc(t.language)}">${LANGS.map((l) => (l === lang ? `<span aria-current="true">${esc(LANG_META[l].name)}</span>` : `<a href="${esc(alts[l] || `/${l}/`)}" hreflang="${l}" lang="${l}">${esc(LANG_META[l].name)}</a>`)).join(' · ')}</span>
    <span class="foot-links"><a href="/${lang}/${SLUGS.weekly[lang]}">${esc(t.weekly)}</a> · <a href="/${lang}/${SLUGS.timeline[lang]}">${esc(t.timeline)}</a> · <a href="/${lang}/${SLUGS.glossary[lang]}">${esc(t.glossary)}</a> · <a href="/${lang}/${SLUGS.about[lang]}"${cur('about')}>${esc(t.about)}</a> · <a href="/${lang}/${SLUGS.privacy[lang]}">${esc(t.privacy)}</a> · <a href="/${lang}/rss.xml">${esc(t.rss)}</a> · <a href="/sitemap.xml">Sitemap</a><span class="install-foot" hidden> · <button type="button" class="linkish install-open">${esc(t.installShort)}</button></span></span>
  </div>
</footer>
<div class="push-ask glass" role="dialog" aria-labelledby="push-ask-h" aria-describedby="push-ask-p" hidden>
  <h2 id="push-ask-h">${esc(t.pushAskTitle)}</h2>
  <p id="push-ask-p">${esc(t.pushAskText)} <span class="push-ask-note">${esc(t.pushAskNote)}</span></p>
  <div class="consent-btns"><button type="button" class="btn push-ask-no">${esc(t.pushAskNo)}</button><button type="button" class="btn push-ask-yes">${esc(t.pushAskYes)}</button></div>
</div>
<div class="consent glass" role="region" aria-label="${esc(t.consentLabel)}" hidden>
  <p>${esc(t.consentText)} <a href="/${lang}/${SLUGS.privacy[lang]}">${esc(t.consentMore)}</a></p>
  <div class="consent-btns"><button type="button" class="btn consent-no">${esc(t.consentNo)}</button><button type="button" class="btn consent-yes">${esc(t.consentYes)}</button></div>
</div>
<nav class="tabbar glass" aria-label="${esc(t.tabs)}">
  ${tab('news', icon.news, t.news)}
  ${tab('dev', icon.code, t.devShort)}
  ${tab('ratings', icon.chart, t.ratingsShort)}
  ${tab('favs', icon.star24, t.favs)}
  ${tab('search', icon.search24, t.search)}
</nav>
<div class="install-banner glass" role="region" aria-label="${esc(t.install)}" hidden>
  <img src="/icons/icon-192.png" alt="" width="44" height="44">
  <p><strong>${esc(t.install)}</strong><span>${esc(t.installLead)}</span></p>
  <button type="button" class="btn install-go">${esc(t.installBtn)}</button>
  <button type="button" class="icon-btn install-x" aria-label="${esc(t.dismiss)}" title="${esc(t.dismiss)}">${icon.close}</button>
</div>
<dialog class="sheet" id="install-sheet" aria-labelledby="install-h">
 <div class="sheet-card glass">
  <div class="sheet-head"><img src="/icons/icon-192.png" alt="" width="48" height="48"><h2 id="install-h" data-ios="${esc(t.installIosTitle)}" data-other="${esc(t.installOtherTitle)}">${esc(t.installOtherTitle)}</h2></div>
  <ol class="steps steps-ios" hidden>
    <li><span class="step-ic">${icon.share}</span><span class="ios-step1" data-pad="${esc(t.installIos1Pad)}">${esc(t.installIos1)}</span></li>
    <li><span class="step-ic">${icon.plusbox}</span><span>${esc(t.installIos2)}</span></li>
    <li><span class="step-ic"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span>${esc(t.installIos3)}</span></li>
  </ol>
  <ol class="steps steps-other">
    <li><span class="step-ic">${icon.menu}</span><span>${esc(t.installOther1)}</span></li>
    <li><span class="step-ic">${icon.install}</span><span>${esc(t.installOther2)}</span></li>
  </ol>
  <form method="dialog"><button class="btn sheet-close">${esc(t.close)}</button></form>
 </div>
 <div class="ios-pointer" aria-hidden="true" hidden><span class="ios-pointer-label">${esc(t.installPointer)}</span><svg viewBox="0 0 24 24" width="34" height="34" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M12 4v15M5.5 12.5 12 19l6.5-6.5"/></svg></div>
</dialog>
<div class="player glass" role="region" aria-label="${esc(t.player)}" hidden>
  <div class="pl-top">
    <span class="player-text"><span class="player-title"></span><span class="player-status" aria-live="polite"></span></span>
    <button type="button" class="pl-btn pl-stop pl-close" aria-label="${esc(t.closePlayer)}" title="${esc(t.closePlayer)}">${icon.close}</button>
  </div>
  <div class="pl-ctl">
    <button type="button" class="pl-btn pl-ghost pl-prev" aria-label="${esc(t.prevSection)}" title="${esc(t.prevSection)}">${icon.prevSec}</button>
    <button type="button" class="pl-btn pl-ghost pl-back" aria-label="${esc(t.back10)}" title="${esc(t.back10)}">${icon.back10}</button>
    <button type="button" class="pl-btn pl-toggle" data-pause="${esc(t.readPause)}" data-resume="${esc(t.readResume)}" data-reading-text="${esc(t.reading)}" data-paused-text="${esc(t.paused)}" data-section="${esc(t.sectionOf)}" aria-label="${esc(t.readPause)}">${icon.pause.replace('<svg', '<svg class="i-pause"')}${icon.play.replace('<svg', '<svg class="i-play"')}</button>
    <button type="button" class="pl-btn pl-ghost pl-fwd" aria-label="${esc(t.fwd10)}" title="${esc(t.fwd10)}">${icon.fwd10}</button>
    <button type="button" class="pl-btn pl-ghost pl-next" aria-label="${esc(t.nextSection)}" title="${esc(t.nextSection)}">${icon.nextSec}</button>
    <label class="pl-speed"><span class="sr-only">${esc(t.speed)}</span><select>${[0.75, 1, 1.25, 1.5, 1.75, 2].map((r) => `<option value="${r}"${r === 1 ? ' selected' : ''}>${r.toLocaleString(meta.locale)}×</option>`).join('')}</select></label>
  </div>
</div>
${settings}
<div class="toast glass" role="status" aria-live="polite" data-add="${esc(t.favAdd)}" data-remove="${esc(t.favRemove)}" data-added="${esc(t.favAdded)}" data-removed="${esc(t.favRemoved)}" data-first="${esc(t.favFirst)}" hidden><span class="toast-t"></span><button type="button" class="toast-x">${esc(t.gotIt)}</button></div>
</body>
</html>`;
}

// "Breaking" is a label for the first 72 hours; after that a breaking story is listed like any other
// (the article page itself keeps the label).
export const isFreshBreaking = (a, now = Date.now()) => a.kind === 'breaking' && now - Date.parse(a.published_at) < 72 * 3600e3;

export function card(a, lang, featured = false, h = 'h2') {
  const t = T[lang];
  const tagChips = (a.tags || []).slice(0, 3).map((g) => `<a class="chip" href="/${lang}/tag/${esc(g.slug)}">${esc(tagName(g, lang))}</a>`).join('');
  return `<article class="card${featured ? ' featured' : ''}">
  <a class="cover" href="/${lang}/a/${esc(a.slug)}" tabindex="-1" aria-hidden="true"><img src="/cover/${esc(a.id)}.svg" alt="" loading="${featured ? 'eager' : 'lazy'}" width="1200" height="630"></a>
  <div class="card-body">
    <div class="meta">
      ${isFreshBreaking(a) ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}
      ${a.is_development ? `<span class="badge dev">${esc(t.development)}</span>` : ''}
      <span class="org">${esc(orgText(a.organization, lang))}</span><span class="dot">·</span><time datetime="${esc(a.published_at)}">${esc(fmtDate(a.published_at, lang))}</time>
    </div>
    <${h} class="card-title"><a href="/${lang}/a/${esc(a.slug)}">${esc(a.title)}</a></${h}>
    <p class="summary">${esc(a.summary)}</p>
    <div class="card-foot">
      <div class="chips">${tagChips}</div>
      <div class="card-acts">${favButton(a, lang, 'small')}${ttsButton(lang, `${plain(a.title)}. ${plain(a.summary)}`, t.listen, 'small')}</div>
    </div>
  </div>
</article>`;
}

const chev = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;

// Featured stories carousel. Works without JavaScript (swipe / scroll-snap); app.js adds arrows, dots and autoplay.
// Company or lab badge: an official image only if tags.logo names one, otherwise our own lettering
// (tags.mark) in a circle coloured by tags.hue, with the company's own site icon over it when tags.site is set. Drawn as SVG with
// presentation attributes because the CSP has no 'unsafe-inline' for style attributes.
export function orgBadge(g, size = 44) {
  const sz = [22, 44, 56].includes(size) ? size : 44;
  if (g.logo && /^\/logos\/[a-z0-9-]+\.(svg|png|webp)$/.test(g.logo)) return `<span class="org-badge has-logo s${sz}"><img src="${esc(g.logo)}" alt="" width="${sz}" height="${sz}" loading="lazy"></span>`;
  const mark = String(g.mark || (g.name_en || g.slug || '?').slice(0, 2)).slice(0, 4);
  const h = Number.isFinite(+g.hue) ? Math.round(+g.hue) % 360 : 260;
  const fs = [40, 40, 32, 25, 20][mark.length] || 20;
  const letters = `<svg class="org-badge s${sz}" viewBox="0 0 100 100" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="hsl(${h} 58% 40%)"/><circle cx="50" cy="38" r="34" fill="hsl(${h} 75% 62%)" opacity=".45"/><circle cx="50" cy="50" r="49" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#fff" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" letter-spacing="-1">${esc(mark)}</text></svg>`;
  // The company's own site icon (src/logo.js) sits over the lettering; app.js shows it once it has loaded
  // and drops it if it fails, so the lettered badge is what you see without the icon.
  if (g.site && /^[a-z0-9-]+$/.test(g.slug || '')) return `<span class="org-wrap s${sz}">${letters}<span class="org-icon"><img src="/logo/${g.slug}?v=2" alt="" width="${sz}" height="${sz}" loading="lazy" decoding="async"></span></span>`;
  return letters;
}

export function slider(rows, lang) {
  const t = T[lang];
  const n = rows.length;
  const slides = rows.map((a, i) => `<div class="slide" id="slide-${i + 1}" role="group" aria-roledescription="${esc(t.slide)}" aria-label="${i + 1} / ${n}">
    <a class="slide-cover" href="/${lang}/a/${esc(a.slug)}" tabindex="-1" aria-hidden="true"><img src="/cover/${esc(a.id)}.svg" alt="" width="1200" height="630" loading="${i === 0 ? 'eager' : 'lazy'}"></a>
    <div class="slide-body">
      <div class="meta">
        ${isFreshBreaking(a) ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}
        ${a.is_development ? `<span class="badge dev">${esc(t.development)}</span>` : ''}
        <span class="org">${esc(orgText(a.organization, lang))}</span><span class="dot">·</span><time datetime="${esc(a.published_at)}">${esc(fmtDate(a.published_at, lang))}</time>
      </div>
      <h2><a href="/${lang}/a/${esc(a.slug)}">${esc(a.title)}</a></h2>
      <p class="summary">${esc(a.summary)}</p>
      <div class="slide-foot">${ttsButton(lang, `${plain(a.title)}. ${plain(a.summary)}`, t.listen)}</div>
    </div>
  </div>`).join('');
  const dots = n > 1 ? rows.map((a, i) => `<button type="button" class="dot-btn" data-i="${i}" aria-label="${esc(`${t.slide} ${i + 1}`)}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('') : '';
  const ctl = n > 1 ? `<div class="slider-ctl" hidden>
    <button type="button" class="sl-btn sl-pause" aria-pressed="false" data-pause="${esc(t.pause)}" data-play="${esc(t.play)}" aria-label="${esc(t.pause)}"><svg class="i-pause" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg><svg class="i-play" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></button>
    <button type="button" class="sl-btn sl-prev" aria-label="${esc(t.prev)}">${chev('M15 5l-7 7 7 7')}</button>
    <div class="dots${n > 6 ? ' many' : ''}">${dots}</div>
    <button type="button" class="sl-btn sl-next" aria-label="${esc(t.next)}">${chev('M9 5l7 7-7 7')}</button>
  </div>` : '';
  return `<section class="slider" aria-roledescription="carousel" aria-label="${esc(t.featured)}">
  <div class="slides" tabindex="0">${slides}</div>
  ${ctl}
</section>`;
}
