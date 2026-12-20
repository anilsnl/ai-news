# Interest profiles ("İlgi alanları")

Added 2026-12-18 at the owner's request. A reader can say what interests them; the home page's featured slider, the default tab order and the weekly digest then follow it. A reader who never chooses gets the General profile and the site behaves exactly as before.

## The cost rule (owner's rule, do not break it)

Personalization must add **no server work per reader**. The owner said it plainly: caching must not suffer and costs must not grow.

- The choice lives only in the reader's browser (`localStorage`). It is never sent to the server, never in a cookie, never in a URL or query string.
- Every reader gets the **same cached HTML**. The server writes each story's audience into the page as `data-aud="dev ai"`; `public/app.js` reorders on the device.
- The cache key is **not** split by profile, and no route reads the profile. Never add `?profile=`, a `Vary` header, a cookie or an API call for it.
- Changing the profile makes **zero requests**: the page reorders in place.
- Effect measured on 2026-12-18 (jsdom test of prefs.js + app.js): picking, changing and clearing a profile made no network request; only the existing `/api/hit` and `/api/geo` page-load calls appeared. D1: the home query reads one more column per row (`audience`), no extra rows. The weekly page runs one more small query (`weekly_digest_profiles`, at most 4 rows per language) in parallel with the four it already ran, and only when its page is not cached (30 min TTL). Worker request count per page view is unchanged.

If a future feature needs per-reader data on the server, it is out of scope until the owner agrees.

## Profiles

| Key | Turkish | English | German | Stories it gets |
|---|---|---|---|---|
| `general` | Genel | General | Allgemein | everything; the default; not stored on stories |
| `dev` | Yazılım ve güvenlik | Software & security | Software & Sicherheit | developer tools, coding models, SDKs/APIs, releases of open-source tools, vulnerabilities, attacks, security research |
| `ai` | Yapay zeka profesyoneli | AI professional | KI-Fachleute | model launches, research papers, open weights, benchmarks, training/inference techniques, alignment research |
| `health` | Sağlık ve tıp | Health & medicine | Gesundheit & Medizin | AI in medicine, health care, biology aimed at health, public health |
| `biz` | İş ve düzenleme | Business & regulation | Wirtschaft & Regulierung | company moves, money, partnerships, compute deals, laws, regulators, policy, elections, standards |

Strings: `prof*` keys in `src/i18n.js` (`profNames`, `profDesc`). Law was folded into `biz` for now; a separate profile can be added later (see "Adding a profile").

## Where readers choose

- **Installed app (standalone):** on first launch, after the cookie/consent step, a one-screen sheet (`#prof-sheet`, `<dialog>`) asks "Seni en çok ne ilgilendiriyor?". Multi-select; "Atla" = General. It opens only when `profile-v1` is missing. The one-time notification question waits until this sheet is closed (`prof-done` event).
- **Website:** a small dismissible strip above the featured slider (`.prof-strip`, `profStrip()` in src/render.js) with "Seç" (opens the same sheet) and ×. Shown only when no profile is set and it was not dismissed (`prof-strip-x`).
- **Settings › İlgi alanları** (`.prof-pane`): the same list; changes apply at once with a short toast. Ticking General clears the others; ticking any other unticks General.

## Storage (browser only)

| Key | Value |
|---|---|
| `profile-v1` | JSON list of keys, e.g. `["dev","health"]`. `[]` = General chosen. Missing = never asked. |
| `prof-strip-x` | `1` once the website strip was dismissed |
| `tabs-v1` | (existing) the reader's own tab order; always wins over the profile's default |

`window.aiProfile` (app.js) has `read()`, `save(list)`, `score()`. Saving fires `profile-changed`, `slides-reordered` and, if there is no hand-made tab order, `tabs-changed`.

## Featured slider

1. The server marks the day's biggest stories with `data-top="1"`: actively featured stories with `featured_rank >= 50` (major or breaking, EDITORIAL.md "Featured"), at most two, highest rank first. On a day with none, the first story in heat order is the top. The slider always holds up to 10 stories in heat order (EDITORIAL.md "Featured", owner's rule 2026-12-20). The server already renders the tops first, so no-JS readers and General readers see the same order.
2. On the device the rest are sorted by score = how many of the reader's profiles appear in the story's `data-aud`, then by their original order (`data-o`). A story that fits two chosen profiles comes before one that fits one.
3. It is one DOM list moved in place, so a story can never appear twice, however many profiles match it. Slide ids, `aria-label`s ("1 / 6") and dots are renumbered, and the slider re-reads its slides on `slides-reordered`.

The top stories stay the same for everyone on purpose: the day's headline should not disappear for anyone.

## Default tab order

`public/prefs.js` (`PROF_TABS`) gives each profile a preferred first row:

| Profile | First tabs |
|---|---|
| dev | news, dev, timeline, favs |
| ai | news, timeline, ratings, dev |
| health | news, health, daily, favs |
| biz | news, orgs, weekly, favs |

With several profiles, each tab scores (list length − its index) per profile and the totals decide; `news` is always first; ties keep the normal `TABS` order; every tab stays reachable (the rest go to More). General = the normal `TABS` order. A hand-made order (`tabs-v1`) always wins; "Varsayılan sıraya dön" in Sekmeleri düzenle goes back to the profile's order.

## Weekly digest ("Kimin için özet?")

- The week page shows buttons: Genel plus each profile that has its own summary text or at least one matching story that week.
- General shows the digest intro and all stories. A profile shows its own short summary (`weekly_digest_profiles`: a heading and at most 5 sentences, owner's rule 2026-12-18) right under the buttons, then only the stories whose audience includes it; empty themes and their chips are hidden, counts update, a status line says "Bu ilgi alanına uyan N haber", and "Haftanın tüm haberleri (N)" goes back to General.
- It opens on the reader's first chosen profile. All profiles' texts are in the same cached page, so switching makes no request.
- A profile with matching stories but no text yet shows just the filtered list. The weekly routine writes the texts (docs/WEEKLY.md "Interest summaries").

## Data (D1)

- `articles.audience TEXT`: space-separated keys in order of fit, from `dev ai health biz` (migration 0015). Written by the daily routine for every new story (EDITORIAL.md "Audience"). NULL means "not set": the site then derives keys from the topic tags (`FROM_TAG` in `src/profiles.js`), so an unmarked story still sorts sensibly.
- `weekly_digest_profiles (digest_id, profile, lang, title, body)`: one short summary per profile and language, written by the weekly routine.
- The 64 stories that existed on 2026-12-18 were marked by hand in migration 0015.

## Code map

| Part | File |
|---|---|
| keys, tag fallback, `audienceOf()` | src/profiles.js |
| strip, picker list, Settings pane, first-run sheet, slider `data-aud`/`data-top` | src/render.js |
| `audience` in the article query, strip on the home page | src/worker.js |
| weekly profile texts, `data-aud` on rows, switcher markup | src/weekly.js |
| profile-based tab order | public/prefs.js |
| `aiProfile`, slide ordering, picker/strip/Settings logic, weekly switcher | public/app.js |
| styles (`.prof-*`, `.wk-prof`, `.wk-pb`) | public/styles.css |

## Adding a profile (e.g. law)

1. Add the key to `PROFILES`/`AUDIENCE_KEYS` and `FROM_TAG` in src/profiles.js, `PROF_ICON`/`PROF_TONE` in src/render.js, `PROF_TABS` in public/prefs.js, `profNames`/`profDesc` in all three languages.
2. New migration: recreate the CHECK on `weekly_digest_profiles.profile` (SQLite cannot alter a CHECK: create a new table, copy, rename) and mark existing stories.
3. Update this file, EDITORIAL.md "Audience" and WEEKLY.md "Interest summaries", bump asset versions, run axe.

## Testing

- jsdom behaviour test (picker, strip, Settings, slider order, tab base, weekly switcher, network calls): run prefs.js and app.js in jsdom against a page from `wrangler dev --local`; check `fetch`/`sendBeacon` calls stay at the page-load ones.
- In a real browser: `localStorage.removeItem('profile-v1')` brings back the strip; the installed app's sheet needs standalone mode.
