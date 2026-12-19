# Acceptance: Web log in by email or username and password (B134)

Source: backlog row B134 (ADR 0020 point 8), product-spec 8.6 (email or username + password, forgot
password by emailed code), spec `2026-12-15-0510-login-without-sms` (B130, approved by Edan on
issue 210: neutral answers, lockout way out is Forgot password), login spec
`2026-12-13-0840-login` (B37 lines), web log in spec `2026-12-14-2205-web-login` (B97: owners only,
tab session) and `2026-12-15-0135-web-stay-logged-in` (B118), the approved designs
`design/web/new-team-actions-job-money-insights-and-log-in-web/auth-log-in-no-phone-code.png` and
`design/mobile/new-log-in-without-phone-code/` (L.5, L.6).

## Log in page

- [ ] Given no one signed in, when the log in page shows, then it has "Log in to Jovi", the subtitle, "Email or username", "Password", "Forgot password?" and "Log in", and no phone field
- [ ] Given `webStayLoggedIn` is off, when the log in page shows, then there is no "Stay logged in for 30 days" box; given it is on, then the box shows, unticked
- [ ] Given the log in page, when it shows, then there is no "Create account" link and no Privacy, Terms or Help link
- [ ] Given an empty email or username or an empty password, when "Log in" is pressed, then an inline line asks for it and no API call is made

## Log in answers

- [ ] Given a right email and password, when "Log in" is pressed, then `POST /auth/password-logins` gets the typed name and password and the answered session is kept
- [ ] Given a right username and password, when "Log in" is pressed, then the person is signed in the same way
- [ ] Given the API answers 422 `login_failed`, when the page shows it, then one line says the details didn't work without saying which part, offers "Forgot password?", clears the password and keeps the name
- [ ] Given a locked name (the API answers the same 422), when "Log in" is pressed, then the page shows the same line as a wrong password
- [ ] Given the API answers 429 `rate_limited`, when the page shows it, then it says to try again in a few minutes
- [ ] Given the API answers 503, or the network fails, or there is no API url in config, when "Log in" is pressed, then the retry line shows and nobody is signed in
- [ ] Given a log in is being checked, when "Log in" is pressed again, then no second call is made

## Session (same rules as B97 and B118)

- [ ] Given a session from the password log in and the box unticked, when it is kept, then it is written only to the tab's `sessionStorage`, never to `localStorage`
- [ ] Given a session from the password log in and the box ticked, when it is kept, then its refresh token goes to `POST /auth/web-session` and nothing is written to the tab
- [ ] Given the box ticked and `POST /auth/web-session` fails, when the log in finishes, then the person is signed in for this tab only
- [ ] Given no Supabase url or key in config, when a session is answered, then it is not kept and the retry line shows (fail closed)
- [ ] Given a signed-in owner after a password log in, when `getApi()` calls a route, then it sends `authorization: Bearer <access token>`

## Owners only

- [ ] Given a person with `job.view_all` in a business, when the password log in succeeds, then they see the web home page
- [ ] Given a person without `job.view_all` in any business (a tech), when the password log in succeeds, then they see "use the phone app" and no owner page

## Forgot password

- [ ] Given the log in page, when "Forgot password?" is pressed, then the reset step shows with "Email or username" filled with what was typed
- [ ] Given a name, when "Email me a code" is pressed, then `POST /auth/password-resets` gets it and the code step shows, the same for a known and an unknown name
- [ ] Given an empty name, when "Email me a code" is pressed, then an inline line asks for it and no API call is made
- [ ] Given the API answers `resend_too_soon`, `rate_limited` or 503, when a code is asked, then the matching line shows and the step stays open
- [ ] Given the code step, when a code was sent less than 30 s ago, then resend shows the time left; after 30 s, resend asks again
- [ ] Given a new password under 10 or over 128 characters, when "Save and log in" is pressed, then an inline line shows and no API call is made
- [ ] Given the right code and a good password, when "Save and log in" is pressed, then `POST /auth/password-resets/confirm` gets the name, code and password and the answered session is kept in the tab only
- [ ] Given the API answers `code_invalid`, when it shows, then the code boxes show the error and empty
- [ ] Given the API answers `password_rejected` (leaked), when it shows, then the password line says to pick another
- [ ] Given the reset or code step, when "Back to log in" is pressed, then the log in step shows

## Text and styles

- [ ] Given the log in, reset and "use the phone app" pages, then every word comes from `t()` and every color from a `tokens.css` variable, and no `logIn.phone.*` or `logIn.code.*` text is left

## Permissions

- The web hides owner pages from techs as a convenience only (product-spec 8.6). The API checks
  every action per business; a tech's token calling an owner route still gets 403 (existing API
  tests). The log in and reset routes are public and guarded by the API's limits (B37, B132)
- Business A vs B: no business data is read in this slice

## Out of scope

- Web Create account and business setup after it (design shows "New here? Create an account"):
  not in B134, needs a backlog row
- Privacy, Terms and Help links; web device id for new-device notices (B262); session expired modal; business picker
- Moving the password log in step to `@jovi/shared` (whichever of B44 or B134 merges second)
- Any API or contract change
