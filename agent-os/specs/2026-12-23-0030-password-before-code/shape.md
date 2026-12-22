# Shape: Check the password before the emailed code

Edan, 2026-12-22: "when i loged in i got a virification code to my mail and only after this phase i
got mention that my password is not enough strong". Builds on B132
(`../2026-12-15-0510-login-without-sms/`), B275 (web) and B450 (phone).

## Cause

The form checks the length (10 to 128). The leaked list is the API's own check, and it ran only
on `POST /auth/sign-up`, after the code. Supabase has no say: it never gets the password (our
API keeps the hash), so there is one set of rules, in `checkNewPassword`.

## Decisions

- **`POST /auth/sign-up/codes` takes an optional `password`.** Both apps send it. A refused one
  answers 422 `password_rejected`, as the confirm does: no code, no email, nothing counted against
  the code limits
- **Optional**, because phone apps already installed don't send it. They keep the old behavior
- **`POST /auth/sign-up` still checks.** The API decides, whatever the first call got
- **Password before address**, so the answer never depends on whether the email has an account
- **A failed lookup sends no code**: 503 `auth_unavailable`. The confirm would refuse it anyway
- **Own limit: 20 leaked checks per IP in 15 minutes** (`password_check_per_ip`), the number the
  confirms have. Apart from theirs, so choosing a password never uses up the tries for a code.
  Length comes first and costs nothing
- The password is only checked: never stored, hashed or logged at this step
- **Forgot password stays as it is.** The approved screen asks for the code and the new password
  together, so there is no password to check before. A refused one shows under its field, the
  typed code stays, and no try is spent (already tested in B132 and B134)

## Touches

- `packages/shared` (contract, `auth/email-login`), `apps/api/src/modules/identity`,
  `apps/api/openapi.yaml`, `apps/web/src/features/auth`, `apps/mobile/src/features/auth`
- No table, no new screen, no new words
