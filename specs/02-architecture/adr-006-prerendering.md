# ADR-006 — Prerendering for search-engine indexing (PROPOSED, awaiting owner approval)

Status: **Proposed.** Not implemented. ADR-005 (client-side SEO) stays in force until approved.
Requirement: SEO-1, I18N-7. Date: 2026-11-25.

## Context
The app is a client-rendered SPA. `lib/seo.ts` sets title, description, canonical, hreflang, JSON-LD and robots **after JavaScript runs**. Google renders JavaScript but late and with a budget; Bing and most social/link-preview crawlers and AI crawlers do not run it. Every URL initially returns the same `index.html` (generic title, empty `#root`). Unknown URLs return HTTP 200 (soft 404, mitigated by `noindex`). There are ~10 static route patterns × 9 languages plus one URL per catalogue item × 9 languages, and content lives in Supabase and changes through the CMS.

## Options
| | A. Keep SPA (status quo) | B. Build-time prerender of static routes only | C. Build-time prerender incl. catalogue (SSG) | D. SSR / edge rendering |
|---|---|---|---|---|
| Indexing of home/section pages | Delayed, JS-dependent | Good | Good | Good |
| Indexing of item pages | JS-dependent | JS-dependent | Good | Good |
| Content freshness after CMS publish | Instant | Instant | Needs rebuild/webhook | Instant |
| Build needs data access | No | No | **Yes: reads Supabase at build (credentials in CI)** | Runtime access |
| Added complexity | None | Low–medium (headless render step or small script; hydrate) | Medium–high | High; changes hosting model (server/edge), cost |
| Risk to child-safety/privacy posture | None | None | Build credentials exposure; unpublished content must never be fetched (anon key + RLS only) | New server attack surface |
| Bundle/perf impact | None | Better LCP on those pages; slightly larger HTML | Better LCP | Better TTFB, server cost |

## Recommendation
Stage it. **B first** (prerender the 10 route patterns × 9 languages, with correct `<title>`, description, canonical, hreflang, `lang`/`dir`, and a `noscript` summary), because it needs no build-time data, no new hosting model and no credentials. **Then C** using the anon key only (RLS guarantees only published rows) if search traffic for individual stories/songs matters, with a CMS-publish webhook to trigger rebuilds. Avoid D unless a server platform is adopted for other reasons.

Interim measures already in place (no approval needed): per-page client SEO, `noindex` on admin/search-with-query/404, sitemap generator (`npm run sitemap`) with localized URLs and hreflang, `robots.txt`, SPA fallback `_redirects`. The sitemap/robots files still contain the placeholder origin `https://wonderiva.example` — **set the real domain at deploy time**.

## Decision requested
Approve B (and optionally C). Cost: engineering time only; no paid service. Until approved, expect weaker non-Google indexing and no rich previews for item URLs.
