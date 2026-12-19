# Acceptance: Web stay logged in, one refresh owner (B277)

Source: security review of #459 (`sessionKeeper` leaves supabase-js auto refresh on after the
cookie holds the session), B118 `2026-12-15-0135-web-stay-logged-in` (rule 2 rotation and reuse,
Design 7 "`autoRefreshToken` off, never `signOut`", "if start fails the log in finishes
tab-only"), B163 `2026-12-15-0555-web-session-hardening`, ADR 0015 (the API mints a normal
Supabase session with a rotating refresh token). Each line is one `supabase-auth-client` test
(real supabase-js adapter, `stubBrowser` fetch, fake clock).

## One owner of the refresh token (web)

- [x] Given the box is ticked, when the code is accepted and `startWebSession` answers 200, then supabase-js auto refresh was stopped before `startWebSession` was called
- [x] Given a remembered session started with the box ticked, when time passes the old access token's expiry and the tab becomes visible again, then supabase-js never calls `/auth/v1/token?grant_type=refresh_token` (only `refreshWebSession` refreshes)
- [x] Given the box is ticked on the password log in (`adoptSession`, B134), when `startWebSession` answers 200, then supabase-js auto refresh is stopped and never refreshes, as for the code log in
- [x] Given the box is ticked, when the cookie takes the session, then supabase-js `signOut` is never called (no `/auth/v1/logout` call)
- [x] Given the box is ticked and `startWebSession` fails, when the log in finishes tab-only, then supabase-js auto refresh runs again and refreshes the tab session before it expires
- [x] Given the box is ticked and supabase-js refuses the session (`verifyOtp` or `setSession` error), when the log in fails, then supabase-js auto refresh runs again
- [x] Given a remembered log in (box ticked), when the person logs out and logs in again with the box off on the same tab, then supabase-js auto refresh runs again and refreshes the tab session
- [x] Given the box is ticked and stopping auto refresh throws, when the person then logs in with the box off, then the session is saved in the tab (no session left held in memory)
- [x] Given the box is off, when the code is accepted, then supabase-js auto refresh runs and refreshes the tab session (B97 unchanged)

## Permissions

- No change: no route, table or action is added; the cookie routes keep B118's rules

## Out of scope

- Supabase's 10 s reuse window (B118 rule 2), hosted forward and flag (B107)
