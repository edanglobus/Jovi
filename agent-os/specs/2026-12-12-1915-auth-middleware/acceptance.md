# Acceptance: API auth middleware (B04)

> Superseded in part by B34 (`2026-12-13-1135-many-businesses`): the single `business_id`
> claim, `current_business_id()`, `has_permission(key)` and the "no business" lines.

Each line becomes one test with the same words. Tests are written before code.

## Access token hook (pgTAP)

- [ ] Given a user with one active membership in a live business, when a token is issued, then it carries that business_id and the role's permission keys
- [ ] Given a role permission that is soft-deleted, when a token is issued, then that key is not in the permissions
- [ ] Given a disabled membership, when a token is issued, then it has no business_id and no permissions
- [ ] Given a soft-deleted membership, when a token is issued, then it has no business_id and no permissions
- [ ] Given a membership in a soft-deleted business, when a token is issued, then it has no business_id and no permissions
- [ ] Given a user whose own row is soft-deleted, when a token is issued, then it has no business_id and no permissions
- [ ] Given a membership whose role is soft-deleted, when a token is issued, then it has no business_id and no permissions
- [ ] Given a user with active memberships in two businesses, when a token is issued, then it has no business_id and no permissions
- [ ] Given incoming claims that already hold a business_id and permissions, when the user has no membership, then the token has neither
- [ ] Given user_metadata that names a business, when a token is issued, then the business_id comes only from the membership
- [ ] Given any token, when the hook runs, then every other claim is kept unchanged
- [ ] Given the authenticated or anon role, when they call the hook, then they are denied

## Token check (API)

- [ ] Given a /v1 request without a token, when it arrives, then it gets 401 not_signed_in
- [ ] Given a token signed by another key, when it arrives, then it gets 401 token_invalid
- [ ] Given the public keys can't be fetched, when a token arrives, then it gets 503 auth_unavailable, not a sign-out
- [ ] Given an expired token, when it arrives, then it gets 401 token_invalid
- [ ] Given a token from another issuer, when it arrives, then it gets 401 token_invalid
- [ ] Given a token for another audience or role, when it arrives, then it gets 401 token_invalid
- [ ] Given a valid token, when the route runs, then it sees the caller's user id, business id and permissions
- [ ] Given a token whose permissions are not a list of known keys, when it arrives, then the caller has no permissions
- [ ] Given a server without a Supabase URL, when a /v1 request arrives with any token, then it gets 401 token_invalid
- [ ] Given any /v1 request, when it is logged, then the token is not in the logs

## Permissions

- [ ] Given a caller whose permissions list the route's action, when they call it, then the route runs
- [ ] Given a caller without the route's action, when they call it, then they get 403 permission_denied and the route does not run
- [ ] Given a caller whose token has no business, when they call a route that needs an action, then they get 403 no_business
- [ ] Given a route that needs an action but has no auth in front, when it is called, then it gets 401 not_signed_in
- [ ] Given the shared permission keys, when compared with the DB catalog, then they are the same list

## Out of scope

- Choosing among several businesses (issue #19). Until then: no business, every action refused
- Checking the membership on every request, so a disabled tech loses access within a minute (B29).
  Until then a removed permission or a disabled membership lasts until the token expires (1 h)
- CASL (8.6 names it for `packages/shared`): a plain key list is enough for route checks. CASL
  comes with the first per-row rule ("own jobs only", B13), if it still earns its place
- Turning the hook on in a hosted Supabase project and setting `SUPABASE_URL` (B31, Edan)
- Per-row rules such as "own jobs only" (the module that owns the row, B05 matrix tests)
- Rate limits per user (later item)
