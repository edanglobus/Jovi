# Acceptance: DB baseline (B03)

Each line becomes one pgTAP assertion with the same words. Tests are written before the SQL.

## Tables and rules

- [ ] Given the identity schema, when it is listed, then it has businesses, users, memberships, roles, permissions and role_permissions
- [ ] Given any table in identity, when RLS is checked, then RLS is on
- [ ] Given a business table in identity, when its columns are checked, then it has id, business_id, created_at, updated_at and deleted_at
- [ ] Given a row, when it is updated, then updated_at moves forward
- [ ] Given a phone that is not E.164, when a user or business is saved with it, then the database rejects it
- [ ] Given a tech percent outside 0 to 100, when a membership is saved with it, then the database rejects it
- [ ] Given a user with a membership in a business, when a second membership for the same business is added, then the database rejects it
- [ ] Given a user with a membership in business A, when a membership in business B is added, then it is saved
- [ ] Given a role of business B, when a membership in business A uses it, then the database rejects it
- [ ] Given the permission catalog, when it is read, then it holds every V0 action of the permission matrix

## Helpers

- [ ] Given a token with a business_id claim, when current_business_id() runs, then it returns that id
- [ ] Given a token with a sub claim, when current_user_id() runs, then it returns that user id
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
- [ ] Given a token without a business_id claim, when it reads any identity table, then it gets no business rows
- [ ] Given the anon role, when it reads any identity table, then it is denied
- [ ] Given a signed-in user, when they insert, update or delete in identity, then they are denied

## Harness

- [ ] Given a fresh database, when `scripts/db-test.sh` runs, then it applies every migration and runs every pgTAP test, and fails when a test fails

## Out of scope

- Putting `business_id` and `permissions` into the token (B04), the API's DB role (B04)
- Default roles per business and onboarding (B07); invites (B08); disabling a tech (B29)
- Audit trigger (B06). Time zone name validation (API, B07)
