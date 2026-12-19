# Shape: Web stay logged in, one refresh owner (B277)

## Problem (security review of #459)

With "Stay logged in" (B118) the web hands the new session's refresh token to the API's
HttpOnly cookie (`POST /auth/web-session`, which rotates it). `sessionKeeper` then calls
`holdable.forget()`, which drops the held storage, but the supabase-js client was made with
`autoRefreshToken: true` and keeps its ticker and its `visibilitychange` callback. Between
`setSession` / `verifyOtp` and `forget()` (the whole `startWebSession` call) the session sits in
its storage, and an in-flight or tab-visible refresh can use or write it back. Two owners of one
refresh token: if both use it, Supabase sees a reused token and ends the whole session (B118
rule 2, `security_refresh_token_reuse_interval = 10`). B118 `shape.md` Design 7 already says
"memory only client, no `storage` write, `autoRefreshToken` off, never `signOut`"; the code
missed the `autoRefreshToken off` part.

## Fix

Exactly one owner of the refresh token at any time:

1. **Box ticked** (`holdable.hold()`, both log in ways: `verifyCode` and `adoptSession` of B134):
   call `supabase.auth.stopAutoRefresh()` **before** supabase-js takes the session. It stops the
   ticker and removes the `visibilitychange` callback (so no `_recoverAndRefresh` either). From
   then on supabase-js never refreshes; the cookie (`rememberedOn`) is the only owner
2. **Start failed** (`holdable.moveToTab()`, also when `setSession` / `verifyOtp` fails): call
   `supabase.auth.startAutoRefresh()` again, so the tab-only session refreshes itself as B97
   built it (never more persistence than asked, and never a dead tab session)
3. **Box off**: unchanged, supabase-js owns the token and auto refresh runs (B97)
4. Never `signOut` the supabase-js copy (that would end the session on the server); `forget()`
   stays as it is

Kept in `supabase-auth-client.ts` (the only supabase-js importer). The `createClient` option
stays `autoRefreshToken: true` so the box-off path is untouched; the stop and start are per log
in. No API, contract, database or UI change.

## Why not `autoRefreshToken: false` on the client

The same client serves the box-off log in, which needs supabase-js to refresh (B97). A second
client for the ticked path would mean two GoTrue clients on one storage key and a second
Realtime socket. Stop and start on the one client is the smallest change.

## Decisions (small, reversible, autopilot)

- Stop before the session is taken, not after start answers: closes the window during the
  `startWebSession` call too
- Restart only on `moveToTab()`: the only path where the tab becomes the owner again

## Out of scope

- The Supabase 10 s reuse window gap (B118 rule 2, Supabase behavior)
- Hosted forward and flag (B107)
