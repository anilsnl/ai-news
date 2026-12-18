// Reader profiles ("İlgi alanları"): who a story is for. The reader's choice is kept only in their browser
// (localStorage 'profile-v1', public/app.js); the server never knows it, so every page stays one cached HTML
// for everyone and the page reorders itself on the device. See docs/PROFILES.md.
//
// Keys, in the order the picker shows them. 'general' is not stored on stories: every story is for it.
export const PROFILES = ['general', 'dev', 'ai', 'health', 'biz'];
export const AUDIENCE_KEYS = ['dev', 'ai', 'health', 'biz'];

// Fallback when articles.audience is NULL (a story the routine has not marked yet): derive it from topic tags.
// The routine's own choice (docs/EDITORIAL.md "Audience") always wins.
const FROM_TAG = {
  developer: ['dev'], health: ['health'], policy: ['biz'], business: ['biz'],
  model: ['ai'], research: ['ai'], 'open-source': ['ai', 'dev'], agents: ['ai'], multimodal: ['ai'],
  science: ['ai'], hardware: ['ai'], robotics: ['ai'], safety: ['ai'], education: [], product: [],
};

// Returns the keys as a space-separated string, in order of fit, only known keys, no repeats.
export function audienceOf(row) {
  const out = [];
  const add = (k) => { if (AUDIENCE_KEYS.includes(k) && !out.includes(k)) out.push(k); };
  const own = String(row.audience || '').trim();
  if (own) own.split(/[\s,]+/).forEach(add);
  else {
    const tags = Array.isArray(row.tags) ? row.tags.map((g) => g.slug) : String(row.tag_slugs || '').split(/[\s,]+/);
    for (const t of tags) (FROM_TAG[t] || []).forEach(add);
  }
  return out.join(' ');
}
