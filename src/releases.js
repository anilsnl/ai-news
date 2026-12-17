// Model timeline: when each model came out, with the date from its maker's own announcement (table model_releases,
// notes in model_release_i18n). Linked both ways with the ratings page through ratings_match (name prefixes,
// separated by "|", compared with the model names in the ratings table).
import { SLUGS, LANG_META } from './i18n.js';
import { esc, fmtDate } from './render.js';

const L = {
  tr: { title: 'Model takvimi', intro: 'Hangi yapay zeka modeli ne zaman çıktı? Tarihler, modeli geliştiren kuruluşun kendi duyurusundan alınır. Takvim, sitede haberi yapılan model çıkışlarıyla birlikte büyür.',
    article: 'Haberimiz', source: 'Resmi duyuru', rank: 'Sıralamada', open: 'Açık ağırlık', empty: 'Henüz kayıt yok.',
    kinds: { text: 'Dil', image: 'Görsel', video: 'Video', audio: 'Ses', science: 'Bilim ve sağlık', special: 'Özel amaçlı' }, all: 'Tümü' },
  en: { title: 'Model timeline', intro: 'Which AI model came out when? Dates come from the maker\'s own announcement. The timeline grows with every model launch we report.',
    article: 'Our story', source: 'Official announcement', rank: 'In the ratings', open: 'Open weights', empty: 'No entries yet.',
    kinds: { text: 'Language', image: 'Image', video: 'Video', audio: 'Audio', science: 'Science and health', special: 'Special purpose' }, all: 'All' },
  de: { title: 'Modell-Zeitleiste', intro: 'Welches KI-Modell erschien wann? Die Daten stammen aus der Ankündigung des Herstellers. Die Zeitleiste wächst mit jedem Modellstart, über den wir berichten.',
    article: 'Unsere Meldung', source: 'Offizielle Ankündigung', rank: 'In den Ranglisten', open: 'Offene Gewichte', empty: 'Noch keine Einträge.',
    kinds: { text: 'Sprache', image: 'Bild', video: 'Video', audio: 'Audio', science: 'Wissenschaft und Gesundheit', special: 'Spezialmodell' }, all: 'Alle' },
};

export const timelinePath = (lang) => `/${lang}/${SLUGS.timeline[lang]}`;
const prefixes = (m) => String(m || '').split('|').map((x) => x.trim().toLowerCase()).filter(Boolean);
export const matchesRelease = (model, rel) => prefixes(rel.ratings_match).some((p) => String(model).toLowerCase().startsWith(p));

export async function releasesForRatings(env) {
  const { results } = await env.DB.prepare("SELECT id, ratings_match FROM model_releases WHERE ratings_match IS NOT NULL AND ratings_match != ''").all();
  return results;
}

export async function timelinePage(env, lang, boardNames, boards) {
  const l = L[lang] || L.en;
  const [{ results: rels }, { results: ranks }] = await Promise.all([
    env.DB.prepare(`SELECT r.*, n.note FROM model_releases r LEFT JOIN model_release_i18n n ON n.release_id = r.id AND n.lang = ?1
      ORDER BY r.released DESC, r.name`).bind(lang).all(),
    env.DB.prepare("SELECT board, rank, model FROM ratings WHERE board NOT LIKE '%~%'").all(),
  ]);
  const order = boards.map((b) => b.id);
  const best = (rel) => {
    let b = null;
    for (const r of ranks) {
      if (!matchesRelease(r.model, rel)) continue;
      if (!b || r.rank < b.rank || (r.rank === b.rank && order.indexOf(r.board) < order.indexOf(b.board))) b = r;
    }
    return b;
  };
  const ratingsPath = `/${lang}/${SLUGS.ratings[lang]}`;
  const month = new Intl.DateTimeFormat(LANG_META[lang].locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const groups = new Map();
  for (const r of rels) {
    const k = r.released.slice(0, 7);
    (groups.get(k) || groups.set(k, []).get(k)).push(r);
  }
  const kinds = Object.keys(l.kinds).filter((k) => rels.some((r) => r.kind === k));
  const filter = kinds.length > 1 ? `<div class="tagbar rel-filter" role="group" aria-label="${esc(l.title)}" hidden>
    <button type="button" class="chip on" data-kind="" aria-pressed="true">${esc(l.all)}</button>${kinds.map((k) => `<button type="button" class="chip" data-kind="${esc(k)}" aria-pressed="false">${esc(l.kinds[k])}</button>`).join('')}
  </div>` : '';
  const items = [...groups.entries()].map(([k, list]) => `<section class="rel-month" aria-labelledby="m-${k}">
    <h2 id="m-${k}">${esc(month.format(new Date(k + '-01T00:00:00Z')))}</h2>
    <ol class="rels">${list.map((r) => {
      const b = best(r);
      const name = b && (boardNames[b.board]?.[lang] || boardNames[b.board]?.en);
      return `<li class="rel" id="${esc(r.id)}" data-kind="${esc(r.kind)}">
      <time datetime="${esc(r.released)}">${esc(fmtDate(r.released + 'T12:00:00Z', lang))}</time>
      <div class="rel-body">
        <h3 lang="en">${esc(r.name)}</h3>
        <p class="rel-meta"><span class="org">${esc(r.organization || '')}</span>${l.kinds[r.kind] ? ` <span class="lic">${esc(l.kinds[r.kind])}</span>` : ''}${r.open_weights ? ` <span class="lic open">${esc(l.open)}</span>` : ''}</p>
        ${r.note ? `<p class="rel-note">${esc(r.note)}</p>` : ''}
        <p class="rel-links">${r.article_slug ? `<a href="/${lang}/a/${esc(r.article_slug)}">${esc(l.article)}</a> · ` : ''}<a href="${esc(r.source_url)}" rel="noopener" target="_blank">${esc(l.source)}</a>${b ? ` · <a href="${ratingsPath}#${esc(b.board)}">${esc(`${l.rank}: ${name} #${b.rank}`)}</a>` : ''}</p>
      </div>
    </li>`;
    }).join('')}</ol>
  </section>`).join('');
  const body = `<article class="story wide">
  <h1>${esc(l.title)}</h1>
  <p class="lead">${esc(l.intro)}</p>
  ${filter}
  ${items || `<p class="empty">${esc(l.empty)}</p>`}
</article>`;
  return { title: l.title, description: l.intro, body };
}
