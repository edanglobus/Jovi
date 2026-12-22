# Shape: Emailed code before Delete my account (B391)

Edan, 2026-12-22 (#623 point 4): ask for a fresh emailed code before an account is deleted, so a
stolen session can't delete the account or close the business. Builds on B323
(`../2026-12-22-0130-delete-my-account/`) and the email codes of B132 / B37
(`../2026-12-15-0510-login-without-sms/`). API only; the screens are B324.

## Route 1, new: `requestAccountDeletionCode`

`POST /v1/me/delete/codes`, tag `identity`, access `signed_in`, `noBusinessCheck` (the caller's
own login), no body. Emails a 6-digit code to the caller's **current login email**; the caller
can't choose the address.

- 202 `{ resendAfterSeconds, expiresInSeconds }`, as the other code routes
- 409 `no_login_email`: the account has no login email. Nothing counted or sent
- 429 `resend_too_soon`, 429 `rate_limited`, 503 `email_unavailable`, `database_busy`; 401
- An open balance or started job does not stop the send: the delete itself refuses

## Route 2, changed: `deleteMyAccount`

`POST /v1/me/delete` gains the body `{ code: emailCodeSchema }` and these errors, on top of
409 `open_balance` and `started_job`:

- 400 when the code is missing or not 6 digits
- 422 `code_invalid` (`emailCodeInvalid`): one answer for wrong, expired, used, replaced, out of
  tries, another purpose, another person, sent to an earlier login email, or never sent
- 429 `rate_limited` (`verifyRateLimited`)
- 409 `no_login_email`

Order: 401, 400, the IP's verify limit, already deleted (200), the code, then the B323 checks.

Contract: route 1 is defined and exported now. Route 2's body and errors go in with the red
tests, together with `identityRoutes` and `pnpm contract`: the route is already served, so
changing it alone would leave the branch red.

## One transaction, one email code machine

- New purpose `account_delete` in `identity.email_codes`, bound to the person by `user_id` and to
  the address by its HMAC, as `email_change`. Sent with `sendUnderLimits`, so every B132 limit is
  the same and shared: 10 minutes, newest only, 30 s resend, 5 wrong tries, 5 an hour per
  address, 20 an hour per IP, 50 a day; 20 verify calls per IP in 15 minutes
  (changed by B411, `../2026-12-22-2104-email-code-caps/`: the resend wait and the address cap
  count per purpose)
- `claimCode` splits: its check (newest row, live, same HMAC, else a wrong try) becomes a function
  on `EmailVerifyTx` that both use. `claimCode` then marks the code used, as today
- `AccountRepo.delete(userId, code)`, `code` = `{ addressHmac, isRight(tx) }` or null with no login
  email. In one `db.asCaller` transaction: run the check on `EmailVerifyTx` (the one of
  `email-codes.repo.ts`, exported inside the module), then
  `identity.delete_my_account(code_ok)` with its answer
- `identity.delete_my_account(code_ok boolean)` (definer, `jovi_api` only) wraps B323's function,
  no copy of it: `code_ok` true, or `identity.users.deleted_at` already set for `auth.uid()`, runs
  it; else (null too) it answers `{outcome: 'code_invalid'}` and writes nothing. B323's
  `delete_my_account()` is no longer granted to `jovi_api`, so no door is left without the check
- Outcome `code_invalid` with no login email is `no_login_email` to the caller
- The code is spent by the delete: `identity.erase_account_data` deletes the person's code rows in
  the same transaction. A throw rolls both back

## Decisions (autopilot, inside Edan's answer)

- **No login email: refused, 409 `no_login_email`, nothing changes.** V0 has no such account (sign
  up is by email; the SMS routes stay with a fake sender for V1). Deleting without a code would
  open the hole this closes. When SMS login comes back (B31), it must add a code to the phone here
- **A repeat after success still answers 200** with the first `deletedAt`, whatever code it sends:
  the account is gone and nothing new can be lost. It counts as a verify call, like any other
- **Two deletes at once with the right code both answer 200**: the second waits on the code row,
  finds it gone, then reads the account as deleted
- **A refusal does not spend the code**: `open_balance` and `started_job` write nothing, so the
  person can settle and retry in the 10 minutes. It stays bound to person, address and purpose
- **A wrong try is saved** although the delete is refused: the refusal is an answer, not a throw
- **Code before blockers**: a wrong code answers `code_invalid` even with an open balance
- **No enumeration**: the address is always the caller's own, and `code_invalid` never says why
- **The email says what it is for** and what to do if it was not you: "Your Jovi code to delete
  your account is ... If you did not ask for it, someone may be logged in as you: change your
  password." It also says "Never share this code" and that a business where you are the only
  owner closes too, so a person tricked into reading it out sees what is at stake. The subject
  holds no code
- **The login email is read just before the delete's transaction, not locked in it.** If an email
  change commits in those few milliseconds, a right code sent to the old address still deletes.
  Accepted: it takes the person's own session and a live code. A lock would need one more
  definer function on `identity.user_logins` for almost no gain
- **`delete_my_account()` is revoked from `jovi_api` in the same release**, not one later: until
  the new API version runs, the old one's `/v1/me/delete` is refused and deletes nothing (it fails
  closed), and no app or web code calls it yet. Left granted, it would be a door without the code
- **Making `code` required on `/v1` is not a break in practice**: no app or web code calls
  `/v1/me/delete` (B324 is not built, checked 2026-12-22)

## Code

- Contract `packages/shared/src/contract/identity.ts`, exported from `@jovi/shared`
- `modules/identity`: `application/email-codes.ts` (purpose email, shared check),
  `application/delete-account.ts` (`requestAccountDeletionCode`, `deleteMyAccount`),
  `application/ports.ts`, `adapters/db/account.repo.ts`, `adapters/db/email-codes.repo.ts`
  (purpose list), `adapters/http/account.routes.ts` (`codeSent`, `sendError`, `verifyError`
  reused), `index.ts`
- Migrations after `20261222190000`: the purpose check is replaced `not valid` with the new
  function and grants; `validate constraint` in a second file
- Existing tests that call `delete_my_account()` as `jovi_api` move to `delete_my_account(true)`,
  no assert weakened: `delete_my_account.sql`, `people_re_erase.sql`, `feedback.sql`,
  `push_tokens.sql`, `push_receipts.sql`, `business_isolation.sql` (function list),
  `scripts/restore/restore.db.test.mjs`; the B323 route tests send a code

## Touches

- Folders: `packages/shared/src/contract` (identity), `packages/shared/src/index.ts`,
  `apps/api/openapi.yaml`, `apps/api/src/modules/identity`, `supabase/migrations` (two new files),
  `supabase/tests`, `scripts/restore` (test only)
- Tables: `identity.email_codes` (purpose check). Function `identity.delete_my_account`
