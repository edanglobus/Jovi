# Acceptance: Many businesses per person (B34)

Each line becomes one test with the same words. Sources: `reference/product-spec.md` 8.4 (a tech
can serve many businesses) and 8.6 (permissions per action), ADR 0010 (Edan, issue #19).
Replaces the single-business lines of B03 (helpers, "token without a business_id claim") and B04
(hook, caller, "no business").

## Access token hook (pgTAP, `access_token_hook.sql`)

- [x] Given a user with active memberships in two live businesses, when a token is issued, then it carries both businesses, each with its own role's permission keys
- [x] Given a role permission that is soft-deleted, when a token is issued, then that key is not in the business's permissions
- [x] Given a disabled membership, when a token is issued, then that business is not in the token
- [x] Given a soft-deleted membership, when a token is issued, then that business is not in the token
- [x] Given a membership in a soft-deleted business, when a token is issued, then that business is not in the token
- [x] Given a membership whose role is soft-deleted, when a token is issued, then that business is not in the token
- [x] Given a user whose own row is soft-deleted, when a token is issued, then it has no businesses
- [x] Given incoming claims that already hold businesses, a business_id or permissions, when the user has no membership, then the token has none of them
- [x] Given user_metadata that names a business, when a token is issued, then the businesses come only from memberships
- [x] Given any token, when the hook runs, then every other claim is kept unchanged
- [x] Given the authenticated or anon role, when they call the hook, then they are denied

## Helpers (pgTAP, `platform_helpers.sql`)

- [x] Given a token with a sub claim, when current_user_id() runs, then it returns that user id
- [x] Given a person with active memberships in two live businesses, when my_business_ids() runs, then it returns both and no other
- [x] Given a person whose role in a business holds a key, when can(business, key) runs, then it is true
- [x] Given a person whose role in a business lacks a key, when can(business, key) runs, then it is false
- [x] Given a person who holds a key only in another business, when can(business, key) runs for this business, then it is false
- [x] Given a disabled membership or a soft-deleted business, when can(business, key) runs, then it is false
- [x] Given a token whose claims name a business and keys the person does not hold, when the helpers run, then they ignore the claims
- [x] Given a token without a sub claim, when the helpers run, then they return no business and false

## Row access (pgTAP, `identity_rls.sql`)

- [x] Given a person in businesses A and C, when they read businesses, roles and role_permissions, then they get rows of A and C and none of B
- [x] Given a person who manages the team in A and is a tech in C, when they read memberships, then they get every membership of A and only their own in C
- [x] Given a person who manages the team in A and is a tech in C, when they read users, then they get the users of A and not a user only in C
- [x] Given a person whose membership in C is disabled, when they read business tables, then rows of C are gone at once and rows of A stay
- [x] Given a signed-in user with no active membership, when they read any identity table, then they get no business rows

## Token check (API, `auth.test.ts`)

- [x] Given a valid token, when the route runs, then it sees the caller's user id and each business with its permissions
- [x] Given a token whose businesses claim holds bad business ids or unknown keys, when it arrives, then those are dropped, never trusted

## Permissions (API, `auth.test.ts`)

- [x] Given a caller whose permissions in any business list the route's action, when they call it, then the route runs
- [x] Given a caller without the route's action in any business, when they call it, then they get 403 permission_denied and the route does not run
- [x] Given a caller with no business, when they call a route that needs an action, then they get 403 no_business
- [x] Given a caller whose role in the record's business holds the action, when they act on that record, then the action runs
- [x] Given a caller who holds the action only in another business, when they act on a record of a business they are a member of, then they get 403 permission_denied
- [x] Given a caller who is not a member of the record's business, when they act on it, then they get 404 not_found

## Out of scope

- Lists with a business filter and the create screen's business field: each list and create
  route adds them (B10, B12, B24). RLS already returns rows of every active membership
- Money per business (balances, ledger, settlements): no money table yet. Rule added to
  `standards/database/rls.md` for B16-B18
- Revoking a removed permission in the API before the token expires (B29)
