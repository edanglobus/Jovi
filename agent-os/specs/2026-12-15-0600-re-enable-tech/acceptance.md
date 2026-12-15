# Acceptance: Re-enable a disabled tech; disable checks permissions (B111)

Each line becomes one test with the same words. Tests are written before code.
Traces: product-spec 8.6 ("Manage techs and split percents": owner only; "disabling a tech
closes that business at once but keeps history"; "code checks actions, never roles"; deny by
default), V0 acceptance Security (permission matrix rows tested with denied cases; disabling
blocks that business at once), the B111 backlog row. Database lines become pgTAP in
`supabase/tests/re_enable_tech.sql`; API lines become vitest in `apps/api/src/modules/identity/`.

## Re-enable (database)

- [ ] Given a disabled tech at 40%, when the owner re-enables them, then the membership is active again with the same role and tech_percent 40, and no invite is made
- [ ] Given a re-enabled tech, when they read the business's rows with their token, then they get them again (live RLS)
- [ ] Given a re-enabled tech, when the access token hook builds their next token, then its claims list the business with the tech's actions
- [ ] Given an active member, when the owner re-enables them, then the answer is the same member, nothing changes and no audit row is written
- [ ] Given a disabled tech whose phone changed while disabled, when the owner re-enables them, then the membership is active again (it follows the person, not the phone)
- [ ] Given a removed person, a removed membership or a person not in the business, when the owner re-enables them, then the answer is not found and nothing changes
- [ ] Given a disabled member whose role holds `business.manage`, when the owner re-enables them, then the answer is protected_member and nothing changes
- [ ] Given a tech who serves businesses A and B and is disabled in both, when the owner of A re-enables them, then only their A membership is active
- [ ] Given a disabled tech with sessions in another business, when the owner re-enables them, then those sessions stay
- [ ] Given an owner who re-enables a tech, when the audit log is read, then it has one update row on identity.memberships by the owner naming active, old false and new true

## Disable checks permissions, not the role name (database)

- [ ] Given a member whose role is not `technician` and holds no `business.manage` (say a helper with `job.accept`), when the owner disables them, then the membership is not active and their sessions end
- [ ] Given a member whose role holds `business.manage`, whatever its name, when the owner disables them, then the answer is protected_member and nothing changes
- [ ] Given a role named `technician` that was given `business.manage`, when the owner disables a member with it, then the answer is protected_member and nothing changes
- [ ] Given a caller with `team.manage` but not `business.manage`, when they disable themselves, then the answer is protected_member and nothing changes
- [ ] Given the only owner of a business, when they disable themselves, then the answer is protected_member and they stay active
- [ ] Given the existing B29 lines, when they run with the new function, then they pass, the owner case now answering protected_member

## Permissions (database)

- [ ] Given a tech of the business, when they re-enable another tech, then the database rejects it
- [ ] Given an owner of another business, when they re-enable a tech of this one, then the database rejects it
- [ ] Given a disabled tech, when they re-enable themselves, then the database rejects it (a disabled member has no actions there)
- [ ] Given the re-enable function, when its grants are checked, then only `jovi_api` may run it
- [ ] Given the `authenticated` role, when it tries to update identity.memberships directly, then it is refused

## API

- [ ] Given an owner, when they re-enable a disabled tech, then they get 200 with the member active
- [ ] Given an owner, when they re-enable an active tech, then they get 200 with the member active
- [ ] Given an owner, when they re-enable or disable a member who holds `business.manage`, then they get 409 protected_member
- [ ] Given an owner, when they re-enable someone not in the business, then they get 404 not_found
- [ ] Given a tech, when they re-enable someone, then they get 403 permission_denied and the database is not called
- [ ] Given a business the caller is not in, when they re-enable someone in it, then they get 404 and the database is not called
- [ ] Given a signed-in person with no business, when they re-enable someone, then they get 403 no_business
- [ ] Given a body without a user id or with a user id that is not a UUID, when it is posted, then the answer is 400 validation_failed

## Out of scope

- **Ending sessions on disable only when no other business is left**: B117 (Edan, issue 52). This
  item keeps the session lines of `identity.disable_member` as they are; B117 changes them next
- **Disabling or re-enabling a co-owner** (someone who holds `business.manage`): refused here, as
  today. Letting an owner disable a co-owner, and how ownership passes, is a product decision for
  later (partner role is V1, 8.6)
- **Changing the role on re-enable**: re-enable keeps the role and percent the person had (8.6
  "keeps history"). A new invite still brings a disabled tech back as a technician with the
  invite's percent (B08); the owner changes a percent with B110
- **A removed person** comes back only by restore (B36) or a new account; re-enable answers 404
- **Team list and buttons**: B114 (list), B103 (web); the phone has no approved design yet
- **Token refresh**: a re-enabled tech's current token lists the business only after its next
  refresh (up to 1 hour) or a new sign-in; the API door reads the token, the database is live
- A disabled tech gets no offers and cannot accept (B13, done)
