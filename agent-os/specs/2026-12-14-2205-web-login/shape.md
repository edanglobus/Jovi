# Shape: Web log in (B97)

## Scope

ADR 0016: the owner web (`apps/web`) is for owners; techs use the phone app. This slice lets an
owner log in to the web with the same phone code as the phone app (login spec
`2026-12-13-0840-login`, B11), keeps the Supabase session in the browser tab, gives `getApi()` a
real token, and shows a tech "use the phone app" instead of the web.

1. **Sign-in logic moves down** to `packages/shared/src/auth/` (ADR 0016: "logic that would be
   copied goes down into `@jovi/shared`"; `global/reuse.md`). Pure TS, no React, no vendor:
   - `auth-client.ts`: the `AuthClient` port and `AuthSession` (from mobile, same names)
   - `login.ts`: `welcomeWays`, `toUsPhone`, `requestCode`, `codeDigits`, `submitCode`,
     `typeCode`, `secondsUntilResend`, `resendText`, `formatUsPhone` (from mobile, unchanged)
   - `session.ts`: `createSessionStore` with `signOutIfToken` and `accessToken` (from mobile)
   - `claims.ts`: `businessesFromToken` (from mobile; `atob` and `decodeURIComponent` work in
     Hermes and browsers)
   - new `canUseOwnerWeb(businesses)`: true when any business gives `job.view_all`
     Mobile imports these from `@jovi/shared`; its tests move with the code. No phone behavior change
2. **Web Supabase adapter** `apps/web/src/features/auth/supabase-auth-client.ts`, the only web
   file that imports `@supabase/supabase-js` (new dependency of `@jovi/web`). Same Supabase
   phone OTP calls as the phone adapter. Session in memory (supabase-js) and persisted only to
   the tab's `sessionStorage` through an injected `storage` (`tab-storage.ts`), never
   `localStorage`: a reload in the same tab keeps the owner signed in, a closed tab or a new tab
   asks again. `detectSessionInUrl: false`, `autoRefreshToken: true`. No Supabase in config:
   `unconfiguredAuthClient` (fail closed, shared)
3. **App wiring** `apps/web/src/features/auth/web-auth.ts`: one auth client and session store
   from config. `src/api.ts` `getApi()` passes `getAccessToken: sessionStore.accessToken` and
   `onUnauthorized: sessionStore.signOutIfToken` (B96 security note)
4. **Pages** in `apps/web/src/features/auth/pages/`, bare page (no sidebar), from
   `design/web/new-communication-and-system-web/auth-log-in-default.png`:
   - `LogInPage`: logo, "Log in to Jovi", the subtitle, phone step (US number after a fixed
     "+1", "Send code") then code step (6 boxes, auto submit on the 6th digit, resend timer,
     "Change number"), same states as the phone's Phone number and SMS code screens
   - `UsePhoneAppPage`: signed in but `canUseOwnerWeb` is false. Same bare card: title, one
     line "Technicians use the Jovi phone app", and "Log out"
     Page logic in plain `.ts` hooks/helpers (`log-in-steps.ts`), pages stay thin
5. **Routes** `src/routes/log-in.tsx` (`/log-in`) and a guard on the root: loading shows
   nothing, signed out goes to `/log-in`, signed in without owner web goes to the use-phone
   page, signed in with owner web from `/log-in` goes to `/`

## Decisions (small, reversible, autopilot)

- **Owner vs tech from the token claim**, no new route: the access token's `businesses` claim
  (ADR 0010) already lists actions per business; the phone board uses `job.view_all` the same
  way. Actions, not roles (`security/permissions.md`). Display only: the API checks every call.
  A person with no business at all also gets the use-phone page (new owners sign up in the
  phone app today)
- **Phone code tab only**: the design's "Email or username" tab, "Forgot password?" and "Stay
  logged in for 30 days" belong to password login (B37, B44 not built). They show only when
  `passwordLogin(config)` is on, like `welcomeWays` on the phone; with it off (today) there is no
  segmented control. This slice builds only the phone code side
- **Phone code step layout** is not drawn on web; it reuses the card of the approved web log in
  design and the fields, texts and states of the approved phone Phone number and SMS code
  screens (`design/mobile/onboarding-and-login/`)
- **Tab storage, not `localStorage`**: the backlog row and the B96 security review. A stolen
  laptop with a closed browser holds no session; refresh tokens rotate (product-spec 8.6)
- **Sign out** is `scope: "local"` like the phone; signing out everywhere is Login & security
- Words through `t()`, styles from `tokens.css` variables, no raw hex (B96 test)

## Routes

None. No API or contract change: the phone code is Supabase phone OTP from the client, as on
the phone app, until B42 moves it into the API (then both apps change their adapter only).

## Out of scope

- Email or username + password, forgot password, the 5-tries lock message: B37, B44
- "Stay logged in for 30 days": decided on issue 111, built in B118
  (`agent-os/specs/2026-12-15-0135-web-stay-logged-in`)
- "New business? Start free trial" (web sign up, billing) and the Privacy, Terms, Help links
  (no pages or URLs yet): not shown
- Session expired modal (keeps the page and form text): B99 or later; a 401 goes to `/log-in`
- Business picker for people in several businesses, sidebar, sign out in the sidebar: B99
- Removing Expo web from mobile: B98
