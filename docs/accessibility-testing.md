# Accessibility testing

What the repository checks automatically, and what only a person with the real tool or device can check (A11Y-1 to A11Y-4, NFR-4). Added 2026-11-30. A passing suite is not a WCAG conformance claim.

**No manual check in this document has been carried out.** Record each one below its table when it is done: date, person, browser, system and result.

## 1. Header and language selector behaviour

- The header stays at the top of the window only while it, together with a language failure notice if one is showing, takes at most a third of the window's height (`layout/useStickyHeader.ts`). Otherwise it scrolls away with the page: small windows, 400% zoom, enlarged text, long languages on narrow screens, and some languages while the notice is showing. Where it stays, its height is reserved with `scroll-padding-top`; its own controls give that room back, so that focusing them does not scroll the page.
- While the keyboard is inside a header that stays, a change of the header's own height does not make it stop staying; a change of the window's size does.
- Under a header that does not stay, following a link shows the new page from its beginning; going back or forward keeps the place the browser restores.
- A key that moves a closed language selector, in the header or on the account screen (arrows, Home, End, Page keys, typing a name), changes and saves nothing else. The choice is applied with Enter or the **Change language** button; Escape or leaving the selector puts the language in use back. A pick from an open list, a click, a touch, or a value set by assistive technology applies at once. (The account selector since 2026-12-08, PD-9.)
- WebKit sends no change event when a key moves a selector back to the option it last reported (after Escape or leaving); the value is therefore also read when the key is released. A pointer pick in that situation is not covered (K10).

## 2. Automated checks

Run with `CI=1 npm run test:e2e` (Playwright Chromium, Firefox and WebKit, headless). Unit checks run with `npm test`.

| Check | Where | Engines | What it does not show |
|---|---|---|---|
| Reflow: no sideways scroll; header takes at most a third of the window; all header controls reachable; content in view after following a link (en, ta, ml, ar at 320×256, 320×568, 390×844, 1280×720) | `a11y-reflow.spec.ts` | all | Real zoom; pages not visited; pinch zoom |
| Text at 200% (root font size) at 390×844 and 1280×720: home, games, search, parents | `a11y-reflow.spec.ts` | all | A browser's text-only zoom or minimum font size; other pages |
| Header follows window resizes | `a11y-reflow.spec.ts` | all | Mobile toolbars collapsing; on-screen keyboards |
| Right-to-left header and skip link | `a11y-reflow.spec.ts`, `bidi.spec.ts` | all (WebKit: skip link focused by script) | Whether the Arabic reads well |
| Failure notice at the bottom of the window, clear of the header (child page; ta, ml, ar) | `notice-focus.spec.ts` | all | |
| Keyboard walk forwards and backwards: every control Tab can reach in the engine is reached, in document order, no trap, in the window, not under header or notice | `a11y-focus.spec.ts` (public, child, grown-up pages), `notice-focus.spec.ts` (with the failure notice) | all; **links not in WebKit** (see below) | Logical order as a person judges it; controls shown only after an action; dialogs; the admin pages |
| **Not keyboard navigation:** in WebKit each link is given focus by script and its placement checked (in the window, not under header or notice) | `a11y.ts`, `notice-focus.spec.ts` | WebKit | That a keyboard can reach a link in Safari; its focus indicator there |
| Focus indicator painted: pixels that change by at least 3:1 when focus is removed, at least as many as a one-pixel line around the control | `a11y-focus.spec.ts` (forward walk) | all (WebKit: form controls and buttons only) | Whether it is easy to see; forced colours |
| Accessible names of controls (en, ar, at 320×256) | `a11y-focus.spec.ts` | all | Whether a name is meaningful or correct in each language |
| axe-core WCAG 2.2 A/AA | `audits.spec.ts` (default window, Chromium), `a11y-focus.spec.ts` (320×256 and the pending selector), language specs | as listed | Most WCAG criteria cannot be judged by axe. In particular it does not judge text contrast over the gradient background of public and child pages: deliberately unreadable navigation text passed it (see V6) |
| Header and account selectors with real keyboard, mouse and touch events (account: keyboard; confirm button at 320 px) | `a11y-keyboard.spec.ts`, `keyboard.spec.ts` | all; picking from an open list in Chromium only | The lists of real operating systems; a native pointer pick in Safari |
| Failure notice never over the focused control | `notice-focus.spec.ts` | all | Real devices |
| Target size 44 px (writes a report; asserts the header) | `responsive.spec.ts`, `audits.spec.ts` | Chromium | |
| Reduced motion | `audits.spec.ts` | Chromium | |

The WebKit build the suite runs stops on form controls and buttons only: neither Tab nor Option+Tab reaches a link. Keyboard operation of links in Safari is therefore a manual check (K9).

Known limits of the automation: headless engines on one operating system; Playwright WebKit is not Safari; touch is emulated; fonts are those of the test machine, so heights and line breaks differ on other systems; geometry is sampled on a grid.

## 3. Manual checks

Use a deployed build with the nine languages. Where no language is named, check English, Tamil, Malayalam and Arabic.

### 3.1 Screen readers
| # | Setup | Steps | Expected |
|---|---|---|---|
| S1 | NVDA, Windows, Firefox and Chrome | Header selector, then the account selector, in focus mode: arrow through the languages | Each language is spoken; the page does not change; Tab finds "Change language"; Enter applies; the new page's content is announced |
| S2 | As S1 | Open the list (Alt+Down), pick with Enter | The page changes once, to the picked language |
| S3 | JAWS, Windows, Chrome or Edge | S1 and S2 | As above |
| S4 | VoiceOver, macOS Safari | VO keys on the selector; open, pick | The pick applies; no change while only moving through the list |
| S5 | VoiceOver, iOS Safari | Swipe to the selector, double tap, pick in the wheel or menu, Done | The pick applies once. Note whether moving the wheel changes the page before Done |
| S6 | TalkBack, Android Chrome | As S5 | The pick applies once |
| S7 | Any | Landmarks, headings and reading order on home, a story, a game, parents, sign in, account | Header, main and footer are found; order is sensible; Arabic is read as Arabic |
| S8 | Any | Cause a failed download (offline, choose a language not yet loaded); save a language on the account screen offline | The failure and the save messages are announced once, in the right language |
| S9 | Any | Names and states of game controls, drawing canvas, colouring areas, song controls | Each has a meaningful name and state |

### 3.2 Zoom, text size and reflow
| # | Setup | Steps | Expected |
|---|---|---|---|
| Z1 | Desktop Chrome, Edge, Firefox, Safari; window 1280 px wide | Zoom 100% to 400% on home, a story, games, create, parents, sign in, account, admin | No sideways scrolling to read (drawing and game boards excepted if they need both directions); the header scrolls away before it takes over the screen; every link is usable |
| Z2 | Firefox "Zoom text only"; Chrome font size "Very large"; a minimum font size | Same pages | No clipped or overlapping text; header as in Z1 |
| Z3 | Browser text spacing bookmarklet (WCAG 1.4.12) | Same pages | Nothing is lost |
| Z4 | iOS and Android, pinch zoom, display text size at its largest | Same pages | Content and navigation stay usable; note where the header covers more than a third of what is visible |

### 3.3 Real devices and on-screen keyboards
| # | Steps | Expected |
|---|---|---|
| D1 | Phone portrait and landscape, small and large | In landscape the header scrolls away; rotating keeps the place and focus |
| D2 | Focus each text field on parents gate, search, sign in, account with the on-screen keyboard open, with and without the failure notice | The field being typed in is visible, not under the header or notice |
| D3 | Scroll so that the mobile address bar collapses and returns | The header does not jump or cover the page |
| D4 | Touch the selector, pick a language | Applies at once |
| D5 | Hardware keyboard on iPad and on Android | As K3 and K6 |
| D6 | Switch control and voice control ("choose Tamil") | The language changes once; every control can be reached |

### 3.4 Native select lists and keyboards by system
Automated tests cannot see the system's own list.

| # | Setup | Steps | Expected |
|---|---|---|---|
| K1 | Windows Chrome and Edge, closed selector | Arrows, Home, End, Page keys, letters | Only the selector changes; "Change language" appears |
| K2 | Windows Chrome and Edge, open list | Arrows then Enter; then Escape; then Tab; mouse | Enter and mouse apply. Note what Escape does: headless Chromium applies the highlighted language on Escape, which a page cannot prevent |
| K3 | Windows Firefox, closed and open | As K1 and K2 | As K1; in the open list nothing changes until the pick; Escape changes nothing |
| K4 | macOS Safari, Chrome, Firefox | Arrows and Space open the list; pick with Enter; Escape; type a name with the list closed | A pick applies at once; Escape changes nothing |
| K5 | macOS Safari without "Press Tab to highlight each item" | Move the selector without opening it, then Tab | Enter applies; note whether the button can be reached (Option+Tab) |
| K6 | Linux Chrome and Firefox | As K1 and K2 | As K1 and K2 |
| K7 | Windows with Tamil, Malayalam and Arabic keyboard layouts | Type a language's first letters on the closed selector | Only the selector changes |
| K8 | Account screen selector | As K1 to K4 on the account screen, signed in | As for the header selector. Nothing is saved until the choice is confirmed; "saved" is not shown beside a held choice |
| K9 | macOS and iPadOS Safari, hardware keyboard, with and without "Press Tab to highlight each item" | Tab and Option+Tab through home, a story, parents; Shift back up; at 100% and 400% zoom | Every link is reachable one of the two ways, shows a focus indicator, and is not under the header or the notice |
| K10 | macOS and iOS Safari, both selectors | Move to a language with a key, press Escape, then pick that same language with the pointer or by touch. Also: make a save fail on the account screen, then pick the refused language again | The language is applied. If nothing happens while the selector shows it, record a defect (R-45) |

### 3.5 Visual and system settings
| # | Steps | Expected |
|---|---|---|
| V1 | Windows contrast themes (forced colours), all pages | Focus indicators, the current page link, selected states and the notice remain visible |
| V2 | Focus indicator on every control type, on dark child pages and light grown-up pages, including over images | Clearly visible to a sighted keyboard user |
| V3 | Dark and light system themes; high and low display scaling | Nothing becomes unreadable |
| V4 | Reduced motion | No decorative movement; no smooth scrolling |
| V5 | Native speakers: `nav.applyLanguage` and the other unreviewed strings | Correct and natural |
| V6 | Measure text and control contrast on public and child pages with a colour picker, including header, hero, cards and notice over the lightest part of the background | At least 4.5:1 for text, 3:1 for large text and control boundaries |

## 4. Record of manual runs

None yet.
