# Acceptance: the phone loads only Supabase's auth client (B530)

Each line becomes one test with the same words. Source: backlog row B530, and the log in the
person already has (`2026-12-13-0840-login`, `2026-12-22-2300-delete-account-screens`), which must not change.

## Nobody is logged out (`apps/mobile/src/features/auth/auth-only-client.test.ts`)

"The old client" is `createClient` from supabase-js with the phone's options; `navigator.product` is
`ReactNative`, as on a phone.

- [x] Given a session the old client saved, when the app starts with the new client, then the same person is signed in with the same token and nothing is asked from the server
- [x] Given a session the old client saved that has expired, when the app starts with the new client, then it refreshes with the saved refresh token and the person stays signed in
- [x] Given a session the new client saved, when the old client starts, then the same person is signed in
- [x] Given a hosted address, one with spaces and a last `/`, a local one with a port and one with a path, when a session is saved, then the saved keys and values are the same as the old client's
- [x] Given the same address and key, when a code is asked for and typed, a session is adopted and refreshed, and the person logs out, then every request has the same address, method, headers and body as the old client's
- [x] Given a signed-in person, when the app goes to the back and to the front again, then token refresh stops and starts as before

## Size (`scripts/phone-size-cuts.test.mjs`)

- [x] Given the code of the phone app, `@jovi/ui` and `@jovi/shared` without its tests, when it is scanned, then nothing imports `@supabase/supabase-js`, and only `supabase-auth-client.ts` imports `@supabase/auth-js`
- [x] Given the phone's and the web's installed packages, when they are read, then the phone's `@supabase/auth-js` is the exact version the web's supabase-js uses
- [x] Given zod's own files, when each import of its language list is read and asked from the phone's Metro config on iOS and Android, then at least one is found and every one gets zod's English file only

## By hand

- [x] Given the export after the change, when measured, then each platform's JS is at least 240,000 bytes smaller than its base, and the source map holds no `@supabase` package but auth-js
- [ ] Given a development build with a signed-in person, when it is updated to this version, then the person is still signed in (needs a phone, after merge)

## Permissions

None: no route, table or role is touched. The session stays in the keychain or keystore
(`ios-android-only.test.ts` still checks it).

## Out of scope

- The web's supabase-js, `maxBytes`, the other parts under "Not now" in `2026-12-23-0851-phone-app-size`
- Any change to how people log in, or a newer Supabase version
