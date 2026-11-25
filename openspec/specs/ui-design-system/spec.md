# ui-design-system Specification

## Purpose
Defines the shared visual language of the app — design tokens, typography, component behaviour contracts, accessibility, layout, and weight rules — that every screen renders with, so the product reads as one calm, first-party experience.
## Requirements
### Requirement: Design tokens are the single source of truth
Colour, type scale, spacing, radius and elevation SHALL be defined once as CSS custom properties, and components or component styles SHALL NOT introduce colour values (hex, rgb) or raw pixel sizes outside that token set.

#### Scenario: Approved palette values
- **WHEN** the token source is read
- **THEN** the palette contains exactly sky `#CFE8E4`, neem `#4F8F3A`, soil `#4A3224`, turmeric `#F2B632`, hibiscus `#D94F7A`, slate `#2B3A47`

#### Scenario: No stray colour literals
- **WHEN** an automated check scans the app source for hex/rgb colour literals
- **THEN** every literal found is either defined in the token source or fails the check

#### Scenario: No raw pixel or hex literals in components
- **WHEN** an automated check scans component files and their styles for hex colours and pixel size values
- **THEN** none are found and the check passes; introducing one fails the build

### Requirement: User-facing text comes from locale files
Components SHALL contain structure and behaviour only: no user-facing string literal may appear in JSX. Every visible string SHALL resolve from a locale file, and each key SHALL exist in every supported locale.

#### Scenario: Lint gate rejects string literals in JSX
- **WHEN** a component containing a user-facing string literal in JSX is linted
- **THEN** the quality gate reports an error and the build fails

#### Scenario: Rendered text exists in every locale
- **WHEN** the screens are rendered under each supported locale
- **THEN** every visible string resolves to a key present in that locale's files

### Requirement: Interaction behaviour numbers are configuration
Note duration, throttle window and minimum hit areas SHALL live in a single typed configuration source; changing those values SHALL change behaviour with no component edits.

#### Scenario: Configuration drives behaviour
- **WHEN** the note duration, throttle window or minimum hit area in the UI configuration is changed
- **THEN** the corresponding behaviour changes and the affected test passes without any component file being modified

### Requirement: Fluid self-hosted typography
Child-facing surfaces SHALL use the typeface Baloo Thambi 2 and parent-facing surfaces SHALL use Hind Madurai, both served from the app's own origin, with sizes following a fluid `clamp()` scale.

#### Scenario: No third-party font requests
- **WHEN** the app loads with network recording enabled
- **THEN** no request to any font CDN is made and all font files are served from the app origin

#### Scenario: Fluid scale responds to viewport
- **WHEN** the viewport width changes from 360px to 1280px
- **THEN** a page heading's computed font-size grows monotonically and stays within its declared `clamp()` bounds

### Requirement: Text contrast meets WCAG AA
All visible text SHALL achieve WCAG 2.1 AA contrast against its actual rendered background: at least 4.5:1 for normal text and 3:1 for large text.

#### Scenario: Automated contrast audit passes
- **WHEN** an automated contrast check runs over each screen at 360px
- **THEN** every text node meets the ratio required for its size and weight

#### Scenario: High-risk colours are not body text
- **WHEN** the screens are audited
- **THEN** turmeric and hibiscus are never used as small body-text colours on the sky background

### Requirement: Touch target sizes
Interactive elements on child-facing screens SHALL have a hit area of at least 56×56px; elements on parent-facing screens SHALL have a hit area of at least 44×44px.

#### Scenario: Child-side targets
- **WHEN** child home buttons are measured
- **THEN** each reports a hit box of at least 56px in both width and height

#### Scenario: Parent-side targets
- **WHEN** parent area and sign-in controls are measured
- **THEN** each reports a hit box of at least 44px in both width and height

### Requirement: Visible keyboard focus
Every interactive element SHALL show a focus indicator that is visually distinguishable from its unfocused state when navigated by keyboard.

#### Scenario: Tab traversal
- **WHEN** Tab moves focus through all controls on a screen
- **THEN** each focused control renders a visible focus ring and no control is focus-trapped

### Requirement: No horizontal scrolling
No screen SHALL cause horizontal document scroll at 360px, 768px or 1280px viewport widths.

#### Scenario: Scroll width check
- **WHEN** each screen is loaded at 360px, 768px and 1280px
- **THEN** `document.scrollWidth` is less than or equal to `document.clientWidth` in every case

### Requirement: Reduced motion disables non-essential animation
When the OS or browser reports `prefers-reduced-motion: reduce`, the rain moment and all non-essential animations SHALL be disabled while all content and controls remain usable.

#### Scenario: Rain and animation suppressed
- **WHEN** the app is loaded with reduced motion emulated
- **THEN** no entry/ambient animation runs and every screen element is still visible and operable

### Requirement: First-load weight budget
The first load (HTML, CSS, JS and both font files, gzipped, at 360px over slow 4G) SHALL NOT exceed the budget declared in the project's budget data file (250 KB).

#### Scenario: Budget gate
- **WHEN** the production build's first-load resources are measured
- **THEN** their combined gzip transfer size is at most the declared budget

#### Scenario: Budget file is authoritative
- **WHEN** the declared budget is lowered below the current build size
- **THEN** the weight check fails, and raising it above passes again

### Requirement: Visual review screenshots
The automated test suite SHALL capture screenshots of every screen at 360px, 768px and 1280px widths for human review.

#### Scenario: Screenshots exist for all widths
- **WHEN** the screenshot job completes
- **THEN** a PNG exists for each screen at each of the three widths

### Requirement: Product identity is Mannvaasam
The app SHALL present itself as "Mannvaasam" in the document title, PWA manifest and page headings, and no "Thinnai Kids" strings SHALL remain in app source or tests.

#### Scenario: Name applied
- **WHEN** the app is opened
- **THEN** the document title and manifest name read "Mannvaasam"

#### Scenario: Old name fully removed
- **WHEN** the source and tests are searched for "Thinnai Kids"
- **THEN** there are no matches

### Requirement: Style stays hand-crafted, not template-generic
UI SHALL avoid generic template patterns: no CSS gradient washes on screen backgrounds, no all-caps eyebrow labels, and at most two distinct elevation (shadow) treatments across the app.

#### Scenario: No gradient washes
- **WHEN** source CSS/TSX is scanned for background gradients
- **THEN** none are found on screen-level backgrounds

#### Scenario: Elevation stays restrained
- **WHEN** the elevation tokens are read
- **THEN** there are no more than two distinct shadow definitions

