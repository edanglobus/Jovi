# Acceptance: sign up and reset say they may have worked

Each line becomes one test with the same words. Words and rules: `shape.md`.

## A lost answer (shared)

- [x] Given a sign up or a reset that gets no answer, a 200 that can't be read or a 500, when it ends, then it is `unknown` and no session is kept
- [x] Given a sign up or a reset that the API answers with `auth_unavailable`, then it is `failed` (guard)
- [x] Given a sign up or a reset that was never sent because its fields are wrong, then it is `failed` (guard)
- [x] Given a sign up or a reset that was never sent because config has no API URL, then it is `failed`

## Words

- [x] Given a sign up whose answer is lost, when Create account is pressed, then the web stays on the code step and says "We can't tell if your password was saved. Go back and log in with it. If that doesn't work, ask for a new code."
- [x] Given a reset whose answer is lost, when Save and log in is pressed, then the web stays on the code step and says the same line
- [x] Given a sign up or a reset whose answer is lost, then the phone says the same line, above the button
- [x] Given the line for a lost answer, then it never says whether the email has an account (web and phone)
- [x] Given a sign up or a reset whose answer is lost, then the phone's code boxes are not red; with a wrong code they are

## A caller's stop signal

- [x] Given a request with a limit and a caller's signal, when the caller stops it, before or after it starts, then the request is stopped
- [x] Given a request with a limit and a caller's signal, when its limit is over, then the request is stopped and the caller's signal is not
- [x] Given a request with a caller's signal that ended, then no listener is left on that signal
- [x] Given a Supabase call with a caller's signal, when the caller stops it, then the request is stopped (web and phone)
- [x] Given a logo whose caller can stop it too, when the caller stops it or its limit is over, then the request is stopped and never finished (guard, B696)

## Permissions

Nothing changes: these steps are for people not logged in, and the API decides. No tech, owner or business data is involved.

## Out of scope

- A second press with a used code; a reset that was saved but answers `auth_unavailable`
- A lost answer when asking for a code, logging in, or changing the email or password in Me
