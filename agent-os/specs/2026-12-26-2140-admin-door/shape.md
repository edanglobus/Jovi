# Shape: the admin door and its 2-step code (B680)

Backlog row B680. Why and who: ADR 0025. Product rules: spec `2026-12-25-2350-paid-features`, "Who may open it".
This is only the door. No admin page (B682), no admin routes for businesses, plans or switches (B681).

## Spike: it works

Proof and logs in `spike/`. A session our API makes (ADR 0015) reaches `aal2` with a code from an authenticator app.
The token's `amr` holds `totp` and the time of the code, a refresh changes neither, and our token hook keeps both.
So ADR 0025 stands. Four things found on the way shape the door:

1. **The log in itself is `otp` in `amr`** (ADR 0015), so only the entry `totp` counts as the code
2. **One Auth version leaves a session at `aal2` after its devices were deleted.** So the database also asks that the
   device that gave this session's code is still there and confirmed
3. **Entering a code ends all of the person's sessions that have no code**, the phone app too. So an admin should use
   a log in of its own, with no business (below)
4. **Auth has no limit of wrong codes per person**, only per address (see "Risk left")

### What the spike does not prove

It ran the public Auth release on this machine. On the hosted project these are still open. The
smoke check covers the second one, and Edan's first try on dev ("By hand") the others:

- which Auth version hosted runs, and that TOTP is on there
- that the owner of our functions may read `auth.mfa_factors`, `auth.mfa_amr_claims`, `auth.sessions` and `auth.users.banned_until`. They are
  Supabase's own tables, not a documented API. If not, the door stays shut for everyone
- that hosted Auth fills `auth.sessions.factor_id` when a code is entered. If it stays null, the door stays shut for everyone
- the same with the real `sb_secret_` key, and hosted's limits per address

## The door

**In the database** (schema `platform`)

| What                      | Rule                                                                                                                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admins`                  | `user_id` (primary key, `auth.users`, deleted with it), `created_at`. Ids only. RLS on, no policy, no grant to any role. Rows come only from the SQL editor                                               |
| trigger on `admins`       | Refuses a person with no confirmed device: the code comes before the row (ADR 0025)                                                                                                                       |
| `is_admin()`              | For `jovi_api`. `auth.uid()` has a row, is not a removed person and the login is not banned                                                                                                               |
| `check_admin(session_id)` | For `jovi_api`. Answers the time until which the code is good, or raises 42501 with `not_admin` or `second_step_needed`. **Every admin function (B681) calls it first**, with the session id of the token |

- `check_admin` believes nothing the API says about the code. It reads Auth's own records: the session is this
  person's, not ended, `aal2`, its `totp` row in `auth.mfa_amr_claims` is at most 12 hours old, and the device of that code
  (`sessions.factor_id`) is still a `verified` `totp` row of theirs in `auth.mfa_factors`. Another device of the person does not count. So a mistake in the API's own check opens nothing, and a session that was
  ended or a deleted device closes the door at once, not when the token ends
- `plpgsql`, so a missing Auth column fails the call, not the migration (as B118)
- The id points to `auth.users`, not `identity.users`: an admin with no business has no row there
- 42501 on purpose: a caller that forgets to translate it still answers 403, never 500 or data

**In the API**

- `platform/http/admin-door.ts`: `adminDoor(db)`, a middleware on all of `/v1/admin/*` in `app.ts`, after log in and the rate cap.
  By path, so a new admin route can't forget it
  1. No log in: 401, as every `/v1` route
  2. Not `is_admin()`: 404 with the same body as a path that does not exist
  3. No code in the token, or older than 12 hours: 403 `second_step_needed`
- `token.ts`: `Caller` gets `codeAt`, the time of `totp` when `aal` is `aal2`. Broken `amr`: no code, and the token stays good
- `asAdmin(db, caller, work)`, the way B681 runs its functions: as the caller, with the session id for `check_admin`, and its two refusals
  as 404 and 403 `second_step_needed`

**One route, so the door is real**: GET `/v1/admin/door`. The smallest that goes through all of it, and the
web needs it: "may I show the page, ask for the code, or say not found". It reads nothing but the time.

| Route                | Access                   | Input | Answer                                          | Errors besides the usual                  |
| -------------------- | ------------------------ | ----- | ----------------------------------------------- | ----------------------------------------- |
| GET `/v1/admin/door` | `signed_in` and the door |       | 200 `codeUntil`: when a new code will be needed | 404 `not_found`, 403 `second_step_needed` |

Contract: `getAdminDoor` in `packages/shared/src/contract/admin.ts`. Not in `apiRoutes` yet: `test-writer` adds it with the red tests.

## How the web sets up and enters the code (for B682)

It needs nothing from our API: supabase-js talks to Auth with the person's own session.

- Set up: `auth.mfa.enroll` (QR code), then `challengeAndVerify`. Twice, for two devices; the second only after the code of the first
- Enter: `challengeAndVerify`, then the new access token goes to our API
- With "Stay logged in" the API's cookie keeps the refresh token from before the code. That one still works and gives `aal2` (spike, part 4)
- The setup page must open for a signed-in person who is **not** an admin yet, because the row comes after the code. A device
  alone opens nothing. B682 decides where it lives

## By hand

The steps are in `infra/README.md`, "The admin page: who may open it". Nothing to do before B682 is live: until then nobody can
set up a code, so there is no admin, and changes are made as in "Paid features" there.

## Risk left

Auth limits wrong codes per address (hosted: about 15 tries a minute as far as we know, to check), not per person. Someone who
**already has the password** and tries from one address all day has roughly a 1 in 15 chance a day; from many addresses, more. The hook that could count
per person is, as we know it, only in Supabase's bigger plans. A login with no business also gets
no "new device" notice (B262 writes it in a business), so nobody would see such a log in. Until something counts or tells, the wall is a long
password used nowhere else, and each admin write emails all admins (B681). Not solved here: Edan is asked in the PR.

## Touches

`packages/shared/src/contract`, `apps/api/src/platform/http` (`token.ts`, new `admin-door.ts`, `index.ts`), `apps/api/src/app.ts`,
`apps/api/src/modules/identity`, `supabase/migrations`, `supabase/tests`, `supabase/config.jsonc`, `scripts/db`, `scripts/db-smoke.mjs`,
`infra/README.md`. New table `platform.admins`. Not `platform/db.ts` (#1019), `route.ts`, `errors.ts` or `logger.ts` (#1022).

## Out of scope

- The admin page and its setup screen (B682, B683), every other admin route, `admin_changes` by a person, emails to admins (B681)
- A limit of wrong codes per person
- Adding or removing an admin in the app or the API: never (ADR 0025)
