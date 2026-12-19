# Shape: App shell and phone login (B11)

> 2026-12-14: the owner web is now its own app, `apps/web` (ADR 0016). Notes here about an
> "owner web build" of this Expo app no longer apply.

Task 2 of `../2026-12-13-0840-login/` (Edan approved the login spec and design on 2026-12-13,
issue #26), plus the shell the other screens hang on: four tabs, a typed API client and the
design tokens in use.

## Scope

- **Screens** (from `design/mobile/onboarding-and-login/`): Welcome, Phone number, SMS code.
  Welcome shows "Text me a sign-in code"; "Use email or username" shows only when the config
  flag `passwordLogin` is on (off until B44; the flag hides a button, the API decides)
- **Login** goes through Supabase phone OTP (`signInWithOtp`, `verifyOtp` type `sms`) behind an
  `AuthClient` port in `features/auth`, with a fake for tests. No new API route (B43 decides any
  API auth route). Real SMS stays off until B42 and B43 (B31); locally Supabase test numbers work
- **Session**: supabase-js keeps the session; its storage is `expo-secure-store` on phones
  (never AsyncStorage, mobile AGENTS.md) and `localStorage` on the owner web build. A 401 from the
  API signs the person out
- **Shell**: signed out -> Welcome stack; signed in -> 4 tabs Today, Jobs, Money, Me, the same
  for owner and tech (`standards/mobile/features.md`). Each tab is an empty state until its
  feature lands (B12, B15, B19, B20); Me has Sign out
- **API client**: `createApiClient` in `@jovi/shared` (pure, so the web app reuses it) calls a
  `defineRoute` contract: builds the URL from `path` + params + query, checks the body with the
  route's schema before sending, adds `Authorization: Bearer <token>` and the Idempotency-Key for
  idempotent routes, parses the answer with the route's response schema and any failure with
  `parseApiError`. Expected failures come back as values (`Result`), never throws. No API URL
  in config -> `service_unavailable` without a request (deny by default)
- **Tokens wired**: screens style only from `@jovi/ui` tokens and components. New components,
  named like the Figma library: `Button` (Variant Primary, Accent, Tinted, Ghost, Destructive x
  Size Large, Medium, Small, disabled), `IconButton` (Style Plain, Tinted, Filled x Size 36, 44, 48)
  and `TextField` (label, helper, error). The 6-box code input is feature-only (`features/auth/components`)

## Decisions (autopilot, reversible)

- Phone field takes a US number after a fixed "+1" (pilot market); anything `toE164` refuses,
  or a non-US number, is an inline error and no code is sent
- The 6th digit submits; while it runs the boxes are read-only. A wrong code clears the boxes and
  shows the error under them
- Resend shows "Resend in 0:24" until 30 s pass, then a "Resend code" link. The real limit is the
  API's (B42)
- Sending failed (network, Supabase error, rate limit): "We couldn't send the code. Try again."
  on Phone number; the screen stays
- Session check on start shows a blank background screen (no flash of Welcome)

- The flag is `EXPO_PUBLIC_EMAIL_LOGIN` (`on`/`off`, default off), read by `passwordLogin(config)`
  in `@jovi/shared`. Not named `..._PASSWORD_...`: the config test refuses names that look secret
- The button reads "Text me a sign-in code" (the approved design); the acceptance line's "Continue
  with phone" means that button
- Session on phones is split over several secure-store keys (`chunked-storage.ts`), since a
  Supabase session is often bigger than the 2048 bytes one value may hold
- Code boxes: one hidden input under six boxes, so paste and iOS "From Messages" fill all six
- Sign out ends this phone's session only (`scope: "local"`); "sign out everywhere" is B44

- Tabs live in `features/shell` (`APP_TABS`, placeholder `TabScreen`); the API client lives
  with the session in `features/auth`, since it carries the token and signs out on 401
- A 401 signs out only the session whose token was sent, so a late 401 for an old token cannot
  end a newer session. Idempotency keys come from `expo-crypto` (`newId`): Hermes has no global
  `crypto.randomUUID`
- Outside `local`, the API and Supabase urls must be https (config fails at start)
- Owner web build (not set up yet): the session goes to supabase-js browser storage and the
  pending phone is a route param (in the URL). Revisit both before the web build ships

## Out of scope

- Invite screen (B38), email/username screens (B44), Forgot password, Login & security (B44)
- SMS limits and who owns the code (B42, B43), real SMS (B31)
- TanStack Query setup: comes with the first screen that reads server data (B12)
- Notification permission prompt (B74)
