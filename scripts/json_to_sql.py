#!/usr/bin/env python3
"""Turn an articles JSON file (see data/*.json) into idempotent D1 SQL.
Usage: python3 scripts/json_to_sql.py data/seed.json > out.sql"""
import json, sys

def q(v):
    if v is None:
        return 'NULL'
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"

def main(path):
    items = json.load(open(path, encoding='utf-8'))
    out = []
    for a in items:
        out.append(f"INSERT OR IGNORE INTO stories (id) VALUES ({q(a['story_id'])});")
        out.append("INSERT OR IGNORE INTO articles (id, slug, story_id, kind, is_development, primary_url, organization, published_at) VALUES ("
                   + ", ".join(q(x) for x in [a['id'], a['id'], a['story_id'], a['kind'], a['is_development'], a['primary_url'], a['organization'], a['published_at']]) + ");")
        if a.get('audience'):  # interest profiles, docs/PROFILES.md (needs migration 0015)
            out.append(f"UPDATE articles SET audience = {q(a['audience'])} WHERE id = {q(a['id'])};")
        for lang in ('tr', 'en', 'de'):
            if lang not in a:
                continue
            t = a[lang]
            out.append("INSERT OR REPLACE INTO article_i18n (article_id, lang, title, summary, body) VALUES ("
                       + ", ".join(q(x) for x in [a['id'], lang, t['title'], t['summary'], t['body']]) + ");")
        for i, tag in enumerate(a['tags']):
            out.append(f"INSERT OR IGNORE INTO article_tags (article_id, tag_slug, position) VALUES ({q(a['id'])}, {q(tag)}, {i});")
        for i, s in enumerate(a['sources']):
            out.append("INSERT OR IGNORE INTO sources (article_id, url, title, publisher, kind, lang, position) VALUES ("
                       + ", ".join(q(x) for x in [a['id'], s['url'], s['title'], s['publisher'], s['kind'], s.get('lang', 'en'), i]) + ");")
    print("\n".join(out))

if __name__ == '__main__':
    main(sys.argv[1])
