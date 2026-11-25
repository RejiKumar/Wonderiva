## Purpose

How a parent creates, lists, and deletes child profiles — nickname and age
range only — with strict input limits, per-account isolation, and the
guarantee that children never authenticate.

## ADDED Requirements

### Requirement: Parent creates a child profile
The system SHALL let a signed-in parent create a child profile containing
exactly a nickname and an age range, and SHALL NOT collect a child's email,
photo, birthdate, or any other personal data.

#### Scenario: Successful creation
- **GIVEN** a signed-in parent
- **WHEN** they submit a valid nickname and select an age range
- **THEN** the profile is stored and appears in the profile list
- **AND** the stored record contains only nickname, age range, ownership, and
  a creation timestamp

#### Scenario: Missing or invalid input rejected
- **WHEN** the nickname is empty, exceeds 30 characters, or the age range is
  not one of the supported values
- **THEN** a clear validation error is shown
- **AND** no profile is created

#### Scenario: Duplicate nickname rejected
- **GIVEN** a parent who already owns a profile named "Kavi"
- **WHEN** they create another profile with the nickname "kavi"
- **THEN** a clear duplicate error is shown
- **AND** no second profile is created
- **AND** nicknames identical across different parent accounts are still
  allowed

### Requirement: Parent sees only their own profiles
The system SHALL return only profiles owned by the authenticated parent, and
SHALL deny access to profiles owned by any other account.

#### Scenario: Own profiles listed
- **GIVEN** a signed-in parent who owns two profiles
- **WHEN** they open the profile list
- **THEN** exactly those two profiles are shown

#### Scenario: Cross-account isolation
- **GIVEN** parent A who owns a profile, and parent B signed in on the same
  device
- **WHEN** parent B requests parent A's profile by its identifier
- **THEN** the profile is not returned
- **AND** parent B's list is unaffected

### Requirement: Parent deletes a child profile
The system SHALL require an explicit confirmation before deleting a child
profile, and SHALL delete it permanently and immediately afterwards.

#### Scenario: Deletion after confirmation
- **GIVEN** a parent viewing their profile list
- **WHEN** they request deletion of a profile and confirm
- **THEN** the profile is removed permanently
- **AND** it disappears from both the parent's list and the child-facing
  profile picker
- **AND** re-requesting the same profile identifier returns nothing

#### Scenario: Deletion cancelled
- **WHEN** the parent cancels the confirmation
- **THEN** the profile remains unchanged

### Requirement: Children never authenticate
The system SHALL offer no way for a child to sign up, sign in, or hold
credentials; child profiles SHALL be reachable only through an authenticated
parent session on the device.

#### Scenario: No child credential path exists
- **WHEN** a user inspects the sign-up and sign-in screens
- **THEN** there is no option to register or log in as a child
- **AND** no screen ever prompts a child for an email or password

#### Scenario: Profile access requires parent session
- **GIVEN** a device with no authenticated parent session
- **WHEN** the child-facing profile picker loads
- **THEN** profiles cannot be listed until a parent signs in
