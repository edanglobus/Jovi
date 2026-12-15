# Shape: Show when the token leaves businesses out (B92)

Source: backlog B92, from the B40 review (PR #97: "the 21st business is silently left out of the
token"). Builds on B40's token cap (ADR 0010, `specs/2026-12-14-1845-record-checks`). Lane api, no
new UI, no API route change, no table change.

## Problem

The access token hook puts at most 20 businesses in `businesses` (oldest membership first). Over
the cap the newest memberships are dropped and the API answers 404 for them. Nobody can see that
this happened: not the person, not us in the logs.

## Answer (smallest safe one)

- **Token flag**: when the person has more than 20 memberships that would go in the token (same
  rules: active, not deleted, live business, live role, live user), the hook adds
  `businesses_truncated: true`. Under or at the cap the claim is absent, so normal tokens do not
  grow and stay byte-for-byte as today. The hook drops any incoming `businesses_truncated` first,
  like `businesses`, so only memberships set it. New migration: `create or replace function
  identity.custom_access_token_hook` (the old one is merged); it reads up to 21 rows and builds the
  token from the first 20
- **API reads it**: `Caller` gets `businessesTruncated?: boolean` in `platform/http/token.ts` (the
  verifier always sets it; optional so the many hand-made test callers stay unchanged). Only
  the JSON value `true` counts; anything else is `false` (a bad flag never locks a person out and
  never fails a valid token)
- **One log line**: the `auth` middleware writes one `warn` line per request when the flag is set:
  message `"token left out businesses"`, fields `userId` and `businessCount` (the count in the
  token). No phone, name, token or business ids (logging standard). The request then goes on as
  before: access does not change, left-out businesses still answer 404 (deny by default)
- **For the app later**: the flag is a token claim, so the phone can read it from its session
  without a new route. Showing a message is a follow-up (see Out of scope)

## Why not

- Not an error or a 403: the person must keep working in their first 20 businesses
- Not a raised cap: header size is the reason for the cap (about 7 KB at 20)
- Not a `GET /v1/me` field: no such route yet, and the claim already reaches the app

## Touches

`supabase/migrations` (function `identity.custom_access_token_hook`, no table change),
`supabase/tests/access_token_hook.sql`, `apps/api/src/platform/http` (`token.ts`, `auth.ts`),
`agent-os/standards/security/permissions.md` (one line).
