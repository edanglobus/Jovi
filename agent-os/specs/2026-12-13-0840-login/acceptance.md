# Acceptance: Log in

Each line becomes one test with the same words. Tests are written before code.

## Phone and SMS code screens (B11)

The US number check and the resend timer here are UI hints only; Supabase decides in B11, and
B42 moves the real checks into the API (ADR 0015: the API owns the code).

- [x] Given the app config flag `passwordLogin` is off (the default until B44), when Welcome shows, then only "Continue with phone" is shown (the flag only hides the button; the API decides)
- [x] Given a valid US number, when the person asks for a code, then a 6-digit code is sent and the code screen opens
- [x] Given a number that is not a valid US number, when the person asks for a code, then Phone number shows an inline error and no code is sent
- [x] Given sending a code fails, when the person asks for one, then Phone number shows a retry message and stays open
- [x] Given a code screen, when the 6th digit is typed, then the app logs in without a button tap
- [x] Given a wrong code, when it is sent, then the boxes show an error
- [x] Given a code sent less than 30 s ago, when the person looks at resend, then it shows the time left

## SMS code limits (B42, settled by B43, ADR 0015)

The API makes, sends and checks the code and keeps every counter; Supabase phone login is off.
A right code ends in a session made through the `SessionMinter` port (fake in tests).

- [ ] Given a code is asked for, when the API makes it, then it is 6 digits from a secure random source and only a keyed hash (HMAC) of it is stored
- [ ] Given a right code for a number with no user, when it is typed, then the API creates the user (phone confirmed, placeholder email) and asks the minter for a session
- [ ] Given a right code for a known user, when it is typed, then the API asks the minter for a session for that user and the code is spent
- [ ] Given the minter fails, when the right code is typed, then the answer is a try-again message and the code is not spent
- [ ] Given a user id with no user, when a session is asked for, then the minter fails and no `auth.users` row is created
- [ ] Given a user whose email is not the stored placeholder, when a session is asked for, then the minter refuses and the alert port is called
- [ ] Given a client with a session, when it changes its email, phone or password through Supabase, then nothing changes
- [ ] Given the admin link answer, when the minter fails or finishes, then no log line holds the link, its token or its code
- [ ] Given two first logins for one new number at once, when both codes are right, then one user exists and both get a session

- [ ] Given a code already used to log in, when it is sent again, then the API refuses it
- [ ] Given a code sent less than 30 s ago, when a new one is asked for, then the API refuses it
- [ ] Given a wrong code, when the API answers, then it is one `code_invalid` with no tries left, the same as an expired, used or never-sent code, so nobody learns which (changed by B42, spec `2026-12-14-2030-sms-code-limits`; the 5-try rule below still holds)
- [ ] Given 5 wrong tries, when another code is typed, then it is refused and a new code is needed
- [ ] Given 5 codes sent to one number in the last hour, when a 6th is asked for, then it is refused
- [ ] Given 20 codes asked from one IP in the last hour, when another is asked for, then it is refused
- [ ] Given 500 codes sent today, when another is asked for, then it is refused
- [ ] Given the 500 daily cap is hit, when more codes are refused that day, then the alert port (fake in tests) is called once, not on every refused request
- [ ] Given a trusted proxy count of 1 or 2, when a request has made-up leading `X-Forwarded-For` values, then the IP limit counts the value that many places from the end
- [ ] Given `TRUSTED_PROXY_COUNT` is unset or not a whole number from 0 to 5, when the API starts, then it refuses to start (0 is local dev only: the socket address is used; changed by B42)
- [ ] Given `X-Forwarded-For` is missing or shorter than the proxy count, when the IP limit is counted, then the request counts under one shared unknown key
- [ ] Given a code older than 10 minutes, when it is typed, then it is refused
- [ ] Given a code sent before the hourly cap was hit, when a 6th code is refused and then the earlier code is typed within 10 minutes, then it still works
- [ ] Given a refused code request, when the counts are read, then no try is spent and no count is reset

## Email or username and password API (B37)

- [ ] Given the lockout HMAC secret is unset, when the API starts, then it refuses to start
- [ ] Given the reserved-names HMAC secret is unset, when the API starts, then it refuses to start
- [ ] Given the username lookup function, when the API's DB user calls it, then it returns only a user id
- [ ] Given the `anon` or `authenticated` role, when it calls the username lookup function, then it is refused
- [ ] Given person A, when they read person B's username row, then nothing is returned
- [ ] Given any client role, when it reads `identity.login_attempts`, then nothing is returned
- [ ] Given a new password under 10 characters, when it is saved, then it is refused
- [ ] Given a password over 128 characters, when it is saved or used to log in, then it is refused before any hashing
- [ ] Given a new password on the leaked list, when it is saved, then it is refused
- [ ] Given the leaked-password lookup fails, when a password is saved, then the save is refused with a try-again message (fail closed)
- [ ] Given a username outside 3 to 30 letters, digits, "." or "_", when it is saved, then it is refused
- [ ] Given a username "Sam", when it is saved, then it is stored as "sam" and "sam" is taken
- [ ] Given a username of a deleted user, when another person picks it, then it is refused
- [ ] Given a person changed their username, when another person picks the old one, then it is refused
- [ ] Given an erased person, when their user row is read, then the readable username is gone and only its HMAC is in the reserved-names list
- [ ] Given the lockout secret is rotated (the reserved-names secret never rotates), when an erased name is picked, then it is still refused
- [ ] Given a lockout that started 15 minutes ago, when the right password is sent, then it works
- [ ] Given an added email, when the person opens the link, then the email logs in from then on
- [ ] Given an email verify link older than 24 hours or already used, when it is opened, then it fails
- [ ] Given an email verify link, when another logged-in user opens it, then it fails
- [ ] Given an email already used by another user, when it is added, then the answer is the same as for a free email
- [ ] Given two people added the same email, when one verifies first, then that one owns it and the other link stops working
- [ ] Given a pending email, when the account is shown or the email is used to log in, then it is not shown and does not log in
- [ ] Given wrong passwords for one typed name from 5 different IPs, when the 6th comes within 15 minutes, then it is refused
- [ ] Given a username login, when the API answers, then the answer never holds the user's email or phone
- [ ] Given a lockout, when its stored row and the logs are read, then they hold an HMAC (server secret) of the typed name and IP, not the raw values
- [ ] Given wrong tries typed as "Sam", "sam" and " sam ", when they are counted, then they share one counter
- [ ] Given lockout rows older than 1 hour, when the cleanup job runs, then they are deleted
- [ ] Given a saved password, when its hash is read, then it is Argon2id with at least 19 MiB memory and 2 passes
- [ ] Given a leaked-password check, when the port is called, then it gets only the first 5 characters of the SHA-1 hash
- [ ] Given a forgot-password SMS code, when it is used to log in, then it is refused
- [ ] Given a login SMS code, when it is used to set a new password, then it is refused
- [ ] Given a locked name, an unknown name and a wrong password, when each login answers, then the status, body and message are the same
- [ ] Given a person with a password, when they log in with their email and password, then they are logged in
- [ ] Given a person with a username, when they log in with the username and password, then they are logged in as the same user
- [ ] Given one failed username login through the API, when `identity.login_attempts` is read, then it counts one failure, not two
- [ ] Given an unknown username or a locked name, when a login is tried, then the dummy hash compare runs, as for a known one
- [ ] Given an added email not yet verified, when it is used to log in, then it is refused with the neutral message
- [ ] Given 5 wrong tries on one email or username, when a 6th comes within 15 minutes, then it is refused with the same neutral message, whether the account exists or not
- [ ] Given an account locked by wrong passwords, when the real owner logs in with an SMS code, then it works
- [ ] Given a username taken by a live user, when another person picks it, then it is refused
- [ ] Given 20 username checks from one person in a minute, when the 21st comes, then it is refused
- [ ] Given a login from a device not seen before, when it succeeds, then the audit log gets a new device login row
- [ ] Given a new device login row, when it is read, then it holds no phone, code or password
- [ ] Given forgot password, when the SMS code is right, then the person sets a new password
- [ ] Given forgot password for an unknown email or username, when it is asked, then the answer is the same neutral message with no phone
- [ ] Given a logged-in person, when they add or change a password, email or username, then a fresh SMS code is required first
- [ ] Given a person with a password, when `auth.users` is read, then it holds no password hash and no email
- [ ] Given a logged-in client, when it asks Supabase to set a password on its own user, then the write is refused
- [ ] Given an added email, when a client asks Supabase for an email code, magic link or password recovery, then it fails
- [ ] Given a person with a password, when a client signs in to Supabase directly with it, then it fails
- [ ] Given a password is saved, when `identity` and the logs are read, then only an Argon2 hash is stored and the raw password appears nowhere
- [ ] Given 30 wrong password logins from one IP in 15 minutes, when the 31st comes, then it is refused
- [ ] Given a password reset, when it is done, then other sessions and refresh tokens of that user stop working and the lockout is cleared and an audit row is written
- [ ] Given the reset audit row, when it is read, then it holds no phone, code or password
- [ ] Given a first password is set, when it is saved, then other sessions and refresh tokens of that user stop working
- [ ] Given a logged-in person changes their password, email or username, when it is saved, then other sessions and refresh tokens stop working and an audit row with no values is written
- [ ] Given a reset code, when it is asked for, then it counts toward the same send and try limits as login codes
- [ ] Given a password reset or a cleared lockout, when SMS codes are checked, then the try and send counts are not reset

## Password screens (B44)

- [x] Given `passwordLogin` is on (B44 turns it on), when Welcome shows, then "Continue with email or username" is shown too
- [x] Given a wrong password or an unknown username, when they log in, then they see the same neutral message
- [x] Given a locked name or an unknown name, when the error shows, then it never says "locked" and offers the SMS code login the same way (V0: offers "Forgot password?", no SMS, ADR 0020)
- [ ] Given a person without a password, when they log in by SMS, then Me > Login & security lets them add one (V1, with SMS login: B31, B152)

## Invite (B38)

- [ ] Given a person not logged in opens an invite link, when the welcome shows, then it names the business and the invited phone is filled in
- [ ] Given a person logged in whose verified auth phone equals the invited phone, when the invite arrives, then the app shows a Join sheet and Join adds the membership with no new login
- [ ] Given a logged-in person whose verified phone is not the invited phone, when the invite exists, then no Join sheet shows
- [ ] Given the Join sheet, when the person taps Not now, then no membership is added and the invite stays open
- [ ] Given two invites, when their tokens are compared, then they are random and do not repeat
- [ ] Given an invite link used once or older than 7 days, when it is opened, then it shows nothing about the business
- [ ] Given an invite for phone A, when a person verifies phone B, then no membership is added and no business name is shown

## Out of scope

- Real SMS provider (B31, only after B42's send caps; B11 runs on the fake SMS provider),
  social login, owner 2-step login (V1)
- Known gap, accepted for the pilot: people behind one carrier or office IP share the per-IP
  caps. Re-checked at the second-business gate (roadmap V1); no test for it now
- CAPTCHA: not in V0
