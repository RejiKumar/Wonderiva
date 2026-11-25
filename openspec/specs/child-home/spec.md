# child-home Specification

## Purpose
Defines the child-facing home as an illustrated village scene that reflects the time of day, plays one short rain moment, and reacts gently to a child's touch — staying still, offline, and free of navigation or tracking.
## Requirements
### Requirement: Child home is an illustrated village scene
The child home screen SHALL present a layered illustration containing a tamarind tree, a kolam and a pond as its primary interface, not a list of cards. Profile choice and grown-up access SHALL remain reachable on the same screen.

#### Scenario: Scene renders with the three objects
- **WHEN** the child home screen loads
- **THEN** the tamarind tree, kolam and pond are visible as part of a scene illustration

#### Scenario: Profile choice preserved
- **WHEN** a parent session exists on the device
- **THEN** the child profile choices are still selectable on the child home screen

#### Scenario: Calm signed-out state preserved
- **WHEN** no parent session exists
- **THEN** the screen shows the calm "ask a grown-up" state with no error styling

### Requirement: Scene objects are defined by data, not code
The set of tappable objects SHALL be defined by a manifest data source holding each object's id, label key, note key, animation name, art asset reference, position and size within the scene, and a `target` field that is `null` for now. Adding a manifest entry SHALL produce an additional operable button with no component code change, and the manifest SHALL ship with the build so the scene works offline.

#### Scenario: Three objects defined by the manifest
- **WHEN** the manifest is loaded
- **THEN** it contains the tamarind tree, kolam and pond entries, each with `target: null` and mappings to its animation, art, position and size

#### Scenario: A fourth object needs no code change
- **WHEN** a valid fourth entry is added to a test manifest
- **THEN** four operable buttons render with correct labels and notes, and no component file was modified

#### Scenario: Manifest keys exist in every locale
- **WHEN** every `labelKey` and `noteKey` in the manifest is checked against each supported locale's files
- **THEN** every key resolves in every locale, including `ta` entries flagged as needing review

#### Scenario: Scene works offline from the shipped manifest
- **WHEN** the app has loaded once and the device goes offline
- **THEN** the scene still renders all manifest objects

### Requirement: Invalid manifest degrades safely
Manifest validation SHALL fail loudly in development and degrade gracefully in production.

#### Scenario: Development fails loudly
- **WHEN** a development build starts with a manifest that fails schema validation
- **THEN** startup fails with a clear error naming the invalid entry

#### Scenario: Production skips invalid entries
- **WHEN** a production build loads a manifest containing one invalid entry
- **THEN** all valid objects render and the invalid entry is absent without breaking the screen

### Requirement: Sky and light follow time of day
The scene's sky and lighting colours SHALL be derived from the device's local clock (morning, day, evening, night) without any network request or stored state.

#### Scenario: Palette matches the clock
- **WHEN** the local clock reads 09:00, 13:00, 19:00 and 23:00
- **THEN** the scene renders the morning, day, evening and night lighting treatments respectively

#### Scenario: No network for lighting
- **WHEN** the scene decides its lighting
- **THEN** no network request is made and nothing is written to storage

### Requirement: One rain moment on load, then stillness
On first load the scene SHALL play one short rain animation lasting a few seconds and then become still; no ambient or looping animation SHALL continue afterwards.

#### Scenario: Rain plays once
- **WHEN** the page loads
- **THEN** a rain animation runs a single time and all rain motion has stopped within 5 seconds of load

#### Scenario: Scene is still afterwards
- **WHEN** the rain has finished
- **THEN** no element on the screen has a continuously running animation

#### Scenario: Reduced motion skips the rain
- **WHEN** `prefers-reduced-motion: reduce` is active at load
- **THEN** the rain does not play and the scene is still from the start

### Requirement: Scene objects react locally to a tap
Each scene object SHALL be a real button with an accessible name. Tapping it SHALL play that object's short animation and show a speech-bubble note near the object for 2–4 seconds, with no navigation, no URL change, no network request, no analytics call and no stored state.

#### Scenario: Each object shows its own note
- **WHEN** the tamarind tree, kolam and pond are tapped in turn
- **THEN** the tree shows "Stories are growing here. Come back soon!", the kolam shows "Games are getting ready. Come back soon!" and the pond shows "Rhymes are on their way. Come back soon!", each disappearing after 2–4 seconds

#### Scenario: No navigation or tracking on tap
- **WHEN** any scene object is tapped
- **THEN** `location.pathname` is unchanged and zero network requests are issued during the interaction

#### Scenario: Note copy comes from i18n
- **WHEN** the locale is English the notes show the English strings, and when the locale is set to `ta` in a test the notes show the Tamil strings
- **THEN** no note text is hard-coded in component source

### Requirement: Scene objects are operable by keyboard and assistive tech
Scene objects SHALL be keyboard operable (Enter/Space), show a visible focus ring, expose a hit area of at least 56px, and announce their note to assistive technology politely.

#### Scenario: Keyboard activation
- **WHEN** a scene object is focused and Enter or Space is pressed
- **THEN** its animation and note activate exactly as a tap would

#### Scenario: Note is announced
- **WHEN** a note appears
- **THEN** it is announced by screen readers via a polite live region without stealing focus

### Requirement: At most one note at a time
Rapid or repeated taps SHALL never show more than one note simultaneously; a new activation replaces any note currently showing.

#### Scenario: Ten rapid taps
- **WHEN** the objects are tapped ten times in quick succession
- **THEN** no more than one note element is visible at any moment

### Requirement: Reduced motion shows the note without animation
When `prefers-reduced-motion: reduce` is active, tapping an object SHALL still show the note but SHALL skip the object's animation.

#### Scenario: Note without animation
- **WHEN** reduced motion is active and a scene object is tapped
- **THEN** the note appears without any animated transition and no object animation plays

### Requirement: Route set is unchanged
This screen SHALL not add, remove or rename any route; the set of routes remains exactly the child home (`/`), the guarded parent area (`/parent`), and the wildcard not-found route.

#### Scenario: Route set matches the original three
- **WHEN** the routing tests run
- **THEN** `/` renders the child home, `/parent` renders guarded parent content, an unknown path renders not-found, and no other routes exist

