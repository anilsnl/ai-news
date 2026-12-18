#!/usr/bin/env python3
"""Turn a weekly digest JSON (see data/weekly/*.json and docs/WEEKLY.md) into a list of
[sql, params] pairs for the D1 query API, one statement per pair. Re-running replaces the digest.
Usage: python3 scripts/weekly_to_statements.py data/weekly/2026-w50.json > out.json"""
import json, sys

LANGS = ('tr', 'en', 'de')
THEMES = ('models', 'developers', 'safety', 'policy', 'research', 'industry')
PROFILES = ('dev', 'ai', 'health', 'biz')

def main(path):
    d = json.load(open(path, encoding='utf-8'))
    for l in LANGS:
        assert d['i18n'][l]['title'] and d['i18n'][l]['intro'], f'missing {l} text'
    st = [
        ["DELETE FROM weekly_digest_item_i18n WHERE digest_id = ?", [d['id']]],
        ["DELETE FROM weekly_digest_items WHERE digest_id = ?", [d['id']]],
        ["DELETE FROM weekly_digest_profiles WHERE digest_id = ?", [d['id']]],
        ["INSERT INTO weekly_digests (id, week_start, week_end, published_at, status) VALUES (?,?,?,?, 'draft') "
         "ON CONFLICT(id) DO UPDATE SET week_start=excluded.week_start, week_end=excluded.week_end, "
         "published_at=excluded.published_at, status='draft', updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now')",
         [d['id'], d['week_start'], d['week_end'], d['published_at']]],
    ]
    for l in LANGS:
        t = d['i18n'][l]
        st.append(["INSERT OR REPLACE INTO weekly_digest_i18n (digest_id, lang, title, intro) VALUES (?,?,?,?)", [d['id'], l, t['title'], t['intro']]])
    for i, it in enumerate(d['items']):
        assert it['theme'] in THEMES, it['theme']
        st.append(["INSERT INTO weekly_digest_items (digest_id, article_id, position, theme) VALUES (?,?,?,?)", [d['id'], it['article_id'], i, it['theme']]])
        for l in LANGS:
            st.append(["INSERT INTO weekly_digest_item_i18n (digest_id, article_id, lang, blurb) VALUES (?,?,?,?)", [d['id'], it['article_id'], l, it['blurb'][l]]])
    # Optional per-profile summaries: "profiles": {"dev": {"tr": {"title": .., "body": ..}, "en": .., "de": ..}, ...}
    for p, langs in (d.get('profiles') or {}).items():
        assert p in PROFILES, p
        for l in LANGS:
            t = langs[l]
            assert t['title'] and t['body'], f'missing {p}/{l} profile text'
            st.append(["INSERT OR REPLACE INTO weekly_digest_profiles (digest_id, profile, lang, title, body) VALUES (?,?,?,?,?)", [d['id'], p, l, t['title'], t['body']]])
    # last: make it visible only once every row is in place
    st.append(["UPDATE weekly_digests SET status = 'published', updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?", [d['id']]])
    print(json.dumps(st, ensure_ascii=False))

if __name__ == '__main__':
    main(sys.argv[1])
