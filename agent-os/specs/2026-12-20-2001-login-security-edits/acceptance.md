# Acceptance: Login & security edits (B278)

Each line becomes one test with the same words. Tests are written before code. Source of each
group in brackets (D1 to D7: `shape.md`).

## Login & security rows (design README "from Login & security"; B44)

- [ ] Given Login & security, when it shows, then the Password, Username and Email rows each show a chevron and are buttons with an a11y label
- [ ] Given Login & security, when the Password row is tapped, then Change password opens
- [ ] Given Login & security, when the Username row is tapped, then Change username opens with the current username filled, or empty when "Not set"
- [ ] Given Login & security, when the Email row is tapped, then Change email opens with an empty "New email"

## Change password (design L.1; without-SMS choice 5)

- [ ] Given Change password, when it shows, then it has "Change password", "Type your current password, then a new one.", "Current password", "New password", the leaked-password hint, the "logs you out on your other devices" notice and "Save password"
- [ ] Given an empty current or new password, when "Save password" is tapped, then no call is made and the empty field is marked
- [ ] Given both passwords, when "Save password" is tapped, then `POST /v1/me/password` gets them as typed, and on 204 Login & security shows again and the person stays signed in
- [ ] Given a `login_failed` answer, when it shows, then the current password field shows "That password doesn't match." and never says "locked" (D5)
- [ ] Given a `password_rejected` answer, when it shows, then the new password field shows the too-short-or-leaked message and both fields keep what was typed

## Change username (design L.2; choice 5; login spec username lines)

- [ ] Given Change username, when it shows, then it has "Change username", "You can log in with your username or your email.", "Username" with the "3–30 letters, digits, . or _" hint, "Password" with "To make sure it's you." and "Save username" (D3)
- [ ] Given a username that breaks the username rule or an empty password, when "Save username" is tapped, then no call is made and the field is marked (D7)
- [ ] Given a username that breaks the username rule and an empty password, when "Save username" is tapped, then no call is made and both fields are marked (D7)
- [ ] Given a valid username and the password, when "Save username" is tapped, then `PUT /v1/me/username` gets the trimmed username and the password, and Login & security shows the username from the answer
- [ ] Given a `username_taken` answer, when it shows, then the username field shows "This username is taken" and the fields keep what was typed
- [ ] Given a `login_failed` answer, when it shows, then the password field shows "That password doesn't match." and never says "locked" (D5)

## Change email (design L.3; choice 5; D1)

- [ ] Given Change email, when it shows, then it has "Change email", "We send a code to the new email. Your old email works until you type the code.", "New email", "Password" with "To make sure it's you." and "Send code"
- [ ] Given an empty new email or password, when "Send code" is tapped, then no call is made and the empty field is marked
- [ ] Given a new email and the password, when "Send code" is tapped, then `POST /v1/me/email` gets the trimmed email and the password, and on 202 the code step opens naming the new email
- [ ] Given a `login_failed` answer to "Send code", when it shows, then the password field shows "That password doesn't match." and never says "locked" (D5)
- [ ] Given an email another person uses, when "Send code" gets the same 202, then the code step opens the same way (choice 3)
- [ ] Given the code step, when 6 digits are typed and confirmed, then `POST /v1/me/email/confirm` gets the new email and the code, and Login & security shows the new email from the answer
- [ ] Given a `code_invalid` answer, when it shows, then a "That code didn't work. Ask for a new one." message shows and the boxes are cleared
- [ ] Given the code step, when the resend wait from the 202 has passed and "Send a new code" is tapped, then the code is asked for again with the same email and the wait starts again
- [ ] Given the code step, when the person goes back, then Change email shows with the new email kept and the password field empty
- [ ] Given the code step, when it closes, then the password is dropped from memory and "Send a new code" sends nothing
- [ ] Given a `login_failed` answer to "Send a new code", when it shows, then the change is dropped and Change email opens again
- [ ] Given an email change waiting for its code, when the person signs out, someone else signs in or a 401 ends the session, then the new email and the password are dropped

## Every edit screen (B44 error lines; global/errors)

- [ ] Given a `login_failed` answer, when it shows, then every password field is emptied to be typed again, and the username or new email is kept (D5)
- [ ] Given a `rate_limited` or `resend_too_soon` answer, when it shows, then a wait-and-try-again message shows and what was typed is kept
- [ ] Given an `auth_unavailable`, `email_unavailable`, `database_busy` or unknown answer, when it shows, then a try-again message shows and what was typed is kept
- [ ] Given no network, when the main button is tapped, then the no-connection message shows and what was typed is kept
- [ ] Given a save in flight, when the main button is tapped again, then no second call is made
- [ ] Given any edit, when it succeeds or fails, then no password or code is put in route params, device storage or logs

## Permissions

- [ ] Given no one is signed in, when an edit screen is asked for, then it cannot be opened (only the log in screens exist)
- [ ] Given a signed-in owner or tech, when they save an edit, then the app sends no user id, so it only ever changes the caller's own login

## Out of scope

- A pending email on Login & security ("waiting for you to tap the link"): `getMyLogin` never
  returns one (D2, product question for Edan)
- A live "Available" check while typing a username: no route, and one would show which names
  exist (D4, product question for Edan)
- Email change by link instead of code: the approved B37 flow is a code (D1)
- From #460 (B44): remove password login, phone row, device list, a "log out of all other
  devices" button (SMS era, no API); add a password after an SMS login (V1); show-password toggle
- The web (`apps/web`); Edit job (E.1 of the same design, another row); a success toast
