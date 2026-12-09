# Milestone plan: language reliability (R-19, R-18)

**Status: IMPLEMENTED; corrected on 2026-11-28 after a pre-push review (§13); verified locally; not pushed, not run in CI, nothing applied to a hosted project.** Approved with the changes in §4.1. Baseline `14e9870` (CI run [45983392510](https://github.com/RejiKumar/Wonderiva/actions/runs/45983392510) passed). §2 and §3 describe the baseline; evidence is in §12 and §13. **Records corrected again on 2026-11-28 (§14): some statements in §12 and §13 are wrong or overstated, defects remain open at `47a4e77`, and three behaviours await a product-owner decision.**

## 1. Scope
Two tasks, each verifiable and committable on its own.

| Task | Requirement | Risk | Outcome |
|---|---|---|---|
| **A** | **I18N-9** reliable language switching | R-19 | The latest choice wins; text, selector and document agree; a failed download is reported and recoverable |
| **B** | **ACC-10** saved language restored | R-18 | A grown-up's saved interface language comes back on later visits and other devices, and a default never replaces a choice |

Out of scope: ACC-9 messages (except the new strings below), content, audio or subtitle language preferences, new languages, font bundling, any hosted change.

## 2. How it works today
`loadLanguage(code)` (`apps/web/src/i18n/index.ts`) downloads the bundle if needed (English is built in), calls `i18n.changeLanguage`, then sets `<html lang>`, `dir` and `--font-ui`. It keeps no record of which request is newest and does not handle a failed download.

| Caller | When | Language asked for | Result handled |
|---|---|---|---|
| `layout/Layout.tsx` | the `/:ui` prefix changes | URL | no (`void`) |
| `App.tsx` `DetectedLanguage` | `/parent` or `/parent/reset` mounts | browser | no (`void`) |
| `routes/ParentArea.tsx` choice | selector changes; save runs in parallel | choice | partly |
| `routes/ParentArea.tsx` restore | save failed | last confirmed | no |

Saved preference: `parents.language` is written by `updateLanguage` and **never read**. The column is `not null default 'en'`; migration 7 backfills rows with `'en'`. Signed-in users hold `SELECT` on `parents` and `UPDATE (language)`; RLS limits both to their own row.

Axes (I18N-2): interface language = URL prefix, or the loaded language outside `/:ui`; content language = device preference `contentLang`; content text falls back through `[contentLang, URL language]` (`state/useCatalogue.ts`); audio and subtitle language belong to each media asset.

## 3. Findings

### 3.1 Reproduced in real browsers
Unmodified app at `14e9870`, local e2e build, Playwright 1.63.0 Chromium, Firefox and WebKit, browser locale `en-US`, bundle requests delayed or failed by the test, account and REST **simulated**, no outside request. Service worker blocked except in the offline case. Script and raw results (git-ignored): `verification-logs/lang-reliability/`. Same result in all three engines unless noted.

| # | Action | Observed | Risk |
|---|---|---|---|
| A1 | choose ml (slow), then en | URL and selector `en`; interface and `<html lang>` **Malayalam** | R-19 |
| A2 | choose ml (slow), then ta (faster) | URL and selector `ta`; interface Malayalam | R-19 |
| A3 | choose ml (slow), press Back | URL and selector `en`; interface Malayalam | R-19 |
| A4 | leave for `/parent` while ml loads (in-app navigation simulated with `popstate`) | sign-in screen appears in English, then turns Malayalam | R-19 |
| A5 | while ml loads | URL and selector `ml`; English text; no loading indication | R-19 |
| B1 | ml request aborted, then network restored | URL and selector `ml`, English, **no message**, unhandled error. Choosing again: **Chromium made no new request and stayed English until reload**; Firefox and WebKit recovered | R-19 |
| B2 | ml request answers 404 once | same split as B1 | R-19 |
| B3 | first visit to `/ml/…` with the bundle failing | English under `/ml`, no message | R-19 |
| C1 | account area: choose ml (slow), then en; both saves succeed | selector and interface Malayalam, "saved" shown, **account holds `en`** | R-19 |
| C2 | account area: bundle fails, save succeeds | selector `ml`, English interface, "saved" shown, account holds `ml` | R-19 |
| D1 | account holds `ta`; sign in, reload | English; **no request reads `parents`** | R-18 |
| D2 | save `fr`, then "Back to child area" | `/en` in English; the account holds `fr` | R-18 |
| E1 | Chromium, offline after the service worker installed | Malayalam loads from the precache | limits B1–B3 to uncached cases |

### 3.2 Established from code or schema, not reproduced
- A stored `'en'` cannot be told apart from "never chose": it is the column default, and tests expect it for new and backfilled accounts. Restoring it as it stands would turn a Tamil-browser grown-up's account area into English.
- The database accepts any well-formed code (`de`, `zh-Hant`). `loadLanguage` maps unsupported codes to English, so applying one blindly would switch to English.
- `ParentArea` can call `loadLanguage` after it has been left or after sign-out (the restore after a failed save).
- Two saves in flight can be applied by the server in either order; the app orders only the responses.
- During A5 and B1, content translation fallback and content `lang` follow the URL language while the interface shows another.
- A failed restore download in `ParentArea` would leave no failure message.

### 3.3 Root causes
1. **No owner of the current language.** Four callers write global state; whichever download ends last wins (A1–A4, C1).
2. **Failures are dropped.** Callers ignore the promise; nothing records "asked for" against "shown" (B1–B3, C2).
3. **Saving and showing are independent** (C1, C2).
4. **No read path** for the saved value, and `/`, `/parent` always use browser detection (D1, D2).
5. **The schema has no "no choice" value** (3.2).

### 3.4 Unknowns
- Hosted Supabase behaviour (migrations never recorded as applied): real read, RLS, latency, session events.
- Whether installed Safari, Chrome or Android versions cache a failed module import as Playwright's Chromium did.
- Behaviour after a real redeployment with an installed service worker (`registerType: 'prompt'`; a search of `src` found no update-prompt code).
- Whether any real `parents` row exists anywhere. Records say staging had no user tables on 2026-11-26; not re-checked.
- Real devices, screen-reader announcement of a language change.

## 4. Decisions
The recommendations as put to the owner. **§4.1 is what was approved and is binding.**

| # | Question | Recommendation | Alternative and its cost |
|---|---|---|---|
| **D1** | When a language fails to load, what happens to the URL? | Keep it. Selector and text show the language in use; a notice names the language that failed and offers **Reload** | Rewrite the URL back: consistent address, but a shared `/ml` link silently becomes `/en` and reload no longer retries |
| **D2** | Account area: save before or after the language appears? | **After.** A language that cannot be shown is not saved | Save in parallel (today): faster, but the account can hold a language the grown-up never saw |
| **D3** | Where does the saved language apply? | `/parent`, `/parent/reset`, `/` and unsupported prefixes. **An explicit `/:ui` address always wins** | Also redirect `/:ui`: breaks shared links and I18N-7 |
| **D4** | Does the header selector (used by children) change the account? | **No.** Only the grown-up area saves | Yes: a child on a signed-in device rewrites the parent's choice |
| **D5** | How is "never chosen" stored? | **Migration 9:** `parents.language` nullable, no default, existing `'en'` set to null | Timestamp column plus trigger: keeps old `'en'` values, adds a function. No database change: either explicit English cannot be restored, or the default overrides the browser |
| **D6** | Keep a copy on the device? | **Yes**, the language code only, for `/` and first paint; **removed at sign-out** (the visible language does not change then) | No copy: `/` cannot restore without waiting for the network. Keep after sign-out: the next visitor of a shared device inherits it |
| **D7** | Saved language cannot be read: tell the grown-up? | Yes, a quiet localized note with retry in the language panel | Silent: simpler, but looks like the choice was lost |
| **D8** | Raise R-19 from Low to **Medium**? | Yes (C1 and C2 show a false "saved" state) | Stays Low |

### 4.1 Owner decisions (2026-11-27, binding)
| # | Decision | Differs from the recommendation |
|---|---|---|
| **D1** | Keep the chosen language in the address, keep the last loaded interface language, show a clear failure notice with **Reload**; never present a failed language as loaded. Recovery without a reload is also required where possible | recovery without reload added |
| **D2** | Save only after the language has loaded; confirm only after the database confirms; a failed save shows no success; what is shown and what is saved stay distinguishable | no |
| **D3** | The saved preference applies to the grown-up screens and `/`; an explicit language in the address wins; child content-language choices are not overridden | unsupported prefixes are not named, so they keep browser detection |
| **D4** | The header selector never changes the account preference | no |
| **D5** | **Clearing existing English values is not authorized.** "Never chosen" must be distinguishable from chosen English; new accounts get no explicit English from a default; existing preferences are preserved; no historical intent is invented. If old values cannot be told apart, use a forward-compatible nullable preference or a selection marker | **yes: the recommended data update is rejected** |
| **D6** | A device copy holds only the language code, is validated, and is cleared at sign-out | no |
| **D7** | If the saved preference cannot be read: a clear grown-up-area notice with **Retry**, no claim of restoration, a documented fallback | no |
| **D8** | R-19 is raised from Low to **Medium** | no |

## 5. Task A — I18N-9 reliable language switching

### Acceptance criteria
| ID | Criterion | Level |
|---|---|---|
| A-1 | Whatever order downloads finish in, once settled the interface text, selector, `<html lang>`, `dir` and `--font-ui` all match the **most recent** request (including to or from Arabic) | U, E2E |
| A-2 | A superseded request has no effect, whether it succeeds or fails | U |
| A-3 | While loading, the previous language stays complete (text, `lang`, `dir`); the selector shows the requested one and is marked busy; nothing goes blank | CT, E2E |
| A-4 | If the latest request fails: text, `lang`, `dir` and selector show the language in use; a localized `role="alert"` notice names the failed language and offers Reload (D1); no unhandled error, no raw error text (`--font-ui` clause not really tested: §14.2 T-2) | U, CT, E2E |
| A-5 | After the network returns, **Try again** or choosing the language again shows it **without a reload** in all three engines; Reload also works. Choosing another language removes the notice | E2E |
| A-6 | Back, forward, route changes and leaving for `/parent` during a load end in the destination's language | CT, E2E |
| A-7 | No screen changes the language after it has been left; a choice not yet on screen when the account area is left is given up and not saved **Not met in one window at `47a4e77` (§14.1 R2).** | CT |
| A-8 | Account area: a language is chosen by a pick, or by confirming one a key moved to (PD-9), and its save starts only after it is shown (D2). A refused save returns the screen to the saved language, or the fallback when nothing is saved, at once, also while a newer language downloads (PD-1). **Once settled, selector, interface and account agree, except when that language cannot be downloaded: then the refused language stays on screen and in the selector, with "not saved" and the failure notice** (naming that language, or a newer choice that also failed), until it can be downloaded (Try again, a later choice or a later visit) (PD-6). "Saved" never shows beside another language; a refused language is never kept by a later choice; a failed latest download keeps its notice whatever saves or account answers do. *Reworded 2026-12-08 (PD-6, D-057). Earlier wording: "selector, interface and account agree once settled; … a refused save never leaves its language as the fallback", which the behaviour never met in this case (§14.2 T-6).* | CT, E2E |
| A-9 | Content filter, content translation choice, audio and subtitle language are unchanged by any of the above (no test for audio or subtitle language: §14.2) | CT, E2E |
| A-10 | A first visit to `/xx` whose bundle fails shows English with the A-4 notice | E2E |

### Design
- One controller in `i18n/index.ts`: a request counter; after each await, a request that is no longer newest stops. It returns `applied`, `superseded` or `failed` and does not throw.
- It publishes `{ requested, shown, status }` for React (`useSyncExternalStore`, no new dependency). A request for the shown language still supersedes a pending one.
- A failed download is not remembered by the app. Because the tested Chromium kept the failed import (B1), a retry fetches the bundle as a file (`i18n/bundles.ts`), so **Try again** works without a reload in all three engines; **Reload** remains.
- One notice component used by the public layout and the grown-up screens. Two new strings (message with the language's native name, Reload) in nine languages.
- The account provider replaces `ParentArea`'s parallel load/save handling: request → if `applied`, save → on save failure, a mounted grown-up screen goes back to the saved language, or to the fallback when nothing is saved (state model: §13.2); no other screen changes.

### Files
Application: `i18n/index.ts`, `controller.ts`, `bundles.ts`, `useLanguageState.ts`, `accountLanguage.tsx`, `accountLanguageContext.ts`, `layout/Layout.tsx`, `App.tsx`, `routes/ParentArea.tsx`, `components/LanguageNotice.tsx`, `lib/auth.ts`, `auth/AuthContext.tsx`, `i18n/locales/*/common.json`.
Tests: new `i18n/controller.test.ts`, `bundles.test.ts`, `startup.test.ts`, `languageSwitch.test.tsx`, `routes/languageSave.test.tsx`; changed `routes/parentArea.test.tsx`, `lib/auth.test.ts`, `tests/e2e/pwa.spec.ts`; new `tests/e2e/language-switch.spec.ts`; `playwright.config.ts` (add that spec to the Firefox and WebKit `testMatch`; no timeout, retry or worker change).

## 6. Task B — ACC-10 saved language restored

### Acceptance criteria
| ID | Criterion | Level |
|---|---|---|
| B-1 | After sign-in or a restored session, the grown-up screens show the saved language, also after reload and in a browser with empty storage | CT, E2E, staging |
| B-2 | No saved choice: browser detection applies and **nothing is written** | CT, DB |
| B-3 | Reading never writes; neither the default nor a detected language is saved automatically | CT |
| B-4 | A saved English choice is restored over a non-English browser | CT, E2E |
| B-5 | An unsupported stored code is ignored (no switch to English) | U |
| B-6 | Signed out: no `parents` request; browser detection | CT, E2E |
| B-7 | Loading never blocks the screen. A choice made while the read is pending wins, and the late result is discarded (what stays on screen when that choice fails is pending owner decision PD-3, §14.3) (PD-3 accepted 2026-12-08.) | CT, E2E |
| B-8 | Read error, offline or missing row: language unchanged, localized note with retry (D7), no raw text, no write | U, CT |
| B-9 | Save failure keeps ACC-4 behaviour; the restored value is the saved one | CT |
| B-10 | Rapid choices: writes are sent one at a time and the account ends with the last choice **Replaced 2026-12-01 by writes conditional on the choice version (§15.2); approved 2026-12-08 (PD-4, PD-5, §16).** | CT |
| B-11 | A result for a previous user is discarded; sign-out removes the device copy and leaves the visible language | CT |
| B-12 | Explicit `/:ui` is never overridden; `/` uses the saved language (device copy while it is being read); "Back to child area" returns in the saved language; unsupported prefixes keep browser detection (D3, D6) | CT, E2E |
| B-13 | One read per user per app load or sign-in; token refresh does not read or re-apply (A save also reads the choice version before it writes: PD-4, approved 2026-12-08.) | CT |
| B-14 | `contentLang`, content, audio and subtitle language are untouched | CT |
| B-15 | New accounts have no choice; a parent reads and writes only their own and cannot set the marker directly; no new grant or policy; existing values are unchanged | DB |
| B-16 | `/parent/reset` also applies it, with recovery behaviour (ACC-3) unchanged | CT, E2E |
| B-17 | A stored value without a selection marker: a non-English one is applied; English counts as no known choice and is left unchanged (D5) | U, DB |

Order of precedence on the grown-up screens: a choice made in this visit → the saved value → the device copy while loading → browser detection.

### Design
- `lib/auth.ts`: `readLanguage(client, userId)` returns a supported code, "none", or "failed"; never passes database text on.
- `AccountLanguageProvider`, keyed on the user id, reads in an effect (not inside the auth state callback). The user id and a count of confirmed writes guard against late results.
- It gives one answer for the grown-up screens and one for `/`, so detection cannot overwrite a saved value. `UiGuard` keeps browser detection (D3).
- Device copy through `lib/localState.ts` (`wonderiva.uiLang`).
- `ParentArea`: the last confirmed value starts from the read; saves are queued.

### Files
Application: `lib/auth.ts`, `auth/AuthContext.tsx`, `i18n/accountLanguage.tsx`, `deviceLanguage.ts`, `useStartPageLanguage.ts`, `lib/localState.ts`, `App.tsx`, `layout/Layout.tsx`, `routes/ParentArea.tsx`, locale files.
Tests: `lib/auth.test.ts`; new `routes/savedLanguage.test.tsx`; changed `routes/routes.test.tsx`; `test/fakes.ts` (add `parents` select); new `tests/e2e/saved-language.spec.ts`; changed `tests/e2e/helpers.ts`; `playwright.config.ts` `testMatch`.

### Database (D5; nothing is applied to any hosted project)
Existing rows cannot show whether `en` was chosen: it is the column default, migration 7 writes it for older accounts, only `en` was allowed before migration 4, and `parents` has no edit time.

Migration 9, forward-only, using a selection marker:
- add nullable `parents.language_selected_at`;
- a trigger (caller's rights, no `EXECUTE` grant) sets it whenever an update names `language`;
- **no existing value is changed**; column type, `not null` and default stay.

Meaning: a marked value is the grown-up's choice, including English. An unmarked non-English value can only have been written on purpose and counts as a choice. An unmarked `en` is unknown: it is kept, not applied. No new table, grant or policy; `SELECT` on `parents` and `UPDATE (language)` already cover the feature, and API roles cannot write the marker.
Limit: a grown-up who chose English before migration 9 must choose it once more to have it restored.
Rollback (new migration): drop the trigger, function and column; no preference is lost.
Tests: `tests/db/languageChoice.test.ts` (fresh, upgrade from 8, run twice, cross-parent, both privilege baselines); the migration count in `cleanup.test.ts` changes.

## 7. Sequence
Each step starts with a failing test. Commits and pushes need their own approval.

| Step | Work | Gate to continue |
|---|---|---|
| 0 | Owner decisions recorded (done); add I18N-9 and ACC-10 to `requirements.md` | approval recorded |
| A1 | Tests from probes A1–A5, B1–B3, C1, C2 | they fail for the reproduced reason |
| A2 | Controller | A-1, A-2 pass |
| A3 | Failure notice and strings | A-3 to A-6, A-10 |
| A4 | Account area | A-7 to A-9; existing ACC-4 tests pass |
| A5 | Full verification, records, close R-19 | commit approval |
| B1 | Migration 9 and database tests | B-15, B-17 |
| B2 | Read function and fakes | B-5, B-8 |
| B3 | Resolver, hook, precedence | B-1 to B-4, B-6, B-12, B-13, B-16 |
| B4 | Loading, errors, queued saves | B-7, B-9 to B-11, B-14 |
| B5 | Full verification, records; R-18 closed for local evidence only | commit approval |

B depends on A's controller. A does not depend on B or on any database change.

## 8. Test strategy
- **Deterministic ordering:** unit and component tests hold bundle and server promises and release them in chosen order; no timing sleeps.
- **Browsers:** new specs control bundle responses with request routes, with the service worker blocked, in Chromium, Firefox and WebKit; one Chromium case keeps the worker for the offline path.
- **Cross-device:** two browser contexts with separate storage against one simulated account. Real cross-device behaviour stays unverified until staging.
- **Regression:** `npm run check`, build, `npm run weight`, the full browser suite as CI runs it. Watch I18N-2 (`App.test`, J1), J7, keyboard language selection, `account-i18n`, `account-narrow`, `recovery`.
- No retries, timeout increases or skipped tests.

## 9. Security and privacy
- No new privilege, policy, server code or dependency. RLS unchanged.
- The stored value is checked against the supported list before it selects a bundle.
- The device copy is a language code without identifiers, removed at sign-out; `docs/security.md` must list it.
- Notices show only locale strings (ACC-6). Requests go only to the app's own origin and Supabase.

## 10. Dependencies and regression risks
| Item | Effect |
|---|---|
| Decisions D1–D8 | block the work |
| Native review of new strings (with ACC-9) | strings ship machine-quality until reviewed |
| Operations 2–4 in the approval register | ACC-10 cannot pass `LOCALLY_VERIFIED` without staging |
| Migration 9 | apply after 1–8 and **strictly before** the app version that reads the marker (`docs/deployment.md` "Language choice migration") |
| `ParentArea` rewrite | ACC-4 restore and latest-choice behaviour could regress |
| `/` redirect change | journeys that expect browser detection at `/` |
| Applying a saved language late | labels change under the reader; Arabic flips direction |
| React StrictMode double effects | duplicate reads or requests |
| Bundle budget | 243,038 of 256,000 B; new English strings and code use part of the 12,962 B left |
| CI time and headroom | browser job already 16–21 min; slowest Chromium test 43–60 s against 90 s |

## 11. Records to update during implementation
`requirements.md` (I18N-9, ACC-10; wording of ACC-4, ACC-8), `04-features/features.md` §Routing, `docs/localization.md`, `docs/security.md`, `docs/api-and-database.md`, `docs/deployment.md`, `docs/staging-checklist.md` (9 migrations, cross-device check), `traceability.md`, execution controller, decision log (D1–D8), risk register, `CHANGELOG.md`, acceptance report.

## 12. Implementation evidence

### Task A (I18N-9)
Tests were written first and seen failing on the unchanged behaviour: 26 unit and component tests (`verification-logs/lang-reliability/red-A-unit.log`), then all 11 browser tests of `language-switch.spec.ts` against `d688131` (`red-A.log`).

| Criterion | Unit and component tests | Browser tests (3 engines) |
|---|---|---|
| A-1 latest wins | `controller.test`; `languageSwitch.test` "latest request wins" | A-1 (two) |
| A-2 superseded has no effect | `controller.test`; "superseded download that fails" | — |
| A-3 pending state | "keeps the previous language whole" | A-3 |
| A-4 failure notice | "keeps the address, shows the language in use", "words the notice"; `languageOverlap.test` (with a failed save, with late account answers) | A-4 (failure, narrow screens, accessibility scan ×3); A-8, A-4 (four) |
| A-5 recovery | `bundles.test`; "Try again", "choosing the same language again" | A-5 (abort, 404, Reload) |
| A-6 navigation | "navigation during a download" | A-6 (two) |
| A-7 nothing after leaving | `languageSave.test` "leaving, signing out"; "removing the app"; `languageOverlap.test` "leaving the account area", "a change of user" | A-8, A-4 "later visit" **Overstated: §14.1 R2 and R3.** |
| A-8 account agrees | `languageSave.test`; `controllerRestore.test`; `languageOverlap.test`; `auth.test` session guard | A-8 (two); A-8, A-4 (four) |
| A-9 independence | "leaves the content filter alone" | journeys J1 **Content language only (§14.2).** |
| A-10 first visit fails | `startup.test`; "on a first visit" | A-10 |
| Offline (precache) | — | `pwa.spec` (Chromium) |

Found by the new tests and fixed: a first visit whose download failed had no `dir` or font on `<html>`; the notice was hidden under the sticky header at 320 px.
One existing test changed its set-up only (`parentArea.test`, "lets only the latest choice decide"): under D2 a choice is saved after it is shown and writes are sequential, so the test now waits for the first choice to appear before making the second. Its assertions are unchanged.

### Migration 9 (ACC-10 data, B-15, B-17)
`tests/db/languageChoice.test.ts` (30 tests, both privilege baselines) failed before the file existed (`red-migration9.log`) and passes after: fresh project, upgrade from migration 8 with no value changed and no choice invented, second run, rollback and reapply, cross-parent and API-role refusals, no policy change and no new privilege beyond reading the new column. Existing database tests are unchanged except the migration count in `cleanup.test.ts`.

### Task B (ACC-10)
Unit and component tests were written first and seen failing (59 failures, `red-B-unit.log`); the browser tests were then run against `21ce60f` (`red-B.log`).

| Criterion | Unit, component and database tests | Browser tests (3 engines) |
|---|---|---|
| B-1 restored later and elsewhere | `savedLanguage.test` "restoring" (8 languages, reload, second device) | B-1 (two) |
| B-2, B-3 no choice, no writes | "unrecorded English", "writes nothing" | B-17 |
| B-4 chosen English | "restores chosen English" | B-4 |
| B-5 unsupported value | `auth.test` `chosenLanguage`; "ignores the unsupported saved value" | — |
| B-6 signed out | "asks nothing" | B-6 (added 2026-11-28) |
| B-7 loading and manual choice | "while the saved language is being read" | B-7 (two, added 2026-11-28) |
| B-8 read failure | `auth.test` `readLanguage`; "cannot be read" | B-8 |
| B-9 save failure | "puts the saved language back" | `account-narrow` |
| B-10 ordered writes | `languageSave.test` | — |
| B-11 user change, sign-out | "device copy and changes of user" | B-11 |
| B-12 address and start page | "the address and the start page"; "leaving the grown-up area" | B-12 (two) |
| B-13 one read | "reads once per sign-in" | — |
| B-14 other axes | "leaves the content language preference alone" | — |
| B-15 database | `languageChoice.test` | — |
| B-16 recovery page | "recovery form in the saved language"; existing `recovery.test` | B-16 (Tamil, Arabic; added 2026-11-28) |
| B-17 unmarked values | `chosenLanguage`; "saved before choices were recorded" | B-17 |

Found by tests and fixed during the task: a failed save before the account had answered kept a stand-in language; a failed save could change a child page just opened, away from its address; a failure after leaving could hide the saved language on return; restoring through a changed value alone did not work when the server answered at once.
Test changes beyond new tests: the shared fake account can be read; the browser sign-in helper simulates the account row every account has (ACC-8); `routes.test` "creates a profile" now waits for the name, a race reproduced on the earlier code with a 20 ms delay (`profile-race-before.log`). `saved-language.spec` blocks the service worker: in Playwright's WebKit a controlled page's account requests skipped the simulation after a reload (`sw-probe.log`).

### Full verification and what is open
**Corrected 2026-11-28.** The statement made here on 2026-11-27, that all A and B criteria had passing local evidence, was wrong: B-6, B-7 and B-16 had no browser test although they require one, and A-8 did not hold. Kept for history: an A-8 case (`bf645ee`) and an intermittent WebKit hang in the test helper (R-23, `107ac5e`) were fixed that day, and a fresh clone of `107ac5e` passed with 331 unit/component, 313 database, 326 browser + 2 known skips, 245,546 B (`docs/staging-acceptance-report.md` §L). `bf645ee` itself introduced one of the defects in §13.
Open now: §13.6.

## 13. Corrections after the pre-push review (2026-11-28)

### 13.1 Findings
| ID | Defect | Origin | Correction |
|---|---|---|---|
| H-1a | After a failed save, a later failed choice could leave the unsaved language on screen with no message | present in `81817f4`; `bf645ee` also hid the notice | state model §13.2 |
| H-1b | A failed choice on a later visit could be reverted silently | introduced by `bf645ee` | the flag that caused it is removed |
| M-1 | Putting the saved language back removed the newer download notice | `81817f4` / `bf645ee` | the controller restores a fallback without replacing the newer choice |
| C-1 | A download ending just after the account area was left was shown and saved, and `/` moved to it (A-7). In a browser the address changes before the next screen asks | present since `81817f4`; found by a WebKit browser test during this correction | leaving gives up a choice that has not appeared **Corrected 2026-11-28: only partly fixed (§14.1 R2).** |
| C-2 | Sign-out during a download switched the screen to the unfinished choice (B-11), and an account change could show the earlier account's download or notice | found by new tests during this correction | only the signed-in user's own choice is protected **Corrected 2026-11-28: the account-change half has no test that fails when its check is removed (§14.1 R3).** |
| C-3 | The account area's language selector had no accessible name (axe `select-name`) | older than this milestone | labelled with the panel's name |
| L-2 | Try again dropped keyboard focus | `da9f600` | the notice stays while retrying; then focus moves to the selector |
| L-3 | Moving `/` to the saved language moved focus and replaced the page content | `81817f4` | the correction keeps the page and its focus |

### 13.2 State model
A language on screen is never assumed to be saved. Each fact is held separately.

| Fact | Meaning | Changed by |
|---|---|---|
| saved (`saved`, `confirmed`) | what the account is known to hold | the account read; a confirmed save |
| shown (controller) | what is on screen, always a loaded bundle | requests; restoring a fallback |
| unshown choice (`unshown`) | the latest choice while downloading or failed | the grown-up's choice |
| outstanding save (`saving`) | the chosen language the account has not answered about | an applied choice; the answer |
| refused (`refused`) | a language the account would not keep | a refused save; cleared when it is saved or read |
| kept screen (`hold`) | what the screens stay on during this visit | a choice; sign-out; released by a refused save |

Rules:
1. Screen target: kept language, else saved, else the device copy, else the browser language. It is never derived from what is on screen after a refusal.
2. A refused save releases the kept language and puts the target back **at once**, also while a newer choice downloads. A refused language that is still on screen (its fallback could not be downloaded) is never kept by a later choice, and "not saved" stays.
3. Only the signed-in user's latest choice is protected: while it downloads or after it failed, the screen is moved with `restore`, which keeps its pending state and notice. Otherwise the screen requests its target.
4. A fallback that cannot be downloaded is reported only when no newer choice is pending or failed.
5. Saves are sent one at a time, in the order shown, and only for the account in which they were chosen. Account answers never create a choice. (Replaced on 2026-12-01: §15.2; approved 2026-12-08, PD-4.)
6. Leaving the grown-up screens gives up a choice that has not appeared; a save already on its way completes. (At `47a4e77` this is not true of a download that ends before React has removed the screen: §14.1 R2.)

### 13.3 Interpretations for the owner to confirm
**Not confirmed as of 2026-11-28.** All three are implemented and pending a product-owner decision; none is an approved requirement (PD-1 to PD-3, §14.3). **2026-12-08: all three accepted (§16).**
- Rule 2 moves the screen from the unsaved language to the saved one although the newer choice then fails. D1 ("keep the last loaded interface language") governs load failures; this move is caused by the save failure (D2, ACC-4).
- When a choice fails before the saved language has appeared (B-7), the screen keeps the earlier language until the area is left, with the failure notice (D1).
- "Saving your language…" is a new status line, added so that a shown but unconfirmed language is not presented as saved.

### 13.4 Evidence
Tests were written first and seen failing; browser tests for B-6, B-7 and B-16 cover behaviour that already worked, so each behaviour was broken on purpose in a scratch copy and the test failed. Details and full verification: `docs/staging-acceptance-report.md` §M.

### 13.5 Remaining findings and their disposition
| ID | Confirmed? | Severity | User impact | Disposition |
|---|---|---|---|---|
| L-1 device copy and another account | yes (component probe) | Low | If another account's session replaces the first without a sign-out (page opened from an e-mail link), it sees the first account's language until its read answers, or for the visit if the read fails. Nothing is written; only a language code **Corrected 2026-11-28: not limited to the visit (§14.1 R5).** | Accepted, pending owner (R-24): telling the copy's owner needs an identifier, which D6 forbids |
| L-4 no timeouts | yes (component probe) | Low | A stalled download shows no notice (selector stays busy; choosing again or reloading works). A stalled save keeps "Saving…", never "saved", and later saves wait behind it **Corrected 2026-11-28: "choosing again" does not recover (§14.1 R1).** | Accepted (R-25): no timeout was chosen; a timed-out write may still arrive |
| L-5 retry file not precached | mechanism yes (the build precaches the 8 chunks, not the 8 files); impact not reproduced | Low | After a failed import, retrying while offline needs a reload | Accepted (R-26); option: precache the files |
| L-6 shown language cannot be saved | yes (Chromium, keyboard) | Low | To record the language already shown, including English for R-22, choose another and return | Accepted, pending owner (R-27): needs a "keep this language" action |
| L-7 owner updates record a choice | yes (database test) | Low | A maintenance update of `parents.language` would mark rows as chosen | Accepted with a maintenance rule in the runbook (R-28) |
| L-8 browser test headroom | yes (measured) | Low | A slower CI machine could exceed the unchanged 90 s limit | Accepted (R-29); limit unchanged; watch the first CI run |

### 13.6 Open
Push and CI; migration 9 on staging; staging checks; real devices and screen readers; native review of four strings; the owner confirmations in §13.3 and `specs/07-governance/approval-register.md` §B. **Corrected 2026-11-28:** the review need is larger than four strings (§14.1 R6); further open items are in §14.

## 14. Record corrections (2026-11-28, remediation milestone; state of `47a4e77`)
A release-readiness review of `47a4e77` found that some statements above, and in records that cite them, are wrong or overstated. The earlier text is kept and each affected place points here. **This section describes `47a4e77` and reports no fix.** A later fix is to be recorded after it, with its own evidence.

How checked: temporary component probes (jsdom, simulated account) and temporary source changes in a scratch clone of `47a4e77`; none is committed. Unchanged code: 366 of 366 unit/component tests passed. No browser, database, CI or hosted check was run for this section.

### 14.1 Corrected statements
| # | Earlier statement | Correct statement at `47a4e77` | Evidence |
|---|---|---|---|
| R1 | L-4 (§13.5) and R-25: after a stalled download or save, "choosing again or reloading works" / "recovers" | **Choosing again does not recover.** A download that never ends is reused for that language (`i18n/controller.ts` `download`): choosing it again, also after choosing another or leaving and returning, starts no new request. The selector stays busy and there is no notice, so no Try again or Reload page button; other languages still work. A save that never ends holds the write queue (`i18n/accountLanguage.tsx`): later choices are shown but never sent, and "Saving your language…" stays on whichever of them is on screen. An account read that never ends shows no notice and no Retry. By reading the code, a browser reload starts afresh (a new sign-in also gives a new write queue), and a choice that was never sent is then lost; neither recovery was exercised here | probe: one Tamil download after Tamil was chosen three times; writes stayed `['ta']` after further choices; stalled read: no notice |
| R2 | C-1 fixed (§13.1, §13.2 rule 6, D-042, report §M) | **Partly fixed; A-7 is not met in one window (review finding F2, Low).** `leave()` runs when React removes the account screen. The browser router changes the address first and renders the new route as a transition. A download that ends in between is still shown and saved: after "Back to child area" the app ends at `/ta` and Tamil is written. Released one task later: `/en`, nothing written | probe with a real `BrowserRouter` in jsdom, both timings; **not reproduced in a real browser**. The existing component test uses a memory router and releases afterwards |
| R3 | C-2 "found by new tests during this correction": sign-out **and account change** (§13.1; §12 "a change of user") | The sign-out half is guarded by a test. **The account-change half is not (T-4).** With the check `mine.userId !== userId` removed from `follow`, only the sign-out test failed (1 of 366): in both account-change tests the next account has a saved language, whose later request replaces the earlier download anyway. With a next account that has no saved choice, the unchanged code shows English and the changed code shows the earlier account's Malayalam | mutation run and probe. The behaviour at `47a4e77` was correct in the probe; the gap is in the tests |
| R4 | Report §M: "No earlier test or assertion was removed or changed" | Literally true, but one earlier browser test had stopped testing what its name says **(T-3)**: `account-i18n.spec.ts` "grown-up can switch the interface to Arabic from the account language setting" answers every `parents` request with Arabic. Since the account read of `81817f4` the screen turns Arabic by restoration, whether or not the selector works. Its passes in §L and §M are not evidence for the selector | read of the test and the read path here; the review reported it passing with the selector disconnected (23 of 23); browser run not repeated here |
| R5 | L-1 (§13.5): the earlier account's language shows until the read answers, "or for the visit if the read fails" | **It persists across page loads** while the second account's reads keep failing. A newly loaded page has no earlier user in memory, so the stored copy is kept. It goes at sign-out, or is replaced or removed by a successful read or save | probe: three successive app mounts sharing storage all showed Tamil, copy kept, nothing written |
| R6 | "Native review of four strings" (§13.6, report §M, known limitations 11) | Four is the number of strings **added by this milestone**. All 259 translated interface strings in each of the 8 non-English locales are unreviewed, and 28 of them per locale are not in the review sheets (`docs/localization.md`) | locale files, their git history and `content/translation-review/*.csv` |

### 14.2 Further open defects and test gaps at `47a4e77`
| ID | Statement | Evidence |
|---|---|---|
| F3 (Low) | Pressing the account-read **Retry** while a save is outstanding puts the screen and selector back to the saved or fallback language (English in the probe) and removes "Saving your language…" (no saving, saved or not-saved message); when the save answers, Tamil returns with "saved". Contradicts I18N-9 item 6 | probe |
| T-1 (Medium test gap) | Removing the release of the kept language in `leave()` leaves 366 of 366 tests passing; so does removing the release in `retryRead` | two mutation runs |
| T-2 (Low) | The `--font-ui` clause of A-1 and A-4 is only checked for a non-empty value | `languageSwitch.test.tsx`, `startup.test.ts` |
| A-9 | No test covers audio or subtitle language independence; the cited tests cover the content language | search of the cited tests |
| T-5 (Low) | The B-7 browser test depends on timing | review only; not re-checked |
| T-6 (Low) | If the saved language itself cannot download after a refused save, the refused language stays on screen, with the notice and "not saved". §13.2 rule 2 allows it; A-8 and I18N-9 item 6 are worded as if it could not happen. No browser test | component test "reports it, and Try again brings it back" (passed); absence of a browser test: review |
| D7 on `/parent/reset` | The reset page applies the saved language but shows no notice when the read fails; the review found no test of a slow or failed read there | read of `ResetPassword.tsx`; test absence: review |
| §13.4 random sequences | The temporary probe is not committed. Its description includes neither the account-read Retry nor a browser router, so its result is not evidence about F2 or F3 | record only |

### 14.3 Pending product-owner decisions
Implemented in `47a4e77`; **not approved requirements** when this was written. They stay as they are until the owner decides. **Decided 2026-12-08: accepted (§16).**

| ID | Behaviour as implemented | Written at |
|---|---|---|
| PD-1 | (a) A failed save while a newer language is downloading returns the screen to the saved language immediately | §13.2 rule 2, D-041; I18N-9 item 6, ACC-4 |
| PD-2 | (b) "Saving your language…" stays until the account confirms (or refuses). With R1 it can stay indefinitely; F3 removes it early | D-043; I18N-9 item 6, ACC-4 |
| PD-3 | (c) A choice that fails before the saved language has appeared keeps the earlier language visible, with a notice, until the user leaves | §13.3; B-7, ACC-10 item 3 |

The owner's D1 to D8 (§4.1) are unaffected: in particular, no success is shown for a failed save (D2).

### 14.4 Status
R-19 and R-18 stay **open**: defects above, nothing run in CI for these commits, hosted behaviour unverified, migration 9 not applied.

## 15. Corrections after the release-readiness review (2026-12-01, uncommitted working tree on `47a4e77`)
§14 describes `47a4e77` and is kept. This section describes the fixes made after it. Verification of the combined tree, with commands and counts, is in `docs/staging-acceptance-report.md` §O. Nothing here ran in CI or against a hosted project.

### 15.1 Fixes
| Finding | Cause | Fix | Tests |
|---|---|---|---|
| F1, download that never ends | one pending promise per language, and the same module import again | a **new** request for a language still downloading starts a further attempt (the plain file, `cache: 'no-store'`); either arrival is used, the newest attempt decides a failure; an identical repeat or a fallback starts none | `controller.test`, `bundles.test`, `languageRecovery.test`; E2E `language-recovery` (3 engines) |
| F1, save that never ends | every write waited on one queue | a save is sent at once; it looks up the account's choice version (`language_selected_at`) and writes only over that version; it retries (at most 5 writes) only if an earlier save of this session was unanswered; a replaced save that has not been sent is not sent | `auth.test`, `languageSave.test`; DB `saveOrder.test` (the app's own function against the migrations) |
| F2, download ending as the area is left | the area was given up when React removed the screen, after the address or account had changed | a choice carries a condition (same or a grown-up address, same account) and is withdrawn before it is shown or saved | `languageLeaving.test` (real browser router, jsdom); E2E header link and Back |
| F3, read Retry during a save | Retry always cleared the kept choice and the status | with a save unanswered or a choice downloading, Retry only reads again | `languageRecovery.test`, E2E |
| A4-2, notice over a focused control | a notice stuck to the bottom of the window, over content | the focused element is scrolled clear of the notice, or the notice steps aside; it is capped in short windows | E2E `notice-focus` (3 engines; links are placed by script in WebKit, which does not Tab to them) |
| T-1 to T-5, A-9, reset-page reads | tests missing or vacuous | tests added or strengthened, each broken on purpose once | see §O |

**Corrects §14.1 R1:** recovery still has limits. Picking the option already selected fires nothing, so a stalled download is retried by choosing another language and then this one, or by reloading. There is still no timeout: with no further action a stalled download stays busy with no notice, and a stalled save keeps "Saving your language…". "Try again" ignores presses while its own retry is stalled.

### 15.2 State model changes in this tree
- §13.2 rule 5 ("saves are sent one at a time") **no longer holds**. In this tree: a later save is sent without waiting for an earlier one; each write names the version of the account's choice it replaces, so an older write cannot be stored after a newer one has been; saves are only for the account in which they were chosen; account answers never create a choice. The change was pending the product owner when written (PD-4) and was **accepted on 2026-12-08** (§16). B-10 and I18N-9 item 6 are marked.
- Saving now needs migration 9, like reading. An app released before the migration reports every save as failed and writes nothing.

### 15.3 Remaining limits
- If a newer write never reaches the database, an older unanswered one can still be applied later. The screen reported the newer one as not saved; "saved" is not claimed.
- While an earlier save of this session is unanswered, a moved version is retried, so a choice made on another device in that interval can be replaced.
- Behaviour against real PostgREST and Supabase is unverified.
- A-8 (T-6): unchanged. If the saved language cannot be downloaded after a refused save, the refused language stays on screen, with "not saved" and the notice (PD-6). **2026-12-08: behaviour retained and A-8 reworded (§16).**
- A-9: the added test covers a grown-up with a content language preference. Without one, audio follows the interface language through the content-translation fallback, and no audio or subtitle language selection exists. A-9 is not met as worded.
- D7 on `/parent/reset`: unchanged, no read-failure notice there.
- One WebKit run of `notice-focus` stalled in a wait for two animation frames and timed out; cause not established (R-35).

### 15.4 Decisions requested by these corrections
| ID | Behaviour in the working tree | Replaces |
|---|---|---|
| PD-4 | A later save is sent at once; each save looks up the version first (one extra read per save), and a failed lookup reports "not saved" | one write at a time (B-10, I18N-9 item 6, §13.2 rule 5); B-13's one read |
| PD-5 | A choice stored by another device or tab between a save's lookup and its write is not overwritten; the screen reports "not saved" | the earlier overwrite |
| PD-6 | Not changed: reword A-8, or change what stays on screen when the saved language cannot be downloaded | — |

PD-1, PD-2 and PD-3 (§14.3) are unchanged and still pending. R-18 and R-19 stay open: unverified in CI and in any hosted environment.

## 16. Product-owner decisions (2026-12-08)
Given by the product owner for the uncommitted working tree on `47a4e77`. The tables in §14.3 and §15.4 are kept as the questions asked. The evidence is local and automated only (`docs/staging-acceptance-report.md` §O and §P).

| ID | Decision | Shown by |
|---|---|---|
| PD-1 | Accepted | `languageOverlap.test`, E2E `saved-language` |
| PD-2 | Accepted | `languageSave.test`, E2E `saved-language` |
| PD-3 | Accepted | `languageOverlap.test`, E2E `saved-language` (B-7) |
| PD-4 | Accepted, **with a mandatory prerequisite**: the new application is not released before migration 9 is applied and verified on the target project | `auth.test`, `languageSave.test`; DB `saveOrder.test`, `releaseOrder.test` |
| PD-5 | Accepted | DB `saveOrder.test` |
| PD-6 | Current behaviour retained; A-8 reworded (§5) | `languageOverlap.test` "leaves the refused language on screen, never as saved…"; E2E `saved-language` "A-8 a refused save while the saved language cannot be downloaded" |
| PD-7 | Accepted provisionally; native-language review of `nav.applyLanguage` is a release gate | `InterfaceLanguageSelect.test`; E2E `a11y-keyboard`, `keyboard` |
| PD-8 | One-third rule accepted | `useStickyHeader.test`; E2E `a11y-reflow` |
| PD-9 | Accepted; implemented the same day | `accountSelector.test`; E2E `a11y-keyboard` (account cases) |

**PD-9 implementation.** The header selector's hold-and-confirm logic moved into `components/useHeldChoice.ts`, used by both selectors. The account selector shows the same **Change language** button; "saved" is hidden while another language is held. No change to when or how a chosen language is loaded or saved.

**Defect found and fixed with it.** After Escape or leaving, WebKit sends no change event when a key moves the select back to the language it last reported, so the selector showed a language that nothing offered to apply. This affected the header selector as reported in §O. Both selectors now also read the value when the key is released. Whether a pointer pick in real Safari is affected in the same situation is **not verified** (R-45).
