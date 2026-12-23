# Shape: Login & security edits (B278)

## Scope

Phone screens to change the login details from Me > Login & security, on the B37 API (PR #453).
No API change, no new route, no table. Everyone (owner and tech) gets the same screens.

- **Login & security** (B44): the Username, Email and Password rows get a chevron and open the
  edit screens. Rest as B44 (read from `GET /v1/me/login`)
- **Change password** (`new-edit-job-and-login-edits/account-change-password-default.png`,
  L.1): "Current password", "New password" with the hint "At least 10 characters. We check it
  against known leaked passwords.", the warning notice "Saving logs you out on your other
  devices, for safety.", "Save password"
- **Change username** (`account-change-username-default.png`, L.2): "Username" (filled with the
  current one, empty when none), hint "3–30 letters, digits, . or _", a "Password" field ("To
  make sure it's you.", see D3), "Save username"
- **Change email** (`account-change-email-default.png`, L.3), two steps (D1): "New email" and
  "Password", "Send code"; then the code step, laid out like the approved Email code screen
  (`new-log-in-without-phone-code/log-in-email-code-default.png`, `CodeBoxes`), with resend

## Decisions (inside approved specs)

- **D1 Code, not link.** The design says "We send a link" but its README says "API from B37",
  and B37 (without-SMS spec choice 5, approved #210) sends a 6-digit code to the new address,
  confirmed by `confirmEmailChange`. Copy reads "We send a code to the new email. Your old email
  works until you type the code." and the button "Send code". The code step reuses the Email code
  layout and `CodeBoxes` (exported from the auth door, no copy)
- **D2 No pending email.** The design's notice "Login & security shows 'waiting for you to tap
  the link'" needs a pending email in `getMyLogin`, which says "Never a pending email". Left out
  (Out of scope, product question)
- **D3 Password on Change username.** `setUsername` needs the current password (choice 5: "Adding
  a username needs the current password too"). The design has no such field; the screen adds the
  same "Password" field and "To make sure it's you." hint as the Change email design
- **D4 No live "Available".** No route checks a name before saving, and one would tell anyone
  which usernames exist. "This username is taken" shows after Save (`username_taken`, design
  README). Live check: Out of scope
- **D5 Wrong current password** (`login_failed`, also when the names are locked): one message
  under the password field, "That password doesn't match.", never "locked" (choice 4, design
  "one neutral error")
- **D6 After a save** the screen goes back to Login & security, which shows the API's answer
  (`setUsername` and `confirmEmailChange` answer `MyLogin`, put in the `myLogin` query; password
  changes nothing shown). The caller stays signed in (B37 keeps the caller's session). No toast
  (none designed)
- **D7 What the app checks** (display only, the API decides): empty fields and a username that
  breaks `usernameSchema` (from `@jovi/shared`) make no call. Password length and the leaked list
  are the API's (`password_rejected`)
- Passwords and the code live only in screen memory: never in route params, storage or logs. The
  new email waits for the code step in a memory draft, like `auth/email-login-draft.ts`. The
  password stays in it only while the code step is open (resend needs it); the whole draft goes
  on sign out, a 401, another person signing in, a new tap on the Email row, a confirmed code,
  or a `login_failed` on resend (back to Change email)
- Logic in plain `.ts` (forms, error to message) plus hooks in `features/me`; screens are thin.
  The design's warning box is `Notice` with a new `tone="warning"` and no title (`@jovi/ui`,
  story updated)

## Contract used (B37, unchanged)

- `changePassword` `POST /v1/me/password` `{ currentPassword, newPassword }` -> 204; 422
  `login_failed`, `password_rejected`; 429 `rate_limited`; 503 `auth_unavailable`,
  `database_busy`
- `setUsername` `PUT /v1/me/username` `{ username, currentPassword }` -> 200 `MyLogin`; 422
  `login_failed`; 409 `username_taken`; 429 `rate_limited`; 503 `database_busy`
- `requestEmailChange` `POST /v1/me/email` `{ newEmail, currentPassword }` -> 202
  `{ resendAfterSeconds, expiresInSeconds }`; 422 `login_failed`; 429 `resend_too_soon`,
  `rate_limited`; 503 `database_busy`. An address someone else uses gets the same 202, and so
  does a failed send (B510)
- `confirmEmailChange` `POST /v1/me/email/confirm` `{ newEmail, code }` -> 200 `MyLogin`; 422
  `code_invalid`; 429 `rate_limited`; 503 `database_busy`

## Touches

`apps/mobile/src/features/me`, `apps/mobile/src/features/auth` (`CodeBoxes` moves down to
`@jovi/ui`, its screens import it from there), `apps/mobile/src/app` (new routes
`change-password`, `change-username`, `change-email`, `change-email-code`), `apps/mobile/src/i18n`
(`me.login.*` keys only), `packages/ui` (`Notice` warning tone, `CodeBoxes` with a story).
No tables, no API.

## Out of scope

- A pending email on Login & security ("waiting for you to tap the link"): `getMyLogin` never
  returns one (D2, product question for Edan)
- A live "Available" check while typing a username: no route, and one would show which names
  exist (D4, product question for Edan)
- Email change by link instead of code: the approved B37 flow is a code (D1)
- From #460 (B44): remove password login, phone row, device list, a "log out of all other
  devices" button (SMS era, no API); add a password after an SMS login (V1); show-password toggle
- The web (`apps/web`); Edit job (E.1 of the same design, another row); a success toast
