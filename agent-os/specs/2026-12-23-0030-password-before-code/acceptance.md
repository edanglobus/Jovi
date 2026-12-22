# Acceptance: Check the password before the emailed code

Each line becomes one test with the same words.

## API

- [x] Given a password under 10 characters, over 128 characters or on the leaked list, when a sign up code is asked, then the answer is 422 `password_rejected` with its reason, no email goes out and nothing counts against the code limits
- [x] Given a good password, when a sign up code is asked, then the code goes out, and the password is in no email, code row or log
- [x] Given a leaked password, when a code is asked for a new and a known address, then both answers are the same
- [x] Given no password (an older app), when a sign up code is asked, then the code goes out as before
- [x] Given the leaked-password lookup fails, when a sign up code is asked, then the answer is 503 `auth_unavailable` and no email goes out
- [x] Given 20 leaked checks from one IP in 15 minutes, when another code is asked with a password, then the answer is 429 `rate_limited` with no lookup, and a code already sent can still make the account

## Shared step

- [x] Given a valid form, when Email me a code is tapped, then the code is asked with the email and the password, and the code screen gets the trimmed details
- [x] Given the API turns the password down, when a code is asked, then the password field is marked with the reason

## Web

- [x] Given a leaked password, when "Email me a code" is pressed, then the line shows under the password, no code step opens and every field is kept
- [x] Given the password is turned down on resend, then the form shows again with the password line

## Phone

Tested as the words each answer gives; the hooks only pass them on.

- [x] Given a leaked password, when Create account marks it, then its line says to choose another
- [x] Given the password is turned down on resend, then the code screen shows the password line
