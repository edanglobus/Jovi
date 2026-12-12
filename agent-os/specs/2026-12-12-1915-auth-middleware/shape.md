# Shape: API auth middleware (B04)

## Scope

Every `/v1` request proves who is calling and what they may do, before any route runs
(product-spec 8.6: "API declares the permission per endpoint and denies by default").

- DB: a Supabase custom access token hook, `identity.custom_access_token_hook(event)`. When Supabase
  Auth issues a token, it reads the person's membership and puts `business_id` and `permissions`
  at the top level of the token. This is where "load membership" happens: once per token
  (1 hour, 8.6), not once per request
- API: `auth` middleware on `/v1/*` verifies the Supabase access token and puts the caller
  (`userId`, `businessId`, `permissions`) on the request. `requirePermission(key)` on each route
  refuses callers without that action
- `@jovi/shared`: the list of permission keys (same as the DB catalog from B03), so routes and
  the app name actions with a checked type

## Decisions

- Claims come only from an active membership in a live business, through the hook (B03 Out of
  scope asked for this). Never from `user_metadata`, which the person can change
- Exactly one active membership gives a business. With none or several the token has no business
  and no permissions, so every business action is refused. How to choose among several
  businesses is a product call: issue #19
- Permissions in the token are the keys of the membership's role (live rows only), sorted
- The hook is `security definer` with an empty search path, and only `supabase_auth_admin` (the
  role Supabase Auth uses) may run it, as Supabase's docs advise. Supabase's own example instead
  grants `supabase_auth_admin` select and RLS policies on each table; that spreads one reader's
  rights over four tables and their policies. One function, no input but the user id, is
  easier to review
- Can't reach the public keys (Supabase down): 503 `auth_unavailable`, not 401, so the app does
  not sign people out and the outage reaches the logs and Sentry
- Tokens are checked with the project's public keys (JWKS at `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`,
  ES256 or RS256), issuer `<SUPABASE_URL>/auth/v1`, audience `authenticated`, role
  `authenticated`. HS256 shared secrets are not accepted (Supabase advises against them)
- `jose` does the checking: a well-known, dependency-free JWT library. It sits behind a small
  `TokenVerifier` type in `platform/http`, so tests sign tokens with a local key
- No `SUPABASE_URL` set: every `/v1` request gets 401 (deny by default) and startup logs a warning
- Error codes: 401 `not_signed_in` (no token), 401 `token_invalid` (bad, expired or foreign
  token), 403 `no_business` (token without a business), 403 `permission_denied`, 503
  `auth_unavailable`
- The token never reaches logs: the access log has only method, route, status and time

## Context

Source: `agent-os/product/reference/product-spec.md` 8.6 (auth, authorization, tenant isolation),
`v0-acceptance.md` Security and permissions. B03 spec Out of scope (claims from an active
membership, top level, never `user_metadata`).
