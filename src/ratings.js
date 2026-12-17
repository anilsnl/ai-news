import { LANG_META } from './i18n.js';
import { esc, fmtDate } from './render.js';
import { BOARDS, CAT_SEP } from './feeds.js';
import { releasesForRatings, matchesRelease, timelinePath } from './releases.js';

export const BOARD_NAMES = {
  'lmarena-text':   { tr: 'Metin ve sohbet', en: 'Text and chat', de: 'Text und Chat' },
  'lmarena-webdev': { tr: 'Web geliştirme', en: 'Web development', de: 'Webentwicklung' },
  'lmarena-vision': { tr: 'Görsel anlama', en: 'Vision', de: 'Bildverständnis' },
  'lmarena-search': { tr: 'Web aramalı yanıt', en: 'Search-grounded answers', de: 'Antworten mit Websuche' },
  'lmarena-docs':   { tr: 'Belgeyle çalışma', en: 'Working with documents', de: 'Arbeit mit Dokumenten' },
  'lmarena-t2i':    { tr: 'Metinden görsel üretimi', en: 'Text to image', de: 'Text zu Bild' },
  'lmarena-edit':   { tr: 'Görsel düzenleme', en: 'Image editing', de: 'Bildbearbeitung' },
  'lmarena-t2v':    { tr: 'Metinden video', en: 'Text to video', de: 'Text zu Video' },
  'lmarena-i2v':    { tr: 'Görselden video', en: 'Image to video', de: 'Bild zu Video' },
};

// Category names for the per-category lists. Unknown categories fall back to the dataset's own name, in English.
const CAT_NAMES = {
  coding: { tr: 'Kodlama', en: 'Coding', de: 'Programmieren' },
  math: { tr: 'Matematik', en: 'Maths', de: 'Mathematik' },
  hard_prompts: { tr: 'Zor sorular', en: 'Hard prompts', de: 'Schwierige Fragen' },
  hard_prompts_english: { tr: 'Zor sorular (İngilizce)', en: 'Hard prompts (English)', de: 'Schwierige Fragen (Englisch)' },
  creative_writing: { tr: 'Yaratıcı yazarlık', en: 'Creative writing', de: 'Kreatives Schreiben' },
  instruction_following: { tr: 'Talimatlara uyma', en: 'Instruction following', de: 'Anweisungen befolgen' },
  longer_query: { tr: 'Uzun sorular', en: 'Longer queries', de: 'Lange Anfragen' },
  multiturn: { tr: 'Çok turlu sohbet', en: 'Multi-turn', de: 'Mehrere Runden' },
  expert: { tr: 'Uzman soruları', en: 'Expert prompts', de: 'Expertenfragen' },
  multi_turn: { tr: 'Çok turlu sohbet', en: 'Multi-turn', de: 'Mehrere Runden' },
  industry_software_and_it_services: { tr: 'Alan: yazılım ve BT', en: 'Field: software and IT', de: 'Bereich: Software und IT' },
  industry_mathematical: { tr: 'Alan: matematik', en: 'Field: mathematics', de: 'Bereich: Mathematik' },
  industry_life_and_physical_and_social_science: { tr: 'Alan: bilim', en: 'Field: science', de: 'Bereich: Wissenschaft' },
  industry_medicine_and_healthcare: { tr: 'Alan: tıp ve sağlık', en: 'Field: medicine and health', de: 'Bereich: Medizin und Gesundheit' },
  industry_legal_and_government: { tr: 'Alan: hukuk ve kamu', en: 'Field: law and government', de: 'Bereich: Recht und Verwaltung' },
  industry_business_and_management_and_financial_operations: { tr: 'Alan: iş ve finans', en: 'Field: business and finance', de: 'Bereich: Wirtschaft und Finanzen' },
  industry_writing_and_literature_and_language: { tr: 'Alan: yazı ve edebiyat', en: 'Field: writing and literature', de: 'Bereich: Schreiben und Literatur' },
  industry_entertainment_and_sports_and_media: { tr: 'Alan: eğlence, spor ve medya', en: 'Field: entertainment, sport and media', de: 'Bereich: Unterhaltung, Sport und Medien' },
  non_english: { tr: 'İngilizce dışı diller', en: 'Non-English', de: 'Nicht-Englisch' },
  english: { tr: 'İngilizce', en: 'English', de: 'Englisch' },
  german: { tr: 'Almanca', en: 'German', de: 'Deutsch' },
  french: { tr: 'Fransızca', en: 'French', de: 'Französisch' },
  spanish: { tr: 'İspanyolca', en: 'Spanish', de: 'Spanisch' },
  italian: { tr: 'İtalyanca', en: 'Italian', de: 'Italienisch' },
  portuguese: { tr: 'Portekizce', en: 'Portuguese', de: 'Portugiesisch' },
  russian: { tr: 'Rusça', en: 'Russian', de: 'Russisch' },
  polish: { tr: 'Lehçe', en: 'Polish', de: 'Polnisch' },
  turkish: { tr: 'Türkçe', en: 'Turkish', de: 'Türkisch' },
  chinese: { tr: 'Çince', en: 'Chinese', de: 'Chinesisch' },
  japanese: { tr: 'Japonca', en: 'Japanese', de: 'Japanisch' },
  korean: { tr: 'Korece', en: 'Korean', de: 'Koreanisch' },
  arabic: { tr: 'Arapça', en: 'Arabic', de: 'Arabisch' },
  hindi: { tr: 'Hintçe', en: 'Hindi', de: 'Hindi' },
};
const CAT_ORDER = Object.keys(CAT_NAMES);
const catName = (c, lang) => CAT_NAMES[c]?.[lang] || CAT_NAMES[c]?.en || null;
const catSort = (a, b) => {
  const ia = CAT_ORDER.indexOf(a), ib = CAT_ORDER.indexOf(b);
  return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b);
};

const ORG = { openai: 'OpenAI', google: 'Google', anthropic: 'Anthropic', meta: 'Meta', xai: 'xAI', deepseek: 'DeepSeek', alibaba: 'Alibaba',
  mistral: 'Mistral', zhipu: 'Zhipu AI', moonshot: 'Moonshot AI', amazon: 'Amazon', microsoft: 'Microsoft', nvidia: 'NVIDIA', tencent: 'Tencent',
  bytedance: 'ByteDance', minimax: 'MiniMax', cohere: 'Cohere', ibm: 'IBM', baidu: 'Baidu', 'black forest labs': 'Black Forest Labs' };
const orgName = (o) => ORG[String(o || '').toLowerCase()] || o || '';

const L = {
  tr: {
    title: 'Yapay zeka sıralamaları',
    intro: 'Bu sayfa, verisi açık lisansla yayımlanan model sıralamalarını gösterir. Puanlar LMArena\'dan gelir: insanlar aynı soruya verilen iki yanıtı, hangi modelden geldiğini bilmeden karşılaştırıp oylar. Puan ne kadar yüksekse model o kadar çok tercih edilmiştir. Güven aralıkları çakışan modeller pratikte başa baş sayılır.',
    rank: 'Sıra', model: 'Model', org: 'Kuruluş', score: 'Puan', ci: 'güven aralığı', votes: 'Oy', license: 'Lisans', open: 'Açık',
    proprietary: 'Kapalı', published: 'Sıralamanın yayın tarihi', empty: 'Sıralama verisi henüz alınmadı. Veri günde iki kez yenilenir.',
    boards: 'Sıralamalar', data: 'Veri', dataText: 'LMArena liderlik veri seti (Hugging Face)', changes: 'Sıralar, puanlar ve oy sayıları değiştirilmeden gösterilir; puanlar yuvarlanmıştır. Model ve kuruluş adları veri setindeki gibidir.',
    others: 'Diğer sıralamalar', othersNote: 'Aşağıdaki sıralamaların verisi bu sitede kopyalanmaz; güncel sonuçlar için kendi sayfalarına bakın.',
    tableNote: 'Tablo yatay kaydırılabilir', showAll: 'Tümünü göster', showLess: 'İlk 10’u göster',
    timelineLink: 'Model takvimi', openOnly: 'Yalnızca açık modeller', noOpen: 'Bu sıralamada ilk 25 içinde açık lisanslı model yok.', cats: 'Kategoriye göre', catPick: 'Kategori', catNote: 'Aynı oylar, yalnızca seçilen türdeki sorular sayılarak. Her kategoride ilk 10 model.',
  },
  en: {
    title: 'AI ratings',
    intro: 'This page shows model leaderboards whose data is published under an open licence. Scores come from LMArena: people compare two answers to the same prompt without knowing which model wrote them, and vote. A higher score means the model was preferred more often. Models whose confidence intervals overlap are effectively tied.',
    rank: 'Rank', model: 'Model', org: 'Organisation', score: 'Score', ci: 'confidence interval', votes: 'Votes', license: 'Licence', open: 'Open',
    proprietary: 'Proprietary', published: 'Leaderboard published', empty: 'No leaderboard data yet. Data is refreshed twice a day.',
    boards: 'Leaderboards', data: 'Data', dataText: 'LMArena leaderboard dataset (Hugging Face)', changes: 'Ranks, scores and vote counts are shown unchanged; scores are rounded. Model and organisation names are as in the dataset.',
    others: 'Other leaderboards', othersNote: 'Data from the leaderboards below is not copied to this site; see their own pages for current results.',
    tableNote: 'Table scrolls sideways', showAll: 'Show all', showLess: 'Show top 10',
    timelineLink: 'Model timeline', openOnly: 'Open models only', noOpen: 'No openly licensed model in the top 25 of this leaderboard.', cats: 'By category', catPick: 'Category', catNote: 'The same votes, counting only prompts of the chosen kind. Top 10 models per category.',
  },
  de: {
    title: 'KI-Ranglisten',
    intro: 'Diese Seite zeigt Modell-Ranglisten, deren Daten unter einer offenen Lizenz veröffentlicht werden. Die Werte stammen von LMArena: Menschen vergleichen zwei Antworten auf dieselbe Frage, ohne zu wissen, welches Modell sie geschrieben hat, und stimmen ab. Ein höherer Wert bedeutet, dass das Modell häufiger bevorzugt wurde. Modelle mit überlappenden Konfidenzintervallen liegen praktisch gleichauf.',
    rank: 'Rang', model: 'Modell', org: 'Organisation', score: 'Wert', ci: 'Konfidenzintervall', votes: 'Stimmen', license: 'Lizenz', open: 'Offen',
    proprietary: 'Proprietär', published: 'Rangliste veröffentlicht', empty: 'Noch keine Ranglistendaten. Die Daten werden zweimal täglich aktualisiert.',
    boards: 'Ranglisten', data: 'Daten', dataText: 'LMArena-Ranglisten-Datensatz (Hugging Face)', changes: 'Ränge, Werte und Stimmenzahlen werden unverändert gezeigt; die Werte sind gerundet. Modell- und Organisationsnamen wie im Datensatz.',
    others: 'Weitere Ranglisten', othersNote: 'Die Daten der folgenden Ranglisten werden nicht auf diese Website kopiert; aktuelle Ergebnisse finden Sie auf deren eigenen Seiten.',
    tableNote: 'Tabelle lässt sich seitlich scrollen', showAll: 'Alle zeigen', showLess: 'Top 10 zeigen',
    timelineLink: 'Modell-Zeitleiste', openOnly: 'Nur offene Modelle', noOpen: 'In den Top 25 dieser Rangliste ist kein offen lizenziertes Modell.', cats: 'Nach Kategorie', catPick: 'Kategorie', catNote: 'Dieselben Stimmen, gezählt nur für Fragen der gewählten Art. Top 10 Modelle je Kategorie.',
  },
};

const OTHERS = [
  { name: 'Artificial Analysis', url: 'https://artificialanalysis.ai/', tr: 'Kalite, hız ve fiyat karşılaştırması', en: 'Quality, speed and price comparison', de: 'Vergleich von Qualität, Tempo und Preis' },
  { name: 'SWE-bench', url: 'https://www.swebench.com/', tr: 'Gerçek GitHub hatalarını çözme başarısı', en: 'Success at fixing real GitHub issues', de: 'Erfolg beim Beheben echter GitHub-Issues' },
  { name: 'Epoch AI Benchmarking Hub', url: 'https://epoch.ai/', tr: 'Birçok testten derlenen bağımsız ölçümler', en: 'Independent results across many benchmarks', de: 'Unabhängige Ergebnisse aus vielen Benchmarks' },
  { name: 'OpenRouter Rankings', url: 'https://openrouter.ai/rankings', tr: 'Geliştiricilerin en çok kullandığı modeller', en: 'Models developers use most', de: 'Modelle, die Entwickler am meisten nutzen' },
  { name: 'LiveBench', url: 'https://livebench.ai/', tr: 'Sürekli yenilenen, ezberlenemeyen sorular', en: 'Regularly refreshed, contamination-limited questions', de: 'Regelmäßig erneuerte Fragen, die sich kaum auswendig lernen lassen' },
];

export async function ratingsPage(env, lang) {
  const l = L[lang] || L.en;
  const [{ results }, rels] = await Promise.all([
    env.DB.prepare('SELECT * FROM ratings ORDER BY board, rank').all(),
    releasesForRatings(env).catch(() => []),
  ]);
  // A model that is on the model timeline links to its entry there.
  const tl = timelinePath(lang);
  const modelCell = (m) => {
    const rel = rels.find((r) => matchesRelease(m, r));
    return rel ? `<a href="${tl}#${esc(rel.id)}">${esc(m)}</a>` : esc(m);
  };
  const by = new Map();
  for (const r of results) (by.get(r.board) || by.set(r.board, []).get(r.board)).push(r);
  const fmt = new Intl.NumberFormat(LANG_META[lang].locale);
  const boards = BOARDS.filter((b) => by.has(b.id));
  const nav = boards.length > 1 ? `<nav class="tagbar" aria-label="${esc(l.boards)}">${boards.map((b) => `<a class="chip" href="#${b.id}">${esc((BOARD_NAMES[b.id][lang] || BOARD_NAMES[b.id].en))}</a>`).join('')}</nav>` : '';
  // Per-category top 10s, shown under their board. One list at a time with JS (a select picks it); all without JS.
  const catsBlock = (id) => {
    const HIDE = new Set(['exclude_ties']); // a counting variant of the overall list, not a kind of prompt
    const cats = [...by.keys()].filter((k) => k.startsWith(id + CAT_SEP)).map((k) => k.slice(id.length + 1)).filter((c) => !HIDE.has(c)).sort(catSort);
    if (!cats.length) return '';
    const label = (c) => catName(c, lang) || c.replace(/_/g, ' ');
    const lists = cats.map((c, i) => {
      const rows = by.get(id + CAT_SEP + c);
      const known = Boolean(catName(c, lang));
      return `<div class="cat" data-cat="${esc(c)}"${i ? ' data-hide' : ''}>
    <h4${known ? '' : ' lang="en"'}>${esc(label(c))}</h4>
    <div class="table-wrap" role="region" aria-label="${esc(`${label(c)}. ${l.tableNote}`)}" tabindex="0"><table>
      <thead><tr><th scope="col">${esc(l.rank)}</th><th scope="col">${esc(l.model)}</th><th scope="col">${esc(l.org)}</th><th scope="col">${esc(l.score)}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr${r.license && !/proprietary/i.test(r.license) ? '' : ' data-closed'}><td class="num">${r.rank}</td><th scope="row" lang="en">${modelCell(r.model)}</th><td>${esc(orgName(r.organization))}</td><td class="num">${r.score != null ? fmt.format(Math.round(r.score)) : ''}</td></tr>`).join('')}</tbody>
    </table></div>
  </div>`;
    }).join('');
    return `<div class="cats">
    <h3>${esc(l.cats)}</h3>
    <p class="note">${esc(l.catNote)}</p>
    <label class="cat-pick" hidden>${esc(l.catPick)} <select>${cats.map((c) => `<option value="${esc(c)}"${catName(c, lang) ? '' : ' lang="en"'}>${esc(label(c))}</option>`).join('')}</select></label>
    ${lists}
  </div>`;
  };
  const sections = boards.map((b) => {
    const rows = by.get(b.id);
    const name = (BOARD_NAMES[b.id][lang] || BOARD_NAMES[b.id].en);
    const pub = rows[0]?.published;
    const tr = rows.map((r) => {
      const open = r.license && !/proprietary/i.test(r.license);
      const ci = r.score_upper != null && r.score_lower != null ? Math.round((r.score_upper - r.score_lower) / 2) : null;
      return `<tr${r.rank > 10 ? ' class="more"' : ''}${open ? '' : ' data-closed'}><td class="num">${r.rank}</td><th scope="row" lang="en">${modelCell(r.model)}</th><td>${esc(orgName(r.organization))}</td>
        <td class="num">${r.score != null ? fmt.format(Math.round(r.score)) : ''}${ci != null ? ` <span class="ci">±${ci}</span>` : ''}</td>
        <td class="num col-x">${r.votes != null ? fmt.format(r.votes) : ''}</td>
        <td class="col-x">${open ? `<span class="lic open">${esc(l.open)}</span> <span class="lic-name" lang="en">${esc(r.license)}</span>` : `<span class="lic">${esc(l.proprietary)}</span>`}</td></tr>`;
    }).join('');
    return `<section class="board" id="${b.id}" aria-labelledby="${b.id}-h">
  <h2 id="${b.id}-h">${esc(name)}</h2>
  <div class="table-wrap" role="region" aria-label="${esc(`${name}. ${l.tableNote}`)}" tabindex="0">
  <table>
    <caption>${esc(l.published)}: <time datetime="${esc(pub)}">${esc(fmtDate(pub, lang))}</time></caption>
    <thead><tr><th scope="col">${esc(l.rank)}</th><th scope="col">${esc(l.model)}</th><th scope="col">${esc(l.org)}</th><th scope="col">${esc(l.score)} <span class="ci">(± ${esc(l.ci)})</span></th><th scope="col" class="col-x">${esc(l.votes)}</th><th scope="col" class="col-x">${esc(l.license)}</th></tr></thead>
    <tbody>${tr}</tbody>
  </table>
  </div>
  ${rows.some((r) => r.license && !/proprietary/i.test(r.license)) ? '' : `<p class="no-open">${esc(l.noOpen)}</p>`}
  ${rows.length > 10 ? `<button type="button" class="board-more" hidden aria-expanded="false" data-all="${esc(`${l.showAll} (${rows.length})`)}" data-less="${esc(l.showLess)}">${esc(`${l.showAll} (${rows.length})`)}</button>` : ''}
${catsBlock(b.id)}
</section>`;
  }).join('');
  const last = results.filter((r) => !r.board.includes(CAT_SEP)).reduce((m, r) => (r.fetched_at > m ? r.fetched_at : m), '');
  const body = `<article class="story wide">
  <h1>${esc(l.title)}</h1>
  <p class="lead">${esc(l.intro)}</p>
  <p class="see-also"><a href="${tl}">${esc(l.timelineLink)}</a></p>
  ${nav}
  ${sections ? `<button type="button" class="open-only" aria-pressed="false" hidden>${esc(l.openOnly)}</button>` : ''}
  ${sections || `<p class="empty">${esc(l.empty)}</p>`}
  <section class="sources">
    <h2>${esc(l.data)}</h2>
    <p><a href="https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset" rel="noopener" target="_blank">${esc(l.dataText)}</a> · <a href="https://lmarena.ai/" rel="noopener" target="_blank">LMArena (lmarena.ai)</a> · <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener license" target="_blank">CC BY 4.0</a>${last ? ` · <time datetime="${esc(last)}">${esc(fmtDate(last, lang))}</time>` : ''}</p>
    <p class="note">${esc(l.changes)}</p>
  </section>
  <section class="sources">
    <h2>${esc(l.others)}</h2>
    <ul class="others">${OTHERS.map((o) => `<li><a href="${esc(o.url)}" rel="noopener" target="_blank">${esc(o.name)}</a><span class="pub">${esc(o[lang] || o.en)}</span></li>`).join('')}</ul>
    <p class="note">${esc(l.othersNote)}</p>
  </section>
</article>`;
  return { title: l.title, body };
}
