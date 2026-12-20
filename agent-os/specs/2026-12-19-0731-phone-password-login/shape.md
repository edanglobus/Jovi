# Shape: Phone password login screens (B44)

## Scope

The phone app's half of password login (V0, ADR 0020). B37 (PR #453) built the API; this row
builds the screens on it and turns `passwordLogin` on in the phone app. No API change.

- **Welcome** (`new-log-in-without-phone-code/log-in-welcome-no-phone-code.png`, L.1): "Log in"
  is the main button, "Create account" the second. The Log in button opens Log in
- **Log in** (`new-log-in-without-phone-code/log-in-log-in-default.png`, L.2; wrong details from
  `onboarding-and-login/onboarding-and-login-email-or-username-wrong-password.png`): "Welcome
  back", one "Email or username" field, "Password", "Forgot password?" (opens B132's Forgot
  password, which was wired but unreachable until now), "Log in"
- **Me > Login & security**, read only: the V0 part of
  `new-account-access-and-roles/account-login-and-security-password-set.png` (title, subtitle,
  Username, Email and Password rows, the forgot-password footer), filled from `GET /v1/me/login`.
  A "Login & security" row on the Me tab opens it
- **`passwordLogin` on**: the phone app reads `EXPO_PUBLIC_EMAIL_LOGIN` as on when it is not
  set; "off" still hides Log in. The shared parser keeps its default (off), so the web
  (B134) does not change here
- **Device id** (B262, spec `2026-12-18-2330-new-device-login`): the phone makes a random UUID
  once per install, keeps it in `deviceStorage` (secure store) and sends it as `deviceId` with
  the log in. Storage failing never blocks a log in (sent without an id)

## Decisions (all inside approved specs)

- One neutral message for `login_failed` (wrong password, unknown name, locked name): "Those
  details don't match." Both fields marked, never which one, never "locked". "Forgot password?"
  sits on the screen the same way for every answer (without-SMS spec choice 4; the design's
  "No password yet? Log in once with an SMS code" box is SMS era and left out: V0 has no SMS)
- The name is sent trimmed (the API also lowercases); the password is sent as typed and lives
  only in screen memory, never in route params, storage or logs (like B132's
  `email-login-draft.ts`)
- Login logic is a shared step in `@jovi/shared` (`src/auth/email-login.ts`, next to
  `finishSignUp`): `logIn(api, adopter, { name, password, deviceId })` (the contract route is
  already `logInWithPassword`) answers `signed_in`, `wrong`, `limited`, `failed`, `offline`,
  `invalid`. The web (B134) can reuse it
- Login & security shows only what `myLoginSchema` holds: email and username. The Password row
  says "Set" (every V0 account has one; the API keeps no change date). No phone row (phone is
  contact only in V0, choice 6), no pending email, no Resend
- The design's footer "We text a code to this phone" reads "We email you a code" (V0 reset is by
  emailed code, choice 4)

## Contract used (B37, unchanged)

- `logInWithPassword` `POST /auth/password-logins` `{ name, password, deviceId? }` -> 200
  `{ session }`; 422 `login_failed`; 429 `rate_limited`; 503 `auth_unavailable`,
  `database_busy`
- `getMyLogin` `GET /v1/me/login` -> 200 `{ email, username }`; 404 `login_not_found`

## Touches

`apps/mobile/src/features/auth`, `apps/mobile/src/features/me` (new), `apps/mobile/src/app`
(routes `(auth)/log-in`, `login-security`, `(tabs)/me`), `apps/mobile/src/i18n`,
`apps/mobile/src/config.ts`, `packages/shared/src/auth`. No tables.

## Out of scope (no approved V0 design, or a product question)

- **Change password, add or change username, change login email** (routes `changePassword`,
  `setUsername`, `requestEmailChange`, `confirmEmailChange` exist from B37). The only edit
  design, "Add password login", is SMS era (one name field, no current password, verify
  link); V0 needs the current password with a new password, a username or a new email, then
  the emailed code for an email. Design missing (Edan)
- "Remove password login", the phone row, "Where you're logged in" and "Log out of all other
  devices" (SMS-era design; no API; product question)
- Login spec B44 line 4 ("a person without a password ... lets them add one"): no V0 account
  lacks a password; comes back with SMS login (V1, B31, B152)
- The `Email or username` state frames in `states-onboarding-and-login` (generic "account
  lookup" cards, SMS era): Log in uses the inline error, loading button and offline line of
  B132's screens instead
- Web log in (B134), "show password" toggle (not in the L.2 design)
