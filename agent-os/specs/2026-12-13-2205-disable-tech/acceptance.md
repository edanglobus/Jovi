# Acceptance: Disable a tech ends their sessions (B29)

Sources: `reference/v0-acceptance.md` Security ("Disabling a tech revokes all their sessions
within one minute"), `reference/product-spec.md` 8.6 ("disabling a tech revokes all sessions at
once but keeps history"; owner manages techs; deny by default; checks by the record's business,
ADR 0010). Database lines become pgTAP in `supabase/tests/disable_tech.sql`; API lines become
vitest in `apps/api/src/modules/identity/`.

## Database

- [x] Given an owner and an active tech, when the owner disables the tech, then the tech's membership is not active and its row and percent stay
- [x] Given a tech with sessions and refresh tokens, when the owner disables them, then every session and refresh token of that person is gone
- [x] Given an open invite for the tech's phone, when the owner disables them, then the invite stops working
- [x] Given another person's sessions, when the owner disables a tech, then those sessions stay
- [x] Given a disabled tech with a token issued before, when they read the business's rows, then they get none
- [x] Given a disabled tech, when the owner disables them again, then the answer is the same, nothing else changes and their new sessions stay
- [x] Given an owner, when they disable another owner or themselves, then the answer is not a technician and nothing changes
- [x] Given a tech of the business, when they disable another tech, then the database rejects it
- [x] Given an owner of another business, when they disable a tech of this one, then the database rejects it
- [x] Given a removed membership or a person not in the business, when the owner disables them, then the answer is not found
- [x] Given the disable function, when its grants are checked, then only the API role can run it
- [x] Given an owner who disables a tech, when the audit log is read, then the membership change names the owner

## API

- [x] Given an owner, when they disable a tech, then they get 200 with the member not active
- [x] Given an owner, when they disable an owner, then they get 409 not_a_technician
- [x] Given an owner, when they disable someone not in the business, then they get 404 not_found
- [x] Given a tech, when they disable someone, then they get 403 and the database is not called
- [x] Given a business the caller is not in, when they disable someone in it, then they get 404 and the database is not called
- [x] Given a body without a user id, when it is posted, then the answer is 400 validation_failed

## Out of scope

- Turning a tech back on (a new invite does it, B08) and the team screen
- A disabled tech gets no offers and cannot accept (B13)
- Removing a person and their sessions (B46); devices screen with remote sign-out (later)
- A database 42501 from a stale token answers 500, not 403 (B58, PR #44)

## Changed later

- 2026-12-14 Edan (issue 52): disabling closes only that business. The database blocks it at once;
  sessions end only when the person has no other active business, so other employers are not
  signed out. An old token may still list the business until its refresh (up to 1 hour), but the
  database refuses it. Built in B117
- 2026-12-15 B111 (`2026-12-15-0600-re-enable-tech`): disable checks actions, not the role name.
  Anyone without `business.manage` can be disabled, never the caller; 409 is now
  `protected_member`. An owner can turn a disabled member back on with no invite
