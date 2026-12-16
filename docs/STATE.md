# State and changelog

Newest first. Update this file at the end of every work session so the next one can pick up without the chat history.

## 2026-12-16 (fifth batch, backfill, weekly digest, share, scale)

Done:
- Backfill of Nov 30 to Dec 13: 18 articles (31 in total), source dates, no duplicates (`data/backfill-2026-12-01-13.json`).
- Date rule: `published_at` is the official source's time (EDITORIAL.md). Fixed 7 existing dates. Lists, feeds and sitemaps newest first, ties by id.
- Slider only for articles published in the last 72 hours; `featured_until` counted from the source date. Breaking badge only for 72 hours.
- Page transition loading (iOS fix): blurred veil with spinner, painted before navigating (Dec 16, 19:40).
- Weekly digest (migration 0005, `src/weekly.js`, docs/WEEKLY.md): digest pages, archive, home card, tag-bar chip, footer link. Published 2026-w49 (Nov 30 to Dec 6) and 2026-w50 (Dec 7 to 13). The Sunday 17:47 routine writes the next ones.
- Share: one row of 44 pt icon buttons (system share, copy link, X, LinkedIn, WhatsApp, Telegram, email) with tooltips, names for screen readers and copy feedback.
- Tab bar: nearly opaque with a fade under it; page bottom padding so content never sits behind it.
- Scale: keyset pagination, new indexes, sitemaps in 2000-URL parts (see CLAUDE.md, Caching and limits).
- Service worker v10 precaches with `cache: 'reload'`; assets v=9.

- Developer articles (tag `developer`) now highlight the Developers tab: `layout()` takes an optional `section`.
- Home: the big weekly card is replaced by a slim notice above the tags for 7 days after a digest, closable per week (assets v=10, SW v11).

Open:
- Web push (Firebase) not built; handled outside this repo for now.

## 2026-12-16 (fourth batch, fixes and HIG review)

Done:
- Fixed the unstyled site after the 18:05 deploy: assets were uploaded without a content type. Deploy now sets types.
- Tab bar missing on the ratings page: stale edge-cached HTML from before the redesign. The edge cache key now includes the deploy version id, so a deploy refreshes all pages at once.
- iOS install: the share-sheet step was tried and removed (iOS's web share sheet has no Add to Home Screen). The steps sheet now points at Safari's own Share button (bottom on iPhone, top right on iPad). Assets v=7, service worker v8.
- Loading bar for page transitions (only after 150 ms) and launch screens for the installed app (iOS launch images, Android from the manifest).
- Independent Apple HIG review applied (see CLAUDE.md, UI rules). EN/DE bylines no longer show "ve diğerleri".
- axe: 0 violations on 17 page types and overlays.

Open:
- Developer articles still highlight the News tab. (Fixed in the fifth batch.)
- Web push (Firebase) not built; waiting on the owner's decision.

## 2026-12-16 (third batch, app-like UI)

Done:
- Read-aloud player has a visible close (×) button; closing hides the bar first, then stops speech (iOS resume-before-cancel, watchdog if onend never fires).
- Bottom tab bar on phones (News, Developers, Ratings, Search); About moved to the footer; back button inside the installed app.
- "Install as an app": one-tap on Chromium, steps sheet on iOS (Share → Add to Home Screen) and other Android browsers; hidden when installed; banner dismissal remembered 30 days.
- New original logo and icons (spark + signal arcs), `og.png` share image (was referenced but missing).
- Brand name and remaining strings per language (AI Haber / AI News / KI-News), per-language manifests, breadcrumb label.
- axe: 0 violations on 17 page types, also with banner, sheet and player shown.

## 2026-12-16 (second batch)

Done:
- Featured slider on the home page (`featured_until`, `featured_rank`), date-ordered list below it.
- PWA: manifest, icons, service worker with offline page.
- Ratings page from the LMArena dataset (CC BY 4.0), other leaderboards linked only.
- Open-source and developer feeds; per-run cap and variety rules in EDITORIAL.md.
- Licensed figures (`media`, `article_images`) with alt text and captions per language; read-aloud reads them.
- "Liquid glass" design (dark, AA contrast, reduced-transparency and reduced-motion fallbacks), language switcher with flags.
- German (`de`) everywhere: UI, slugs, hreflang, sitemaps, voice, tag names; 6 existing articles backfilled (`data/backfill-de.sql`).
- SEO: per-language meta, canonical, hreflang + x-default, Open Graph, Twitter, JSON-LD NewsArticle + BreadcrumbList, sitemap index + per-language sitemaps, robots.txt.
- Read-aloud player: play, pause, stop, speed 0.75x-2x saved on the device.
- "For developers" section (tag `developer`).
- Share (Web Share API + plain links, no trackers) and FTS5 search with highlighting; related articles by tag.
- Edge caching with `s-maxage`; `/api/recent` for dedup.
- Cloudflare Web Analytics (cookieless), noted on the about pages.
- Own cookieless daily unique-device counter (Dec 16 evening): `POST /api/hit` beacon, D1 tables `stat_*` (migration 0006), owner page `/stats`, cron rollup deletes daily ids. See docs/STATS.md.
- axe: 0 violations on 17 page types.

Open:
- The daily routine (08:33 and 20:33 Istanbul) must follow the new EDITORIAL.md: write tr/en/de, prefer developer stories, use `/api/recent`, set featured.
- Optional: connect the GitHub repo to Workers Builds so pushes deploy automatically (needs the Cloudflare GitHub app, owner's decision).

## 2026-12-16 (first release)

Site live at ai.senel.tr on Workers + D1 free tier, TR/EN, 6 seed articles, cron polling official feeds, daily routine writing articles.
