## Purpose

Defines how the application boots and behaves as an installable, offline-capable
PWA shell: initial load, offline behaviour, language default, navigation, and
the guarantee that it ships without ads or trackers.

## ADDED Requirements

### Requirement: App shell loads on first visit
The system SHALL render the application shell when a user opens the app URL in
a supported browser, without requiring any account or sign-in.

#### Scenario: First visit renders the app
- **WHEN** a new visitor opens the app URL with a network connection
- **THEN** the app shell renders and presents the default (child-facing) route
- **AND** no sign-in or onboarding wall blocks the initial load

### Requirement: No ads, trackers, or third-party scripts
The app shell SHALL NOT load advertising, analytics, tracking, or marketing
scripts from any origin.

#### Scenario: Clean network traffic on load
- **WHEN** the app shell loads in a browser with a network log
- **THEN** all requests originate from first-party origins (app host and its
  own static asset host)
- **AND** no request matches a known advertising, analytics, or tracking domain

### Requirement: Installable as a PWA
The system SHALL be installable to the home screen: it provides a web manifest
with name, icons, and start URL, and meets the browser's installability
criteria.

#### Scenario: Install prompt available
- **WHEN** a user browses the app over HTTPS in a browser that shows an
  install prompt
- **THEN** the browser offers to install the app
- **AND** the installed app opens on the app's start route with the app name
  and icon

### Requirement: Offline app shell
After the first successful load, the system SHALL serve the app shell from
local cache when the device is offline, so navigation within the shell still
works. Content media (reels, audio) is exempt from this requirement.

#### Scenario: Offline revisit
- **GIVEN** the app shell has loaded successfully at least once
- **WHEN** the device goes offline and the user reopens the app
- **THEN** the shell loads from cache
- **AND** navigation between shell routes works
- **AND** a clear offline state is shown for any action requiring network

### Requirement: Default language is English
The UI SHALL render in English when no language preference has been stored.

#### Scenario: First run language
- **GIVEN** no stored language preference exists
- **WHEN** the app shell renders
- **THEN** all UI text is displayed in English

### Requirement: Route navigation with not-found fallback
The system SHALL serve distinct routes for the child-facing area and the parent
area, and SHALL render a not-found page for any unknown URL.

#### Scenario: Navigate to parent area
- **WHEN** the user navigates to the parent area route
- **THEN** the parent area placeholder renders

#### Scenario: Unknown URL
- **WHEN** the user opens a URL that matches no defined route
- **THEN** the not-found page renders with a link back to the child-facing area
