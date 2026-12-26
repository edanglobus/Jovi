# Acceptance: a reset that saved the password says so

Each line becomes one test with the same words. Rules: `shape.md`.

## API

- [ ] Given the session can't be made after the new password is saved, when the reset is confirmed, then the answer is 503 `password_saved`, the new password is the saved one, the code is not spent and the retry answers a session (replaces the `auth_unavailable` line of B132)
- [ ] Given the session may exist but its answer failed, when the reset is confirmed, then the answer is 503 `password_saved` and the code stays spent
- [ ] Given the leaked-password check can't be reached, when the reset is confirmed, then the answer is 503 `auth_unavailable`, the old password still is the saved one and the code is not spent (guard)
- [ ] Given the session can't be made, before or after it may exist, when sign up is sent, then the answer is 503 `auth_unavailable`, never `password_saved`, and no account is saved (guard)

## Shared

- [ ] Given a reset that the API answers with `password_saved`, when it ends, then it is `log_in_next` and no session is kept
- [ ] Given a sign up or a reset that the API answers with `auth_unavailable`, then it is `failed` (guard, B732)

## Words

- [ ] Given a reset that the API answers with `password_saved`, when Save and log in is pressed, then the web stays on the code step and says "Your password is saved, but we couldn't log you in. Go back and log in with it." above the button
- [ ] Given a reset that the API answers with `password_saved`, then the phone says the same line above the button, and the code boxes are not red
- [ ] Given a reset that the API answers with `auth_unavailable`, then web and phone say "We couldn't finish. Try again.", never that the password is saved (guard)

## Permissions

Nothing changes: the reset is for people not logged in, and the emailed code guards it. No tech, owner or business data is involved.

- [ ] Given a wrong code or an unknown name while sessions can't be made, when the reset is confirmed, then the answer is 422 `code_invalid`, never `password_saved`

## Out of scope

- A sign up whose code stays spent though nothing was saved (B150): it says Try again, as today
- Making the session again by itself
- Log in and the password change in Me: neither saves a password and then makes a session
