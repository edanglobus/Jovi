# Acceptance: SMS code login hardening (B150)

Source: B42 security review finding (backlog B150: "release a claimed code only when minting
failed before the session was issued; the no-live-code path does the same DB round trip as a
wrong code") and the B42 spec rules (fail closed, same timing, nothing raw logged). Vitest.
Each line is one test with the same words.

## Release only before the session exists

- [ ] Given `ensurePhoneUser` fails, when the right code is posted, then 503 `auth_unavailable`, the code is released and a second try with it logs in
- [ ] Given `mint` fails before the session was issued, when the right code is posted, then 503 `auth_unavailable`, the code is released and its tries are unchanged
- [ ] Given `mint` fails after the session may have been issued, when the right code is posted, then 503 `auth_unavailable` and the code stays spent: the same code again answers 422 `code_invalid`
- [ ] Given `mint` fails after the session may have been issued, when the right code is posted, then one `warn` `sms_code_kept_spent` is logged with no phone, code or user id
- [ ] Given the unavailable minter, when the right code is posted, then 503 `auth_unavailable` and the code is released

## Session minter marks the issue point

- [ ] Given Supabase fails at `get_user`, the placeholder check or `generate_link`, when `mint` runs, then it throws `auth_unavailable` without `sessionMayExist`
- [ ] Given the `verify` request throws, answers non-2xx or answers a bad body, when `mint` runs, then it throws `auth_unavailable` with `sessionMayExist: true`, and no token value is in the error
- [ ] Given the unavailable minter, when `mint` runs, then it throws without `sessionMayExist`

## Same database work with no live code

- [ ] Given a phone with no code, when a code is posted, then `addWrongTry` runs once, like a wrong code, and no row changes
- [ ] Given a phone whose newest code is used, replaced, expired or out of tries, when a code is posted, then `addWrongTry` runs once with the no-code id and that row's tries are unchanged
- [ ] Given a wrong code, when it is posted, then `addWrongTry` runs once on the code's row (unchanged)
- [ ] Given Postgres, when `identity.sms_add_wrong_try` gets the no-code id, then no row changes and no error

## Permissions

- [ ] Public pre-login route, no caller: no change. Given no live code and given a wrong code, when the answers are read, then both are the same 422 `code_invalid` body

## Out of scope

- Equal wall time to the microsecond, ending a possibly issued session, a new error code, the
  send path (B151), real SMS (B31), app screens (B152)
