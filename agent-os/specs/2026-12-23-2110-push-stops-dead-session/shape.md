# Shape: Push stops when the session is gone (B512)

## Scope

Two gaps B495 left. No new route, screen or words.

1. **Server**: after a 401 the phone has no session, so it can't remove its token and the API keeps
   sending to it. Now each token remembers the session that saved it, and gets pushes only while
   that session is alive
2. **Phone**: a session already dead at app open stops nothing, as "signed out" looked the same as
   no network. Now the phone tells them apart and stops delivery

## Which way, and why

- **Chosen: tie the token to the session, server side.** The API already has the session id from the
  verified access token. Log out, turning a tech off (no other business left), a password change (all
  other phones) and account delete all delete the `auth.sessions` row, so pushes stop at once, also while the app is closed. Nobody can
  silence another phone: there is nothing new to call
- Not chosen: a public route with the push token as proof. It needs rate limits, and the phone would
  have to read the token, which turns delivery back on
- Not chosen: the phone alone. It can't act while closed, and its stop can fail

## Server

Migration `20261224070000_push_token_session.sql` (check again before the push):

- `messaging.push_tokens.session_id uuid`, null = not known: it counts while the person has any
  live session. No foreign key: `auth.sessions` is
  Supabase's own table, and ours must not block or slow its deletes
- `register_push_token(token text, session_id uuid default null)` replaces the one-argument one
  (dropped and made again in the same file, same body, grants and refusals). The API version still
  running calls it with one argument and keeps working. A save writes the session it came
  with, also over an older one. One exception: a late save by the same person from a session that is
  not live (its access token works for up to an hour more) leaves a live stored session as it is
- `push_tokens_of(person)` also asks for a live row in `auth.sessions` (`not_after` null or in the
  future) of the same `user_id`: the token's own session, or any one when `session_id` is null.
  Read through Supabase's own index on `user_id`. `hot_query_plans.sql` gets the new body and makes
  that index, as the local stub has none (the stub is part of the backup image)

API (`modules/messaging`): `PushTokensRepo.register(userId, token, sessionId | null)`; the route
passes `caller.sessionId` when it is a UUID, else null.

Contract: `POST /v1/push-tokens` keeps its method, path, body, answer and errors. Only its summary
gains "Pushes stop when the session that saved it ends" (`pnpm contract`).

## Phone

auth-js itself knows the difference: when Supabase refuses the refresh it deletes the saved
session; with no network or a 5xx it keeps it. So the question is only "is a session still saved?".

- `supabase-auth-client.ts`: `hasSavedSession()` reads the same keychain storage under the same
  `storageKey`. `app-auth.ts` exports it from the feature's door; with no Supabase it answers true
- `push-sign-up.ts`: until someone is signed in in this app run, each `signed_out` from the session
  store (and the state at the start) asks `hasSavedSession()`. False: `stopUnlessNeeded` once, then
  done. True: wait for the next state. The first `signed_in` ends this for good; B495 takes over
- The state is looked at again after the read, so a log in meanwhile wins. The existing `stopping`
  chain makes the next token read wait for the stop
- `use-push-sign-up.ts` wires it for the whole app run; the root layout already loads this module

## Our defaults (autopilot, small and reversible)

- A signed-out phone stops delivery at every app open, not only after a dead session: it is safe to
  repeat, and it repairs a stop that failed before
- An old row with no session counts while its person has some live session, until the phone's next
  app start adds the session. So nobody logged in loses pushes, and a tech turned off before this
  change stops getting them

## Accepted risks

- A tech turned off, then on again, gets no offers on the phone until they log in again: turning
  off ended their sessions, and turning on brings none back
- An old row with no session on a logged-out phone still gets pushes while the same person is
  logged in elsewhere, until that phone opens the app (it stops itself)
- Supabase refuses a refresh but keeps the session row (a reused refresh token): the server can't
  see it. The phone stops itself at the refusal, or at the next app open
- Log out with no network: the row and session stay on the server; the phone stops itself (B388)
- Moving a known token to another signed-in person (B73) is as before: tokens are never shown or logged

## Touches

`apps/mobile/src/features/auth` (`supabase-auth-client.ts`, `app-auth.ts`, `index.ts`),
`apps/mobile/src/features/notifications`, `apps/mobile/AGENTS.md`, `apps/api/src/modules/messaging`
(push tokens), `apps/api/src/platform/http/token.ts` (comment), `packages/shared/src/contract/messaging.ts` (summary), `openapi.yaml`,
`supabase/tests`. Table: `messaging.push_tokens`. Not the Welcome screen (PR 844), nor
`supabase/AGENTS.md` and `rls.md` (PR 847). PR 848 also changes messaging's `ports.ts`, in other
lines.
