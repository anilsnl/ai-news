// Read-aloud pronunciations. The site reads with the device's own voice (Web Speech), which often spells out or
// mispronounces English acronyms and brand names in Turkish and German text. Before text goes into a data-tts
// attribute, ttsButton() runs it through sayable(): each known term is replaced by how it should sound.
// Base list here; the routines add rows to the D1 table `pronunciations` (lang, term, say) when they add a glossary
// term or meet a new name (docs/DAILY.md, "Pronunciation"). A D1 row overrides the base entry for the same term.
import { snap } from './snap.js';

const BASE = {
  tr: {
    ChatGPT: 'Çet Ci Pi Ti', GPT: 'Ci Pi Ti', LLM: 'el el em', LLMs: 'el el emler', AGI: 'Ey Ci Ay', AI: 'Ey Ay', API: 'Ey Pi Ay',
    SDK: 'Es Di Key', GPU: 'Ci Pi Yu', CPU: 'Si Pi Yu', TPU: 'Ti Pi Yu', NPU: 'En Pi Yu', RAG: 'Rag', MoE: 'Em O İ', NLP: 'En El Pi',
    CLI: 'Si El Ay', MCP: 'Em Si Pi', AWS: 'Ey Dabılyu Es', OpenAI: 'Opın Ey Ay', xAI: 'Eks Ey Ay', NVIDIA: 'En Vidya',
    Nvidia: 'En Vidya', Anthropic: 'Antropik', DeepMind: 'Dip Maynd', Google: 'Gugıl', Microsoft: 'Maykrosoft', Claude: 'Klod',
    Gemini: 'Cemini', Llama: 'Lama', DeepSeek: 'Dip Sik', Qwen: 'Çuen', 'Hugging Face': 'Haging Feys', GitHub: 'Git Hab',
    arXiv: 'Arkayv', Copilot: 'Kopaylıt', Azure: 'Ejır', Apple: 'Epıl', Python: 'Paytın', PyTorch: 'Pay Torç', Codex: 'Kodeks',
    benchmark: 'bençmark', benchmarks: 'bençmarklar',
  },
  en: { arXiv: 'archive', Qwen: 'chwen', xAI: 'x A I', MoE: 'M O E', LLMs: 'L L Ms' },
  de: {
    ChatGPT: 'Tschätt Ge Pe Te', GPT: 'Ge Pe Te', LLM: 'El El Em', LLMs: 'El El Ems', AGI: 'A Ge I', API: 'A Pe I', SDK: 'Es De Ka',
    GPU: 'Ge Pe U', CPU: 'Ze Pe U', OpenAI: 'Open Eh Ei', xAI: 'X Eh Ei', NVIDIA: 'En Vidia', Nvidia: 'En Vidia',
    Anthropic: 'Änthropik', DeepMind: 'Diep Maind', DeepSeek: 'Diep Siek', Microsoft: 'Maikrosoft', Claude: 'Klohd',
    Gemini: 'Dschemini', Qwen: 'Tschwen', 'Hugging Face': 'Hagging Fäis', GitHub: 'Git Hab', arXiv: 'Archiv', Llama: 'Lama',
  },
};
const CACHE_MS = 10 * 60e3;
let extra = { at: 0, rows: {} };
const compiled = {};

// Load the routine-added rows (once per 10 minutes per Worker instance). Safe before the table exists.
export async function loadPron(env) {
  if (Date.now() - extra.at < CACHE_MS) return;
  const rows = {};
  try {
    // One site_cache row instead of the whole table on each uncached page (src/snap.js).
    const results = await snap(env, 'pron', 6 * 3600e3, async () => (await env.DB.prepare('SELECT lang, term, say FROM pronunciations LIMIT 2000').all()).results);
    for (const r of results) (rows[r.lang] ||= {})[r.term] = r.say;
  } catch (_) { /* table not there yet */ }
  extra = { at: Date.now(), rows };
  for (const k of Object.keys(compiled)) delete compiled[k];
}

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function rules(lang) {
  if (compiled[lang]) return compiled[lang];
  const all = { ...(BASE[lang] || {}), ...(extra.rows[lang] || {}) };
  // Longest first, so "ChatGPT" is replaced before "GPT". Words with a capital letter match their case exactly;
  // all-lowercase words match any case.
  compiled[lang] = Object.keys(all).filter((k) => k.trim() && all[k]).sort((a, b) => b.length - a.length).map((term) => {
    const cs = /\p{Lu}/u.test(term);
    const body = escRe(term.trim()).replace(/ /g, '\\s+');
    return [new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, cs ? 'gu' : 'giu'), all[term]];
  });
  return compiled[lang];
}

export function sayable(text, lang) {
  let s = String(text || '');
  // "GPT-5.1" -> "GPT 5.1": a hyphen between a word and a number is read as a word ("tire") by some voices.
  s = s.replace(/([\p{L}])-(?=\d)/gu, '$1 ');
  // Two steps, so a replacement is never itself matched by a later (shorter) term: mark each match with a
  // private-use character first, then swap the marks for the spoken form.
  const r = rules(lang);
  r.forEach(([re], i) => { s = s.replace(re, String.fromCharCode(0xE000 + i)); });
  return s.replace(/[\uE000-\uF8FF]/g, (c) => r[c.charCodeAt(0) - 0xE000]?.[1] ?? '');
}
