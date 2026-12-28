// Small precomputed results ("snapshots") kept in the D1 table site_cache, so a page reads one row instead of
// scanning tags or terms. Added 2026-12-28 after the free plan's daily D1 read limit (5M rows) was used up:
// popular tags, company tags and related stories were each scanning thousands of rows on every uncached page.
// See CLAUDE.md "Caching and limits".
//
// snap(env, key, maxAgeMs, compute): returns the stored value while it is younger than maxAgeMs, otherwise
// runs compute() (the old query), stores the result and returns it. A missing table or a failed write never
// breaks a page: the value is simply computed. Each Worker instance also keeps values for a minute.
const mem = new Map();
const MEM_MS = 60e3;

export async function snap(env, key, maxAgeMs, compute) {
  const m = mem.get(key);
  if (m && Date.now() - m.at < MEM_MS) return m.v;
  let row = null;
  try { row = await env.DB.prepare('SELECT value, updated_at FROM site_cache WHERE key = ?1').bind(key).first(); } catch (_) { /* table not there yet */ }
  if (row && Date.now() - Date.parse(row.updated_at) < maxAgeMs) {
    try { const v = JSON.parse(row.value); mem.set(key, { at: Date.now(), v }); return v; } catch (_) { /* bad row: recompute */ }
  }
  const v = await compute();
  await putSnap(env, key, v);
  mem.set(key, { at: Date.now(), v });
  return v;
}

export async function putSnap(env, key, v) {
  try {
    await env.DB.prepare(`INSERT INTO site_cache (key, value, updated_at) VALUES (?1, ?2, ?3)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).bind(key, JSON.stringify(v), new Date().toISOString()).run();
  } catch (e) { console.error('snap write', key, e?.message); }
}

// Marks the shared snapshots (not the per-article related lists) as old, so the next page recomputes them.
export async function expireSnaps(env) {
  mem.clear();
  await env.DB.prepare(`UPDATE site_cache SET updated_at = '1970-01-01T00:00:00Z' WHERE key NOT LIKE 'rel:%' AND key NOT LIKE 'sys:%'`).run();
}

// Schema the snapshots need. The same SQL is in migrations/0017_snapshots.sql; the cron runs it once per Worker
// instance as well, because on 2026-12-28 the index builds could not run while the daily read limit was used up.
export const SCHEMA_SQL = [
  'CREATE TABLE IF NOT EXISTS site_cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS idx_articles_created ON articles(created_at)',
  'CREATE INDEX IF NOT EXISTS idx_ratings_fetched ON ratings(fetched_at)',
];
let schemaOk = false;
export async function ensureSchema(env) {
  if (schemaOk) return;
  for (const sql of SCHEMA_SQL) await env.DB.prepare(sql).run();
  schemaOk = true;
}
