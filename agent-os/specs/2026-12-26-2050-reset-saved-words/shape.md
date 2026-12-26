# Shape: a reset that saved the password says so (B744)

Sources: backlog row B744; `../2026-12-26-1515-lost-answer-sign-up/` (B732, #991), which left this out.
No new route, table, permission, word or look. One new error code.

## Today

`confirmPasswordReset` (`apps/api/src/modules/identity/application/email-codes.ts`) answers 503 `auth_unavailable` in two cases:

| When                                                | Password  | Right words                                               |
| --------------------------------------------------- | --------- | --------------------------------------------------------- |
| The leaked-password check can't be reached          | not saved | "We couldn't finish. Try again."                          |
| The save worked, then the session could not be made | saved     | "Your password is saved, but we couldn't log you in. ..." |

The apps can't tell them apart, so both say Try again. In the second case the old password is gone, and when the session may
already exist the code is used up too (B150), so trying again says that the code is wrong.

**Sign up has no such hole.** It makes the session first and saves the account last, so its `auth_unavailable` always means
that nothing was saved. It stays as it is.

## Contract

`POST /auth/password-resets/confirm`, public, same input and 200 answer. Errors:

- 503 `auth_unavailable`: now only before the save. Nothing is saved, the code is not spent, retry
- 503 `password_saved` (new): the new password is saved, but the session could not be made. Sent only after `savePassword`
  said yes, for each way the session can fail. The code is freed or stays spent as today

All other answers stay. The code is in the contract and `openapi.yaml` from this phase on.

- **It tells nothing about accounts**: it needs the right emailed code, like the 200
- **An older app** takes any 5xx it doesn't know as a lost answer (B732): "We can't tell if your password was saved. Go back and
  log in with it. ...", which is right too. One from before B732 says Try again, as today
- **A newer app on an older API** gets `auth_unavailable` and says Try again, as today

## Apps

`finish` in `packages/shared/src/auth/email-login.ts` turns `password_saved` into `log_in_next`, the kind both apps already have.
Web (`logIn.useNewPassword`) and phone (`auth.emailCode.logInNext`) then say, above the button, on the same step:

> Your password is saved, but we couldn't log you in. Go back and log in with it.

No app code or text changes, only tests.

## Defaults

- A new code, not a `details` entry on `auth_unavailable`: the contract lists codes, and an older app then says something true
- If the database fails after the save (clearing the lockout, freeing the code), the answer is a 500 or `database_busy` as today, and the
  apps say "We can't tell if your password was saved. ..." (B732). True, so nothing changes
