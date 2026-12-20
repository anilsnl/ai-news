// Keyword search over the search_fts table (migrations/0004_search.sql). Free tier only: plain D1 FTS5 with BM25.
import { esc } from './render.js';

const MAX_TERMS = 8;

// Same folding as the triggers in 0004_search.sql. FTS5's unicode61 tokenizer does the rest (case, diacritics).
export const foldQuery = (s) => String(s || '').normalize('NFC').replace(/[ıİ]/g, 'i').replace(/ß/g, 'ss');

export function terms(q) {
  const out = [];
  for (const m of foldQuery(q).matchAll(/[\p{L}\p{N}]+/gu)) {
    const tok = m[0];
    if (tok.length < 2 && !/\d/.test(tok)) continue;
    if (!out.includes(tok)) out.push(tok);
    if (out.length >= MAX_TERMS) break;
  }
  return out;
}

// Every term is a quoted prefix query, so user input can never become FTS5 syntax.
const ftsExpr = (ts, op) => ts.map((x) => `"${x.replace(/"/g, '')}"*`).join(` ${op} `);

const COLS = `a.id, a.slug, a.story_id, a.kind, a.is_development, a.organization, a.published_at, a.primary_url, a.format, i.title, i.summary`;

async function run(env, lang, expr, tag, limit, offset) {
  const tagFilter = tag ? ' AND EXISTS (SELECT 1 FROM article_tags x WHERE x.article_id = a.id AND x.tag_slug = ?5)' : '';
  const stmt = env.DB.prepare(`SELECT ${COLS} FROM search_fts f
      JOIN articles a ON a.id = f.article_id AND a.status = 'published'
      JOIN article_i18n i ON i.article_id = a.id AND i.lang = f.lang
    WHERE search_fts MATCH ?1 AND f.lang = ?2${tagFilter}
    ORDER BY bm25(search_fts, 0, 0, 8.0, 3.0, 1.0), a.published_at DESC LIMIT ?3 OFFSET ?4`);
  const { results } = await (tag ? stmt.bind(expr, lang, limit, offset, tag) : stmt.bind(expr, lang, limit, offset)).all();
  return results;
}

/** Returns { terms, rows, hasMore, loose }. All words must match; if nothing does, any word may match (loose). */
export async function search(env, lang, q, { tag = null, page = 1, limit = 20 } = {}) {
  const ts = terms(q);
  if (!ts.length) return { terms: ts, rows: [], hasMore: false, loose: false };
  const offset = (page - 1) * limit;
  let loose = false;
  let rows = await run(env, lang, ftsExpr(ts, 'AND'), tag, limit + 1, offset);
  if (!rows.length && ts.length > 1 && page === 1) {
    rows = await run(env, lang, ftsExpr(ts, 'OR'), tag, limit + 1, offset);
    loose = rows.length > 0;
  }
  return { terms: ts, rows: rows.slice(0, limit), hasMore: rows.length > limit, loose };
}

// One folded character per original character, so match positions map back onto the original text.
const foldChar = (c) => {
  if (c === 'ı' || c === 'İ') return 'i';
  if (c === 'ß') return 's';
  const base = c.normalize('NFD').replace(/\p{M}/gu, '');
  return (base || c).toLowerCase()[0] || c;
};

/** Escapes text and wraps word-start matches of the search terms in <mark>. */
export function highlight(text, ts) {
  const chars = Array.from(String(text || ''));
  if (!ts.length) return esc(chars.join(''));
  const folded = chars.map(foldChar).join('');
  const needles = ts.map((x) => Array.from(x).map(foldChar).join('')).filter(Boolean);
  const marks = new Array(chars.length).fill(false);
  const isWord = (c) => /[\p{L}\p{N}]/u.test(c || '');
  for (const n of needles) {
    let from = 0;
    for (;;) {
      const at = folded.indexOf(n, from);
      if (at < 0) break;
      if (!isWord(folded[at - 1])) for (let k = at; k < at + n.length; k++) marks[k] = true;
      from = at + 1;
    }
  }
  let out = '';
  let open = false;
  chars.forEach((c, k) => {
    if (marks[k] && !open) { out += '<mark>'; open = true; }
    if (!marks[k] && open) { out += '</mark>'; open = false; }
    out += esc(c);
  });
  return open ? `${out}</mark>` : out;
}
