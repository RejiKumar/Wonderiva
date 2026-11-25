## Purpose

How a parent registers, signs in and out, chooses the app language, and
deletes their account and all associated data. Children never authenticate;
every failure case a parent can hit is defined here.

## ADDED Requirements

### Requirement: Parent signs up with email and password
The system SHALL let a parent create an account by providing only an email
address and a password, and SHALL NOT request any other personal data during
sign-up.

#### Scenario: Successful sign-up
- **GIVEN** a visitor on the sign-up screen
- **WHEN** they submit a unique email and a password that meets the password
  policy
- **THEN** an account is created and they are signed in
- **AND** the parent area becomes accessible
- **AND** no name, phone number, address, or child data was requested or
  stored beyond email and password

#### Scenario: Duplicate email rejected
- **GIVEN** an email address already registered
- **WHEN** a visitor submits that email on the sign-up screen
- **THEN** a clear error is shown
- **AND** no new account is created
- **AND** the existing account is unaffected

#### Scenario: Password below policy rejected
- **WHEN** a visitor submits a password shorter than the stated minimum
- **THEN** a clear error naming the minimum length is shown
- **AND** no account is created

### Requirement: Parent signs in with correct credentials
The system SHALL sign a parent in only with a matching email and password,
and SHALL persist the session on the device across app restarts until the
parent signs out.

#### Scenario: Successful sign-in
- **GIVEN** a registered parent with a confirmed email
- **WHEN** they submit the correct email and password
- **THEN** they are signed in and land in the parent area

#### Scenario: Wrong password
- **GIVEN** a registered parent
- **WHEN** they submit the correct email with a wrong password
- **THEN** a generic error "Incorrect email or password" is shown
- **AND** they remain on the sign-in screen
- **AND** no session is created

#### Scenario: Unknown email
- **WHEN** a visitor submits an email that is not registered with any password
- **THEN** the same generic error "Incorrect email or password" is shown
- **AND** the response is visually and textually identical to the
  wrong-password case

#### Scenario: Session survives restart
- **GIVEN** a signed-in parent who closes and reopens the app
- **WHEN** the app loads
- **THEN** they are still signed in without re-entering credentials

### Requirement: Parent signs out
The system SHALL let a signed-in parent end their session; after sign-out,
parent-only areas SHALL be inaccessible until the parent signs in again.

#### Scenario: Sign-out
- **GIVEN** a signed-in parent
- **WHEN** they choose sign out
- **THEN** the session is terminated locally and remotely
- **AND** navigating to the parent area redirects to the sign-in screen

### Requirement: Parent selects the app language
The system SHALL store one language per parent account, default to English
when no preference is set, and render the UI in the stored language.

#### Scenario: Default language
- **GIVEN** a parent with no stored language preference
- **WHEN** the app renders
- **THEN** all UI text is in English

#### Scenario: Parent sets a language
- **GIVEN** a signed-in parent
- **WHEN** they select a supported language in the parent area
- **THEN** the choice is stored on their account
- **AND** subsequent app sessions render in that language

### Requirement: Parent deletes their account and all data
The system SHALL let a parent permanently delete their account; deletion SHALL
remove the parent's authentication record and every child profile they own,
and SHALL NOT leave any readable application data behind.

#### Scenario: Successful account deletion
- **GIVEN** a signed-in parent who owns child profiles
- **WHEN** they confirm account deletion
- **THEN** their authentication login no longer works
- **AND** all of their child profile rows are removed from the database
- **AND** the app returns to the signed-out state

#### Scenario: Deletion cancelled
- **WHEN** the parent cancels the deletion confirmation
- **THEN** the account and all profiles remain unchanged
