# Shape: sign up and reset say they may have worked (B732)

Approval: autopilot default, from backlog row B732 (not from the V0 acceptance files). Sources: that row; `../2026-12-26-1140-upload-time-limits/` (B696, #979), which left both parts out.
No new route, contract, table, permission or look.

## Today

- The last step of sign up and password reset saves the password, then answers with a session. When that answer is lost, both
  apps say "We couldn't create your account. Try again." or "We couldn't finish. Try again.". It may have worked, and then the
  code is used up, so trying again says that the code is wrong
- The Supabase `fetch` of web and phone puts the limit's `signal` in place of a caller's own. Nobody passes one today
  (`auth-js` 2.120), but one passed later would be lost without a word

## A lost answer

`finish` in `packages/shared/src/auth/email-login.ts` answers a new kind, `unknown`, when `mayHaveWorked` (shared, as in delete
account) says so: no answer, a 200 we can't read, or a 5xx. One exception: `auth_unavailable` is the API's own "try again", so it stays `failed`.
With no API URL in config nothing was sent: the API client marks that answer `isUnsent`, and `mayHaveWorked` is false for it.

One new line, the same on web and phone, for sign up and reset, above the button like the other failures:

> We can't tell if your password was saved. Go back and log in with it. If that doesn't work, ask for a new code.

- It is safe to follow each time: if it worked, the log in works; if not, a new code does
- **It tells nothing about accounts.** It depends only on the answer that didn't come, never on the email or name. It doesn't say
  "account". A log in and a new code answer the same for every address, as today
- Nothing is sent again by itself, and the typed code and password are handled as after any failure today

## A caller's stop signal

`stopAfter(limitMs, ask, signal?)` in shared takes the caller's signal too: the request's signal is stopped by the limit or by the
caller, whichever is first. The Supabase `fetch` of web and phone passes `init.signal`; the logo upload passes its own, and
its local `anyOf` goes away. Not `AbortSignal.any`: Safari has it only since 17.4. No listener is left on the caller's signal after the end.

## Defaults (autopilot, Edan can change)

- The new line, one for sign up and reset
- A 5xx other than `auth_unavailable` counts as lost too: the work may be done, for example when Cloud Run ends the call at 30 s
- No network at all gets the same line, as `fetch` can't say whether the request went out
- On the phone's sign up only a wrong code turns the code boxes red, as on the web and in the phone's reset. The other lines, the
  new one too, stand above the button

## Not in this spec

- A second press after the line, with a used code: still "That code didn't work", as the API can't say more without telling too much
- A reset whose password was saved but whose session the API couldn't make (`auth_unavailable`): still "Try again"
- A lost answer when asking for a code, logging in, or changing the email or password in Me

## Touches

`packages/shared/src` (`auth/email-login.ts`, `auth/delete-account-steps.ts`, `contract/client.ts`, `within-limit.ts`), web `features/auth`, `features/ui/business-logo.ts`, phone
`features/auth`, `i18n/en.ts` of both, `standards/api/http-contract.md`. No DB tables.
