# Acceptance: Disable a tech ends their sessions (B29)

Sources: `reference/v0-acceptance.md` Security ("Disabling a tech revokes all their sessions
within one minute"), `reference/product-spec.md` 8.6 ("disabling a tech revokes all sessions at
once but keeps history"; owner manages techs; deny by default; checks by the record's business,
ADR 0010). Database lines become pgTAP in `supabase/tests/disable_tech.sql`; API lines become
vitest in `apps/api/src/modules/identity/`.

## Database

- [ ] Given an owner and an active tech, when the owner disables the tech, then the tech's membership is not active and its row and percent stay
- [ ] Given a tech with sessions and refresh tokens, when the owner disables them, then every session and refresh token of that person is gone
- [ ] Given another person's sessions, when the owner disables a tech, then those sessions stay
- [ ] Given a disabled tech with a token issued before, when they read the business's rows, then they get none
- [ ] Given a disabled tech, when the owner disables them again, then the answer is the same and nothing else changes
- [ ] Given an owner, when they disable another owner or themselves, then the answer is not a technician and nothing changes
- [ ] Given a tech of the business, when they disable another tech, then the database rejects it
- [ ] Given an owner of another business, when they disable a tech of this one, then the database rejects it
- [ ] Given a removed membership or a person not in the business, when the owner disables them, then the answer is not found
- [ ] Given the disable function, when its grants are checked, then only the API role can run it
- [ ] Given an owner who disables a tech, when the audit log is read, then the membership change names the owner

## API

- [ ] Given an owner, when they disable a tech, then they get 200 with the member not active
- [ ] Given an owner, when they disable an owner, then they get 409 not_a_technician
- [ ] Given an owner, when they disable someone not in the business, then they get 404 not_found
- [ ] Given a tech, when they disable someone, then they get 403 and the database is not called
- [ ] Given a business the caller is not in, when they disable someone in it, then they get 404 and the database is not called
- [ ] Given a body without a user id, when it is posted, then the answer is 400 validation_failed

## Out of scope

- Turning a tech back on (a new invite does it, B08) and the team screen
- A disabled tech gets no offers and cannot accept (B13)
- Removing a person and their sessions (B46); devices screen with remote sign-out (later)
- A database 42501 from a stale token answers 500, not 403 (B54)
