# Acceptance: the admin door

Each line becomes one test with the same words. From "Admin" in the paid-features spec, and ADR 0025.

## The API's check (`platform/http`)

- [ ] Given no log in, when an admin path is called, then it is 401
- [ ] Given an admin with a code, when they call an admin route, then it answers
- [ ] Given an admin with no code, when they call an admin route, then it is 403 `second_step_needed` and the handler does not run
- [ ] Given a code exactly 12 hours old, when an admin route is called, then it answers; one second older, then it is 403 `second_step_needed`
- [ ] Given a token with `amr` `otp` and no `totp`, when it is read, then there is no code
- [ ] Given a token with a `totp` time but `aal1`, when it is read, then there is no code
- [ ] Given a token with a broken `amr`, when it is read, then there is no code and the caller is still signed in
- [ ] Given more than one `totp` in `amr`, when the token is read, then the newest counts
- [ ] Given the database can't be reached, when an admin route is called, then it is 503 and the handler does not run

## The database's check (pgTAP)

- [ ] Given an admin, their session and a code from now, when `check_admin` runs, then it answers the time of the code plus 12 hours
- [ ] Given a code exactly 12 hours old, when `check_admin` runs, then it answers; one second older, then it refuses with `second_step_needed`
- [ ] Given a session with a log in `otp` and no `totp`, when `check_admin` runs, then it refuses with `second_step_needed`
- [ ] Given a session at `aal1` with an old `totp` row, when `check_admin` runs, then it refuses with `second_step_needed`
- [ ] Given the devices were deleted and the session is still `aal2`, when `check_admin` runs, then it refuses with `second_step_needed`
- [ ] Given one of two devices was removed, when `check_admin` runs, then it refuses the session with a code of that device and answers for the other device
- [ ] Given a device that was never confirmed or is no authenticator app, when `check_admin` runs, then it refuses with `second_step_needed`
- [ ] Given a session that is gone, past its end or null, when `check_admin` runs, then it refuses with `second_step_needed`
- [ ] Given another admin's session id, when `check_admin` runs, then it refuses with `second_step_needed`
- [ ] Given an admin with no business, when `check_admin` runs, then it answers

## Who is an admin

- [ ] Given an owner with a fresh code and no row, when `check_admin` runs, then it refuses with `not_admin`
- [ ] Given a removed person (`deleted_at`) with a row, when `is_admin` runs, then it is false and `check_admin` refuses with `not_admin`
- [ ] Given a banned login with a row, when `is_admin` runs, then it is false and `check_admin` refuses with `not_admin`; a ban that is over changes nothing
- [ ] Given no caller, when `is_admin` or `check_admin` runs, then it is false, and it refuses with `not_admin`
- [ ] Given a person with no confirmed device, when their row is added, then the database refuses and says to set up the code first
- [ ] Given a login that is deleted, when the admins are read, then its row is gone

## The route, through both checks (`.db.test.ts`)

- [ ] Given an admin with a code, when they call GET `/v1/admin/door`, then it is 200 with `codeUntil`, and nothing else
- [ ] Given the token says there is a code and the database has none, when GET `/v1/admin/door` is called, then it is 403 `second_step_needed`
- [ ] Given the token has no session id or one that is not a UUID, when GET `/v1/admin/door` is called, then it is 403 `second_step_needed`

## Permissions

- [ ] Given an owner with a fresh code, when they call an admin route, then it is 404 with the same body as a path that does not exist
- [ ] Given a tech, when they call an admin route, then it is 404 and the handler does not run
- [ ] Given a person who is not an admin and has no code, when they call an admin route, then it is 404, not 403
- [ ] Given an admin whose row was removed, when they call with a token that is still good, then it is 404
- [ ] Given every route of the contract under `/v1/admin`, when an owner calls it, then it is 404
- [ ] Given `anon`, `authenticated`, `service_role` or `jovi_api`, when it reads, adds, changes or deletes a row of `platform.admins`, then the database refuses
- [ ] Given `anon`, `authenticated` or `service_role`, when it runs `is_admin` or `check_admin`, then the database refuses

## Hosted

- [ ] Given the owner of our functions can't read Auth's tables for the code, when the smoke check runs, then it fails and names the table

## Out of scope

- See `shape.md`
