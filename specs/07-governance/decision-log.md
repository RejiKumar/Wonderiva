# Decision Log
| ID | Date | Decision | By |
|---|---|---|---|
| D-001 | 2026-11-25 | Evolve Mannvaasam repo into WONDERIVA; legacy specs archived | Owner |
| D-002 | 2026-11-25 | `specs/` replaces OpenSpec as source of truth | Owner |
| D-003 | 2026-11-25 | Local database only; remote Supabase untouched | Owner |
| D-004 | 2026-11-25 | Drop legacy daily reel cap; keep no-ads/no-comments/no-autoplay-chain rules (assumption, reversible) | Assumed |
| D-005 | 2026-11-25 | URL scheme `/:ui/...` (ui language prefix); content language is a separate query/filter `?cl=ta` | Assumed |
| D-006 | 2026-11-25 | All sample content is original/CC0 text & procedurally generated media, flagged `is_sample=true` | Assumed |
| D-007 | 2026-11-25 | Superseded Mannvaasam tests updated (title, root route, gradient ban, profile picker at /). Legacy ChildHome/scene files remain on disk, unrouted; deletion deferred to owner (auto-mode blocked bulk delete, no git history) | Assumed |
