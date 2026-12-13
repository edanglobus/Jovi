# Acceptance: DB baseline (B03)

> Superseded in part by B34 (`2026-12-13-1135-many-businesses`): the single `business_id`
> claim, `current_business_id()`, `has_permission(key)` and the "no business" lines.

Each line becomes a pgTAP assertion with the same words (a suffix in brackets when one line needs several). Tests are written before the SQL.

## Tables and rules

- [ ] Given the identity schema, when it is listed, then it has businesses, users, memberships, roles, permissions and role_permissions
- [ ] Given any table in identity, when RLS is checked, then RLS is on
- [ ] Given a business table in identity (memberships, roles, role_permissions; businesses is the business itself, users and permissions are not tied to one), when its columns are checked, then it has id, business_id, created_at, updated_at and deleted_at
- [ ] Given a row, when it is updated, then updated_at moves forward
- [ ] Given a phone that is not E.164, when a user or business is saved with it, then the database rejects it
- [ ] Given a tech percent outside 0 to 100, when a membership is saved with it, then the database rejects it
- [ ] Given a tech percent outside 0 to 100, when a business default is saved with it, then the database rejects it
- [ ] Given a user with a membership in a business, when a second membership for the same business is added, then the database rejects it
- [ ] Given a user with a membership in business A, when a membership in business B is added, then it is saved
- [ ] Given a role of business B, when a membership in business A uses it, then the database rejects it
- [ ] Given the permission catalog, when it is read, then it holds every V0 action of the permission matrix

## Helpers

- [ ] Given a token with a business_id claim, when current_business_id() runs, then it returns that id
- [ ] Given a token with a sub claim, when current_user_id() runs, then it returns that user id
- [ ] Given a token whose permissions are not a list, when has_permission(key) runs, then it is false
- [ ] Given a token without a business_id claim, when current_business_id() runs, then it returns null
- [ ] Given a token whose permissions list a key, when has_permission(key) runs, then it is true
- [ ] Given a token whose permissions do not list a key, when has_permission(key) runs, then it is false

## Permissions (business isolation)

- [ ] Given users of business A and B, when user A reads businesses, then they get only business A
- [ ] Given users of business A and B, when user A reads memberships, roles and role_permissions, then they get only rows of business A
- [ ] Given a tech of business A, when they read memberships, then they get only their own
- [ ] Given an owner of business A, when they read memberships, then they get every membership of business A
- [ ] Given a tech, when they read users, then they get only themselves
- [ ] Given an owner of business A, when they read users, then they get the users of business A and not a user only in business B
- [ ] Given a soft-deleted membership, when the owner reads memberships and users, then that membership and its user are hidden
- [ ] Given a token without a business_id claim, when it reads any identity table, then it gets no business rows
- [ ] Given the anon role, when it reads any identity table, then it is denied
- [ ] Given a signed-in user, when they insert, update or delete in identity, then they are denied

## Harness

- [ ] Given a fresh database, when `scripts/db-test.sh` runs, then it applies every migration and runs every pgTAP test, and fails when a test fails (checked by hand and by the CI `db` job, not by pgTAP)

## Out of scope

- Putting `business_id` and `permissions` into the token (B04), the API's DB role (B04). RLS
  trusts the claim, so B04 must set it only from an active membership, at the top level of the
  token (never from `user_metadata`), and test that a user of B with a token for A gets nothing
- Allow and deny tests for each permission matrix row (B05 and the module that uses each key)
- UUIDv7 ids are made on the device (8.4); the DB default `gen_random_uuid()` is only a fallback
- Default roles per business and onboarding (B07); invites (B08); disabling a tech (B29)
- Audit trigger (B06). Time zone name validation (API, B07)
