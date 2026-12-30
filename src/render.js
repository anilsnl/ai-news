import { splashLinks } from './splash.js';
import { T, LANGS, LANG_META, SLUGS, tagName } from './i18n.js';
import { sayable } from './pronounce.js';
import { audienceOf, PROFILES } from './profiles.js';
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
  return `<button class="tts ${extraClass}" type="button" data-tts="${esc(sayable(text, lang))}" data-lang="${(LANG_META[lang] || LANG_META.en).voice}" data-label="${esc(label)}" data-stop="${esc(t.stop)}" aria-label="${esc(label)}" hidden>${speaker}<span>${esc(label)}</span></button>`;
}

export const BELL = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.6 1.8H4.9zM10 20.6a2.2 2.2 0 0 0 4 0"/></svg>';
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
// Follow a story (2026-12-30, docs/FOLLOW.md): shown by public/app.js, kept only in localStorage follow-v1.
// data-follow carries the story id and the newest write time in the story, which the reader has now seen.
const FOLLOW_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0"/><path class="fl-plus" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M12 8.5v5M9.5 11h5"/></svg>';
export function followButton(a, lang, latest) {
  const t = T[lang];
  const data = JSON.stringify({ s: a.story_id, slug: a.slug, t: String(a.title || '').slice(0, 200), c: latest || a.created_at || a.published_at, lang });
  return `<button type="button" class="follow-btn" data-follow="${esc(data)}" aria-pressed="false" aria-label="${esc(t.followLabel)}" data-on="${esc(t.following)}" data-off="${esc(t.follow)}" data-on-label="${esc(t.followingLabel)}" data-off-label="${esc(t.followLabel)}" data-added="${esc(t.followAdded)}" data-removed="${esc(t.followRemoved)}" data-full="${esc(t.followFull)}" hidden>${FOLLOW_ICON}<span>${esc(t.follow)}</span></button>`;
}
// "N new stories since your last visit" on the home page: filled by public/app.js from localStorage visit-v1.
export function sinceVisit(lang) {
  const t = T[lang];
  return `<p class="since-visit" data-one="${esc(t.sinceVisit)}" data-more="${esc(t.sinceVisitMore)}" data-new="${esc(t.newBadge)}" role="status" hidden></p>`;
}
export const orgText = (o, lang) => String(o || '').replace(/\s*(ve diğerleri|and others|und weitere)\s*$/i, () => ` ${OTHERS_WORD[lang] || OTHERS_WORD.en}`);

export const flag = (lang) => FLAGS[(LANG_META[lang] || {}).flag] || '';

const icon = {
  clock: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="1.9"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M12 9v4l2.6 1.6M9 2.8h6"/></svg>',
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
  sliders: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="9" cy="17" r="2.2" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
  star24: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>',
  back10: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4.6 9.2A8 8 0 1 1 4 12M4.2 4.6v4.8H9"/><text x="12.6" y="15.4" text-anchor="middle" font-size="7.6" font-weight="700" fill="currentColor" font-family="system-ui,-apple-system,sans-serif">10</text></svg>',
  fwd10: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M19.4 9.2A8 8 0 1 0 20 12M19.8 4.6v4.8H15"/><text x="11.4" y="15.4" text-anchor="middle" font-size="7.6" font-weight="700" fill="currentColor" font-family="system-ui,-apple-system,sans-serif">10</text></svg>',
  prevSec: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6 5h2.2v14H6zM19 5.6v12.8L9.4 12z"/></svg>',
  nextSec: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M15.8 5H18v14h-2.2zM5 5.6v12.8L14.6 12z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><circle cx="12" cy="5.5" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="18.5" r="1.8" fill="currentColor"/></svg>',
  health: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 20.3S3.6 15.4 3.6 9.3a4.4 4.4 0 0 1 8.4-1.9 4.4 4.4 0 0 1 8.4 1.9c0 6.1-8.4 11-8.4 11z"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M12 10.2v5M9.5 12.7h5"/></svg>',
  rocket: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M14.5 4.2c2.6-1 4.6-1 5.3-.3.7.7.7 2.7-.3 5.3-1 2.6-3.4 5.4-6.4 7.4l-3.7-3.7c2-3 4.5-5.7 5.1-8.7zM9.4 12.9 6 12.5l2.5-3.2 3 .2M11.1 14.6l.4 3.4 3.2-2.5-.2-3M8.2 15.8c-1.4.2-2.6 1.3-2.9 3.9 2.6-.3 3.7-1.5 3.9-2.9"/><circle cx="15.6" cy="8.4" r="1.4" fill="currentColor"/></svg>',
  building: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M4 20.5V5.2l8-3v18.3M12 8.6l8 3v8.9M2.5 20.5h19M7 8h2M7 11.6h2M7 15.2h2M15 14.2h2M15 17.2h2"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><rect x="3.6" y="5" width="16.8" height="15.4" rx="3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M3.6 10h16.8M8 3v4M16 3v4M8 14h2.5M13.5 14H16M8 17h2.5"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/></svg>',
  speaker18: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  book: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M5 4.6A1.6 1.6 0 0 1 6.6 3H19v15H6.6A1.6 1.6 0 0 0 5 19.6zM5 19.6A1.6 1.6 0 0 0 6.6 21H19M9 7.5h6M9 11h4"/></svg>',
  more: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="5.5" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="18.5" cy="12" r="1.9" fill="currentColor"/></svg>',
  globe: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M3.8 12h16.4M12 3.6c2.3 2.4 3.4 5.2 3.4 8.4s-1.1 6-3.4 8.4c-2.3-2.4-3.4-5.2-3.4-8.4S9.7 6 12 3.6z"/></svg>',
  textsize: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M3 18 7.2 7l4.2 11M4.6 14.2h5.2M13.5 18l3.3-8.6 3.2 8.6M14.6 15.4h4.4"/></svg>',
  grid: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><rect x="4" y="4" width="6.6" height="6.6" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><rect x="13.4" y="4" width="6.6" height="6.6" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><rect x="4" y="13.4" width="6.6" height="6.6" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><rect x="13.4" y="13.4" width="6.6" height="6.6" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pinch: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M5 5l4.5 4.5M5 5v3.6M5 5h3.6M19 19l-4.5-4.5M19 19v-3.6M19 19h-3.6M19 5l-4.5 4.5M19 5h-3.6M19 5v3.6M5 19l4.5-4.5M5 19h3.6M5 19v-3.6"/></svg>',
  bell: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.6 1.8H4.9zM10 20.6a2.2 2.2 0 0 0 4 0"/></svg>',
  barchart: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M5 19.5V13M10 19.5V6.5M15 19.5v-9M20 19.5V9"/></svg>',
  info: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 11v5.4"/><circle cx="12" cy="7.8" r="1.1" fill="currentColor"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 3.2 19 6v5.4c0 4.3-2.9 7.6-7 9.4-4.1-1.8-7-5.1-7-9.4V6zM9 12l2.2 2.2L15.2 10"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m9 5 7 7-7 7"/></svg>',
  chevDown: '<svg class="chev-d" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6"/></svg>',
  up: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M12 5v14M6 13l6 6 6-6"/></svg>',
  check: '<svg class="langsw-check" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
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

// Sections that can be tabs, in the default order. The first four sit in the bottom bar on a phone (the rest
// under "More"); the header shows the first four (or six on a wide screen). The reader can reorder them in
// Settings; public/prefs.js keeps the same list (TABS there) and applies the saved order before paint.
export const TABS = ['news', 'dev', 'ratings', 'favs', 'health', 'timeline', 'orgs', 'daily', 'weekly', 'glossary', 'upcoming'];
const TAB_TONE = { news: 'blue', dev: 'orange', ratings: 'violet', favs: 'yellow', health: 'red', timeline: 'pink', orgs: 'teal', daily: 'yellow', weekly: 'green', glossary: 'slate', upcoming: 'orange' };
const tabIcon = (k) => ({ news: icon.news, dev: icon.code, ratings: icon.chart, favs: icon.star24, health: icon.health, timeline: icon.rocket, orgs: icon.building, daily: icon.sun, weekly: icon.calendar, glossary: icon.book, upcoming: icon.clock })[k];
// Profiles (docs/PROFILES.md): one checklist used by the first-run sheet and by Settings > Interests.
// Its state lives only in localStorage 'profile-v1' on the device (public/app.js); nothing is sent anywhere.
const PROF_ICON = { general: 'news', dev: 'dev', ai: 'timeline', health: 'health', biz: 'orgs' };
const PROF_TONE = { general: 'blue', dev: 'orange', ai: 'pink', health: 'red', biz: 'teal' };
// Home page: a small strip that offers the picker on the website. Hidden until public/app.js sees that the reader
// has never chosen and never dismissed it; it opens the same sheet as the app's first launch.
export function profStrip(lang) {
  const t = T[lang];
  return `<div class="prof-strip glass" hidden><button type="button" class="prof-strip-go" aria-haspopup="dialog" aria-controls="prof-sheet"><span class="set-tile t-orange">${icon.sliders}</span><span class="prof-strip-t">${esc(t.profStrip)}</span><span class="prof-strip-b">${esc(t.profStripBtn)}</span></button><button type="button" class="icon-btn prof-strip-x" aria-label="${esc(t.profStripHide)}" title="${esc(t.profStripHide)}">${icon.close}</button></div>`;
}
export function profList(t, idp) {
  return `<fieldset class="prof-list"><legend class="sr-only">${esc(t.prof)}</legend>${PROFILES.map((k) => `<label class="prof-opt" for="${idp}-${k}"><span class="set-tile t-${PROF_TONE[k]}">${tabIcon(PROF_ICON[k])}</span><span class="prof-txt"><span class="prof-n">${esc(t.profNames[k])}</span><span class="prof-d">${esc(t.profDesc[k])}</span></span><input type="checkbox" class="prof-ck" id="${idp}-${k}" name="prof" value="${k}"${k === 'general' ? ' checked' : ''}></label>`).join('')}</fieldset>`;
}
const tabLabel = (t, k, long) => ({ news: t.news, dev: long ? t.devShort : t.devShort, ratings: t.ratingsShort, favs: t.favs, health: long ? t.health : t.healthShort, timeline: long ? t.releases : t.releasesShort, orgs: t.orgs, daily: long ? t.daily : t.dailyShort, weekly: long ? t.weekly : t.weeklyShort, glossary: t.glossary, upcoming: t.upcoming })[k];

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
  const tile = (c, ic) => `<span class="set-tile t-${c}">${ic}</span>`;
  const tsName = { s: t.tsS, m: t.tsM, l: t.tsL, xl: t.tsXL };
  const settings = `<dialog class="sheet set-sheet" id="settings-sheet" aria-labelledby="set-h">
 <div class="sheet-card glass set-card">
  <div class="set-head">
   <button type="button" class="set-back" hidden>${icon.back}<span>${esc(t.settings)}</span></button>
   <h2 id="set-h" tabindex="-1" data-main="${esc(t.settings)}">${esc(t.settings)}</h2>
   <button type="button" class="icon-btn set-x" aria-label="${esc(t.close)}" title="${esc(t.close)}">${icon.close}</button>
  </div>
  <div class="set-pane" data-pane="main">
   <h3 class="set-gh">${esc(t.setGroupView)}</h3>
   <ul class="set-group">
    <li><button type="button" class="set-nav" data-go="lang" data-title="${esc(t.language)}">${tile('blue', icon.globe)}<span class="set-t">${esc(t.language)}</span><span class="set-v">${flag(lang)}${esc(LANG_META[lang].name)}</span>${icon.chev}</button></li>
    <li><button type="button" class="set-nav" data-go="ts" data-title="${esc(t.textSize)}">${tile('violet', icon.textsize)}<span class="set-t">${esc(t.textSize)}</span><span class="set-v set-ts-v" data-names="${esc(JSON.stringify(tsName))}">${esc(t.tsM)}</span>${icon.chev}</button></li>
    <li><button type="button" class="set-nav" data-go="voice" data-title="${esc(t.readAloud)}">${tile('pink', icon.speaker18)}<span class="set-t">${esc(t.readAloud)}</span><span class="set-v set-voice-v"></span>${icon.chev}</button></li>
    <li><button type="button" class="set-nav" data-go="prof" data-title="${esc(t.prof)}">${tile('orange', icon.sliders)}<span class="set-t">${esc(t.prof)}</span><span class="set-v set-prof-v" data-names="${esc(JSON.stringify(t.profNames))}">${esc(t.profNames.general)}</span>${icon.chev}</button></li>
    <li><button type="button" class="set-nav" data-go="tabs" data-title="${esc(t.editTabs)}">${tile('teal', icon.grid)}<span class="set-t">${esc(t.editTabs)}</span>${icon.chev}</button></li>
   </ul>
   <div class="set-zoom" hidden>
    <ul class="set-group"><li class="set-row">${tile('orange', icon.pinch)}<label for="set-zoom-in" class="set-t">${esc(t.pinchZoom)}</label><input type="checkbox" id="set-zoom-in" class="switch" role="switch" aria-describedby="set-zoom-d" checked></li></ul>
    <p id="set-zoom-d" class="set-foot">${esc(t.pinchZoomHint)}</p>
   </div>
   <h3 class="set-gh">${esc(t.setGroupPrivacy)}</h3>
   <ul class="set-group">
    <li class="set-row set-push" hidden>${tile('red', icon.bell)}<label for="set-push-in" class="set-t">${esc(t.setPush)}</label><input type="checkbox" id="set-push-in" class="switch" role="switch" aria-describedby="set-push-d"></li>
    <li class="set-row set-ga">${tile('green', icon.barchart)}<label for="set-ga-in" class="set-t">${esc(t.setAnalytics)}</label><input type="checkbox" id="set-ga-in" class="switch" role="switch" aria-describedby="set-ga-d"></li>
   </ul>
   <p class="set-push-msg set-foot set-msg" role="status" data-on="${esc(t.pushOn)}" data-off="${esc(t.pushOff)}" data-denied="${esc(t.pushDenied)}" data-error="${esc(t.pushError)}" data-install="${esc(t.pushInstall)}" hidden></p>
   <p class="set-foot"><span id="set-push-d" class="set-push-hint" hidden>${esc(t.setPushHint)} </span><span id="set-ga-d">${esc(t.setAnalyticsHint)}</span></p>
   <h3 class="set-gh">${esc(t.setGroupInfo)}</h3>
   <ul class="set-group">
    <li><a class="set-nav" href="/${lang}/${SLUGS.about[lang]}">${tile('gray', icon.info)}<span class="set-t">${esc(t.about)}</span>${icon.chev}</a></li>
    <li><a class="set-nav" href="/${lang}/${SLUGS.privacy[lang]}">${tile('slate', icon.shield)}<span class="set-t">${esc(t.privacy)}</span>${icon.chev}</a></li>
   </ul>
   <p class="set-note">${esc(t.settingsNote)}</p>
  </div>
  <div class="set-pane" data-pane="lang" hidden>
   <ul class="set-group set-langs">${LANGS.map((l) => `<li><a class="set-nav" href="${esc(alts[l] || `/${l}/`)}" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="true"' : ''}><span class="set-flag">${flag(l)}</span><span class="set-t">${esc(LANG_META[l].name)}</span>${l === lang ? icon.check : ''}</a></li>`).join('')}</ul>
  </div>
  <div class="set-pane" data-pane="ts" hidden>
   <fieldset class="set-ts"><legend class="sr-only">${esc(t.textSize)}</legend>
    <div class="seg">${tsOpts.map(([v, label]) => `<label class="seg-${v}"><input type="radio" name="ts" value="${v}"${v === 'm' ? ' checked' : ''}><span aria-hidden="true">A</span><span class="sr-only">${esc(label)}</span></label>`).join('')}</div>
    <p class="set-sample">${esc(t.textSample)}</p>
   </fieldset>
  </div>
  <div class="set-pane set-voice" data-pane="voice" hidden data-lang="${(LANG_META[lang] || LANG_META.en).voice}" data-auto="${esc(t.voiceAuto)}" data-none="${esc(t.voiceNone)}" data-sample="${esc(t.voiceSample)}">
   <ul class="set-group">
    <li class="set-row set-voice-row"><label for="set-voice-in" class="set-t">${esc(t.voice)}</label><select id="set-voice-in" class="set-select"><option value="">${esc(t.voiceAuto)}</option></select></li>
    <li class="set-row"><button type="button" class="set-voice-try">${icon.speaker18}<span>${esc(t.voiceTry)}</span></button></li>
   </ul>
   <p class="set-foot set-voice-none" hidden>${esc(t.voiceNone)}</p>
   <p class="set-foot">${esc(t.voiceNote)}</p>
   <h3 class="set-gh">${esc(t.voiceGuideTitle)}</h3>
   <ul class="set-guide">${t.voiceGuide.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
  </div>
  <div class="set-pane prof-pane" data-pane="prof" hidden data-saved="${esc(t.profSaved)}" data-general="${esc(t.profGeneralSaved)}">
   <p class="set-foot prof-lead">${esc(t.profLead)}</p>
   ${profList(t, 'pset')}
   <p class="set-foot">${esc(t.profNote)}</p>
  </div>
  <div class="set-pane tabs-ed" data-pane="tabs" hidden data-up="${esc(t.moveUp)}" data-down="${esc(t.moveDown)}" data-moved="${esc(t.tabsMoved)}">
   <h3 class="set-gh">${esc(t.tabsInBar)}</h3>
   <ol class="set-group tabs-bar">${TABS.map((k) => `<li data-k="${k}">${tile(TAB_TONE[k], tabIcon(k))}<span class="set-t">${esc(tabLabel(t, k, true))}</span><button type="button" class="icon-btn tab-up" aria-label="${esc(t.moveUp.replace('{x}', tabLabel(t, k, true)))}">${icon.up}</button><button type="button" class="icon-btn tab-down" aria-label="${esc(t.moveDown.replace('{x}', tabLabel(t, k, true)))}">${icon.down}</button></li>`).join('')}</ol>
   <h3 class="set-gh">${esc(t.tabsInMore)}</h3>
   <ol class="set-group tabs-more"></ol>
   <p class="set-foot">${esc(t.tabsHint)}</p>
   <button type="button" class="set-reset">${esc(t.tabsReset)}</button>
   <p class="sr-only tabs-live" aria-live="polite"></p>
  </div>
 </div>
</dialog>`;
  // Which top-level section this page belongs to. Articles and tag pages belong to the news section.
  const home = `/${lang}/`;
  const secOf = (p) => {
    for (const k of ['dev', 'health', 'ratings', 'search', 'favs', 'inbox', 'about', 'orgs', 'daily', 'weekly', 'glossary', 'timeline', 'privacy', 'upcoming']) if (p.startsWith(`/${lang}/${SLUGS[k][lang]}`)) return k;
    return 'news';
  };
  // A page can name its section when the path alone does not say it (a developer article lives under /a/).
  const section = sectionHint || secOf(path);
  const isRoot = path === home || ['search', ...TABS].some((k) => k !== 'news' && path === `/${lang}/${SLUGS[k][lang]}`);
  const hrefOf = (k) => (k === 'news' ? home : `/${lang}/${SLUGS[k][lang]}`);
  // aria-current="page" only on the exact page; a section that is merely active gets the class.
  const cur = (k) => (path === hrefOf(k) || (k === 'search' && section === 'search') ? ' aria-current="page"' : '') + (section === k ? ' class="on"' : '');
  // Every section that can sit in the tab bar; the reader's order (prefs.js) decides which four show there.
  const navLink = (k) => `<a href="${hrefOf(k)}" data-k="${k}"${cur(k)}>${esc(tabLabel(t, k, false))}</a>`;
  const tab = (k) => `<a href="${hrefOf(k)}" data-k="${k}"${cur(k)}>${tabIcon(k)}<span>${esc(tabLabel(t, k, false))}</span></a>`;
  const moreItem = (k) => `<li data-k="${k}"><a class="set-nav${section === k ? ' on' : ''}" href="${hrefOf(k)}"${path === hrefOf(k) ? ' aria-current="page"' : ''}>${tile(TAB_TONE[k], tabIcon(k))}<span class="set-t">${esc(tabLabel(t, k, true))}</span>${icon.chev}</a></li>`;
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
<style id="tabs-css"></style>
<script src="/prefs.js?v=6"></script>
<link rel="stylesheet" href="/styles.css?v=42">
<script src="/app.js?v=36" defer></script>${beacon(env)}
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
      ${TABS.map(navLink).join('\n      ')}
      <div class="more-wrap">
        <button type="button" class="nav-more" aria-expanded="false" aria-controls="more-menu">${esc(t.more)}${icon.chevDown}</button>
        <div class="more-menu glass" id="more-menu" hidden>
          <ul>${TABS.map(moreItem).join('')}</ul>
          <button type="button" class="more-edit">${tile('teal', icon.grid)}<span class="set-t">${esc(t.editTabs)}</span></button>
        </div>
      </div>
    </nav>
    <div class="top-tools">
      <a class="nav-search" href="${hrefOf('search')}"${cur('search')} aria-label="${esc(t.search)}">${icon.search}<span class="nav-search-t">${esc(t.search)}</span></a>
      <button type="button" class="install-btn" hidden aria-label="${esc(t.installShort)}" title="${esc(t.install)}">${icon.install}<span class="install-t">${esc(t.installShort)}</span></button>
      <a class="icon-btn nav-inbox" href="/${lang}/${SLUGS.inbox[lang]}"${path === `/${lang}/${SLUGS.inbox[lang]}` ? ' aria-current="page"' : ''} aria-label="${esc(t.inbox)}" title="${esc(t.inbox)}" data-label="${esc(t.inbox)}" data-unread="${esc(t.inboxUnread)}" hidden>${BELL}<span class="inbox-n" aria-hidden="true" hidden></span></a>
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
    <span class="foot-links"><a href="/${lang}/${SLUGS.about[lang]}"${cur('about')}>${esc(t.about)}</a> · <a href="/${lang}/${SLUGS.privacy[lang]}">${esc(t.privacy)}</a> · <a href="/${lang}/rss.xml">${esc(t.rss)}</a> · <a href="/sitemap.xml">Sitemap</a><span class="install-foot" hidden> · <button type="button" class="linkish install-open">${esc(t.installShort)}</button></span></span>
  </div>
</footer>
<div class="push-ask glass" role="dialog" aria-labelledby="push-ask-h" aria-describedby="push-ask-p" hidden>
  <h2 id="push-ask-h">${esc(t.pushAskTitle)}</h2>
  <p id="push-ask-p">${esc(t.pushAskText)} <span class="push-ask-note">${esc(t.pushAskNote)}</span></p>
  <div class="consent-btns"><button type="button" class="btn push-ask-no">${esc(t.pushAskNo)}</button><button type="button" class="btn push-ask-yes">${esc(t.pushAskYes)}</button></div>
</div>
<dialog class="sheet prof-sheet" id="prof-sheet" aria-labelledby="prof-h" aria-describedby="prof-p">
 <form class="sheet-card glass prof-card" method="dialog">
  <h2 id="prof-h">${esc(t.profTitle)}</h2>
  <p id="prof-p">${esc(t.profLead)}</p>
  ${profList(t, 'pfirst')}
  <p class="prof-note">${esc(t.profNote)}</p>
  <div class="consent-btns"><button type="submit" class="btn" value="skip">${esc(t.profSkip)}</button><button type="submit" class="btn prof-go" value="save">${esc(t.profSave)}</button></div>
 </form>
</dialog>
<div class="consent glass" role="region" aria-label="${esc(t.consentLabel)}" hidden>
  <p>${esc(t.consentText)} <a href="/${lang}/${SLUGS.privacy[lang]}">${esc(t.consentMore)}</a></p>
  <div class="consent-btns"><button type="button" class="btn consent-no">${esc(t.consentNo)}</button><button type="button" class="btn consent-yes">${esc(t.consentYes)}</button></div>
</div>
<nav class="tabbar glass" aria-label="${esc(t.tabs)}">
  ${TABS.map(tab).join('\n  ')}
  <button type="button" class="tab-more" aria-haspopup="dialog" aria-controls="more-sheet">${icon.more}<span>${esc(t.more)}</span></button>
</nav>
<dialog class="sheet more-sheet" id="more-sheet" aria-labelledby="more-h">
 <div class="sheet-card glass set-card">
  <div class="set-head"><button type="button" class="set-back more-edit-btn">${esc(t.edit)}</button><h2 id="more-h">${esc(t.more)}</h2><button type="button" class="icon-btn more-x" aria-label="${esc(t.close)}" title="${esc(t.close)}">${icon.close}</button></div>
  <ul class="set-group more-list">${TABS.map(moreItem).join('')}</ul>
 </div>
</dialog>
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
<div class="toast glass" role="status" aria-live="polite" data-add="${esc(t.favAdd)}" data-remove="${esc(t.favRemove)}" data-added="${esc(t.favAdded)}" data-removed="${esc(t.favRemoved)}" data-first="${esc(t.favFirst)}" data-follow-new="${esc(t.followTabNew)}" data-lang="${lang}" hidden><span class="toast-t"></span><button type="button" class="toast-x">${esc(t.gotIt)}</button></div>
</body>
</html>`;
}

// "Breaking" is a label for the first 72 hours; after that a breaking story is listed like any other
// (the article page itself keeps the label).
export const isFreshBreaking = (a, now = Date.now()) => a.kind === 'breaking' && now - Date.parse(a.published_at) < 72 * 3600e3;

export function card(a, lang, featured = false, h = 'h2') {
  const t = T[lang];
  const tagChips = (a.tags || []).slice(0, 3).map((g) => `<a class="chip" href="/${lang}/tag/${esc(g.slug)}">${esc(tagName(g, lang))}</a>`).join('');
  return `<article class="card${featured ? ' featured' : ''}" data-story="${esc(a.story_id || '')}"${a.created_at ? ` data-c="${esc(a.created_at)}"` : ''}>
  <a class="cover" href="/${lang}/a/${esc(a.slug)}" tabindex="-1" aria-hidden="true"><img src="/cover/${esc(a.id)}.svg" alt="" loading="${featured ? 'eager' : 'lazy'}" width="1200" height="630"></a>
  <div class="card-body">
    <div class="meta">
      ${isFreshBreaking(a) ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}
      ${a.is_development ? `<span class="badge dev">${esc(t.development)}</span>` : ''}
      ${a.format === 'reaction' ? `<span class="badge react">${esc(t.reaction)}</span>` : ''}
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

export function slider(rowsIn, lang) {
  const t = T[lang];
  const n = rowsIn.length;
  // Profiles (docs/PROFILES.md): every reader gets this same cached HTML. data-aud says who a story is for and
  // data-top marks the day's biggest stories (see below), which stay first for everyone.
  // public/app.js reorders the rest on the device for the reader's interests; the server never sees the choice.
  // The two top stories also come first here, so the page reads the same with or without JavaScript.
  // "Biggest" = featured_rank 50 or more (major or breaking, docs/EDITORIAL.md), at most two; on a day with none,
  // the newest featured story is the one that stays first.
  // Rows arrive in heat order (src/worker.js featuredArticles). Only actively featured stories (a.hot) can be "big";
  // a big story from days ago keeps its place in the heat order but is not pinned first.
  const big = rowsIn.map((a, i) => [Number(a.featured_rank) || 0, i, Number(a.hot) || 0]).filter((x) => x[2] && x[0] >= 50).sort((x, y) => y[0] - x[0] || x[1] - y[1]).slice(0, 2).map((x) => x[1]);
  const topIdx = new Set(big.length ? big : n ? [0] : []);
  const rows = rowsIn.filter((a, i) => topIdx.has(i)).concat(rowsIn.filter((a, i) => !topIdx.has(i)));
  const top = new Set([...Array(topIdx.size).keys()]);
  const slides = rows.map((a, i) => `<div class="slide" id="slide-${i + 1}" role="group" aria-roledescription="${esc(t.slide)}" aria-label="${i + 1} / ${n}" data-aud="${esc(audienceOf(a))}" data-story="${esc(a.story_id || '')}"${a.created_at ? ` data-c="${esc(a.created_at)}"` : ''}${top.has(i) ? ' data-top="1"' : ''}>
    <a class="slide-cover" href="/${lang}/a/${esc(a.slug)}" tabindex="-1" aria-hidden="true"><img src="/cover/${esc(a.id)}.svg" alt="" width="1200" height="630" loading="${i === 0 ? 'eager' : 'lazy'}"></a>
    <div class="slide-body">
      <div class="meta">
        ${isFreshBreaking(a) ? `<span class="badge hot">${esc(t.breaking)}</span>` : ''}
        ${a.is_development ? `<span class="badge dev">${esc(t.development)}</span>` : ''}
        ${a.format === 'reaction' ? `<span class="badge react">${esc(t.reaction)}</span>` : ''}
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
