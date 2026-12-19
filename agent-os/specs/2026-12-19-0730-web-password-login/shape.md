# Shape: Web log in by email or username and password (B134)

## Scope

ADR 0020 point 8: V0 has no phone code login, so the owner web (B97 built it with a phone code)
switches to email or username + password, the way the B37 API serves it. Owners only and the
session rules stay as B97 and B118 built them. Approved design:
`design/web/new-team-actions-job-money-insights-and-log-in-web/auth-log-in-no-phone-code.png`
(Figma `211:10481`).

1. **Log in page** (`apps/web/src/features/auth/pages/`): same bare card, logo, "Log in to Jovi"
   and subtitle. Fields "Email or username" and "Password" (`autocomplete` `username` and
   `current-password`), "Stay logged in for 30 days" (only where `webStayLoggedIn(config)`, as
   B118), "Forgot password?", "Log in". No phone field, no code step, no "Message and data
   rates" line
2. **Password step** `apps/web/src/features/auth/password-steps.ts`, plain TS like
   `log-in-steps.ts`: checks both fields are filled, calls `logInWithPassword`
   (`POST /auth/password-logins`, B37) through `getApi()`, and hands the answered session to the
   Supabase client. Answer to page state:
   - 200: the session is adopted; the session store moves the page on (owner or use-phone-app)
   - 422 `login_failed` (wrong, unknown or locked, one answer from the API): one neutral line
     that never says which part was wrong, with the "Forgot password?" link next to it
   - 429 `rate_limited`: "Too many tries. Try again in a few minutes."
   - 503, 400, network, no API url, or a session that can't be kept: the retry line
   - The password field is cleared after a failed try; the name stays
3. **Keeping the session** (`supabase-auth-client.ts`): the web `AuthClient` gains
   `adoptSession(tokens, { remember })` (the shared `SessionAdopter` shape plus the B118 option),
   built from the tail of today's `verifyCode`: Supabase `setSession` into tab storage; with
   `remember` the session is held in memory, handed to `startWebSession` (B118) and, if that
   fails, moved to the tab. Never `localStorage`. No Supabase in config: adopting fails closed
4. **Forgot password** (design shows the link; API B132 serves it; shared steps
   `askPasswordReset` and `finishPasswordReset` from `@jovi/shared` already used by the phone):
   two more states of the same card, laid out from the web card and the fields and words of the
   approved phone screens `design/mobile/new-log-in-without-phone-code/` L.5 Forgot password and
   L.6 New password (the same B97 rule: not drawn on web, reuse the web card and the phone
   fields). Step 1: "Email or username" (prefilled with what was typed), "Email me a code". Step 2:
   the 6 code boxes (`CodeBoxes`), "New password" (10 to 128), resend timer (30 s,
   `secondsUntilResend`), "Save and log in", "Back to log in". Success adopts the session like a
   log in (never remembered: the box is on the log in step only)
5. **Phone code leaves the web page**: `log-in-steps.ts` phone and code steps, their texts and
   their tests go (the behavior is removed by ADR 0020, not weakened). The shared `AuthClient`
   keeps `sendCode` and `verifyCode` for V1; the web adapter keeps them too, unused by the page
6. **Text** in `src/i18n/en.ts` through `t()`; styles from `tokens.css` variables only

## Decisions (small, reversible, autopilot)

- **No API change.** `logInWithPassword`, `requestPasswordReset`, `confirmPasswordReset` and
  `startWebSession` exist. The web sends no `deviceId` (optional in the contract; a kept web id needs storage beyond the tab, so not here)
- **The step lives in the web feature.** B44 (PR 460, same run) builds the phone's password log
  in at the same time. If `@jovi/shared` gains a password log in step before this builds, use it;
  else the second one to merge moves it down (`global/reuse.md`)
- **Locked looks like wrong**: the API gives one 422 for wrong, unknown and locked (B130 choices
  3 and 4), so the web can't and must not say "locked". The line offers Forgot password, which is
  the way out of a lock (B130 choice 4)
- **No client password length check on log in**: the API decides; only empty fields are stopped
- **Owners only** stays `pageFor` and `canUseOwnerWeb` (B97): a tech who logs in by password sees
  "use the phone app". Display only; the API checks every call

## Routes

None new. Uses `POST /auth/password-logins`, `POST /auth/password-resets`,
`POST /auth/password-resets/confirm` (public) and `POST /auth/web-session` (B118).

## Out of scope

- Web Create account ("New here? Create an account" in the design) and the business setup steps
  after it: not in B134, the link is not shown. Needs a backlog row
- Privacy, Terms and Help footer links: no pages or URLs yet (as B97)
- A web device id for new-device notices (B262): needs a store beyond the tab, needs a backlog row
- Session expired modal, business picker: as B97
- Moving the password log in step down to `@jovi/shared`: whichever of B44 or B134 merges second
