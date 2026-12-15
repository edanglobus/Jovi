# Shape: web session hardening (B163)

## Scope

Follow-up of B118 ("Stay logged in for 30 days", spec `2026-12-15-0135-web-stay-logged-in`,
merged in PR 202). Three gaps that B118 left open on the web side, all inside the rules B118
already approved:

1. **429 and network failures are tested only as 503.** The B118 lines say "fails (503, 429 or
   network)", but the web tests' stub (`apps/web/test/auth.fake.ts`) can answer only an HTTP
   status, and every test uses 503. A 429 (our route limiter, `rate_limited`) and a fetch that
   throws (offline, DNS, reset) must behave like 503 everywhere the web calls
   `/auth/web-session/*`: never "ended", never a cleared session, never an unhandled rejection
2. **No backoff after a failed refresh on open.** B118 makes a failed refresh on open "not kept",
   so the next session read asks again. Every session read during an outage (the gate, each API
   call's `accessToken()`) then fires one more `refreshWebSession`, which spends the route limit
   (30 per 10 minutes per address) fast and then turns into 429s. B163 adds the same 30 s wait
   the timed refresh already uses (B118 `REFRESH_RETRY_MS`): after a failed open refresh,
   session reads answer "no session" without a call until 30 s have passed; the first read after
   that asks again
3. **GoTrue hand check before B107.** CI has no GoTrue (B118 "Test gap"), so `not_after`
   refusal, rotation and reuse, and `logout?scope=local` are checked only through the fake. The
   check needs a running GoTrue: a hosted dev project (B107, blocked on the dev environment) or
   `supabase start` (Docker). Autopilot never touches hosted databases, so this spec writes the
   check as a checklist (below) for Edan or the B107 item. No code

## Design

- **Test stub** (`apps/web/test/auth.fake.ts`): `WebSessionAnswers` entries also take
  `"network"`, which makes the stubbed fetch throw `TypeError("fetch failed")` for that call
  (like a browser offline). The refresh list keeps "one per call, the last repeats"
- **`web-session.ts`**: no change expected; `refresh()` already answers `"failed"` for any
  status other than 422 and for a network failure (`status` missing). The tests pin it
- **`supabase-auth-client.ts`, `rememberedOn().open()`**: on `"failed"` keep the time of the
  failure; a read before `failedAt + REFRESH_RETRY_MS` answers null with no call; the first read
  at or after it asks again (many reads at once still make one call: `refreshOnce` shares one
  in-flight call). A 422 is still kept for the page; a 200 signs in as before. The clock is
  `Date.now()` (the tests fake it, like the timed refresh)
- **Log in page during the wait**: shows log in, as B118 does after a failed open. No new text

## The GoTrue hand check (for Edan or B107; not autopilot)

Run once on `supabase start` (local, GoTrue in Docker) and once on the hosted dev project before
B107 sets `EXPO_PUBLIC_WEB_STAY_LOGGED_IN=on`. Use a test phone number and a throwaway session,
never real customer data. Write the result (date, project, pass or fail per line) in the B107 PR
body.

1. **Column**: `select data_type from information_schema.columns where table_schema = 'auth'
   and table_name = 'sessions' and column_name = 'not_after'` answers `timestamp with time
   zone`. Missing: start answers 503 `database_busy` (fails safe); stop and open a `needs-edan`
   issue
2. **Owner may write**: log in with the box on; `POST /auth/web-session` answers 200 and
   `select not_after - created_at from auth.sessions where id = '<session id>'` is 720 hours
3. **GoTrue enforces `not_after`**: set that test session's `not_after` to `now() - interval
   '1 minute'`, then send its current refresh token (from the browser's dev tools) straight to
   Supabase `POST /auth/v1/token?grant_type=refresh_token`: it answers 4xx, not a new pair. A
   200 means GoTrue stopped enforcing the column: our refresh route still stops at day 30, but a
   copied cookie would not; open a `needs-edan` issue
4. **Rotation**: on a fresh remembered session, `POST /auth/web-session/refresh` twice; the
   `Set-Cookie` token differs each time
5. **Reuse ends the session**: send an already rotated refresh token, more than 10 s after its
   rotation, straight to Supabase's token endpoint: it answers 4xx, and then the newest token of
   that session also answers 4xx (the whole session ended). Within 10 s it answers the same new
   token (the known reuse window, B118 rule 2)
6. **Settings match Terraform**: the project's Auth settings show refresh token rotation on and
   reuse interval 10 s, as in `infra/terraform/modules/supabase-project/main.tf`
7. **Log out ends one session**: with two remembered sessions of one person (two browsers), log
   out in one; its old cookie token now answers 422 on refresh, the other browser still refreshes
8. **Disable ends it**: disable a test tech with a remembered session and no other active
   business; their next refresh answers 422 and clears the cookie

## Decisions (small, reversible, autopilot)

- **30 s, the same wait as the timed refresh**: one number (`REFRESH_RETRY_MS`) for every retry
  of `refreshWebSession`; during an outage the web makes at most 2 calls a minute, well under
  the route limit
- **No `Retry-After`**: the API's 429 sends none today, and 30 s outlasts a GoTrue blip
- **API side not changed**: the adapter already maps GoTrue 429 and network to 503 (B118,
  `auth-session.test.ts`), and the routes keep the cookie on 503 (B118 route tests). Open PR 213
  holds `apps/api/src/modules/identity`, so B163 adds nothing there

## Routes

None new, none changed.

## Out of scope

- Running the GoTrue hand check (hosted or `supabase start`): Edan or B107, checklist above
- A CI job on the `supabase start` stack (B118 "Test gap")
- A message on the log in page when the server could not be reached on open
- Backoff that grows (30 s, 60 s, ...); `Retry-After` on the API's 429
- Any API or database change
