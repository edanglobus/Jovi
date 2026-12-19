# Acceptance: Phone password login screens (B44)

Each line becomes one test with the same words. Tests are written before code. Source of each
group in brackets.

## Welcome and the flag (login spec "Password screens" line 1; B132 Welcome; design L.1)

- [ ] Given `EXPO_PUBLIC_EMAIL_LOGIN` is not set, when the phone app reads its config, then `passwordLogin` is on
- [ ] Given `EXPO_PUBLIC_EMAIL_LOGIN` is "off", when Welcome shows, then only "Create account" is shown
- [ ] Given `passwordLogin` is on, when Welcome shows, then "Log in" is the main button and "Create account" the second
- [ ] Given Welcome, when "Log in" is tapped, then the Log in screen opens

## Log in (login spec "Password screens" lines 2, 3; without-SMS "Log in" line 1; design L.2 and Wrong password)

- [ ] Given the Log in screen, when it shows, then it has "Welcome back", one "Email or username" field, a "Password" field, "Forgot password?" and "Log in"
- [ ] Given an empty email or username or an empty password, when "Log in" is tapped, then no call is made and the empty field is marked
- [ ] Given a right email and password, when "Log in" is tapped, then `POST /auth/password-logins` gets the trimmed name and the password, and the session opens the tabs
- [ ] Given a right username and password, when "Log in" is tapped, then the person is logged in the same way
- [ ] Given a wrong password, an unknown name or a locked name, when the answer is `login_failed`, then both fields are marked and the same one message "Those details don't match." shows
- [ ] Given a `login_failed` answer, when the error shows, then it never says "locked" or which field was wrong, and "Forgot password?" is offered the same way
- [ ] Given a `rate_limited` answer, when it shows, then a wait-and-try-again message shows that names no account
- [ ] Given an `auth_unavailable` or `database_busy` answer, when it shows, then a try-again message shows and both fields keep what was typed
- [ ] Given no network, when "Log in" is tapped, then the no-connection message shows and the fields keep what was typed
- [ ] Given a log in in flight, when "Log in" is tapped again, then no second call is made
- [ ] Given the Log in screen, when "Forgot password?" is tapped, then the Forgot password screen opens
- [ ] Given a log in, when it succeeds or fails, then the password is never put in route params, device storage or logs

## Device id (B262, spec 2026-12-18-2330-new-device-login)

- [ ] Given a first log in on this install, when it is sent, then it carries a random UUID `deviceId` that is kept in device storage
- [ ] Given a later log in on the same install, when it is sent, then it carries the same `deviceId`
- [ ] Given device storage fails, when the person logs in, then the log in is sent without a `deviceId` and still works

## Me > Login & security (design Password set, V0 part; login spec decisions; without-SMS choices 4, 6)

- [ ] Given a signed-in person, when the Me tab shows, then it has a "Login & security" row that opens Login & security
- [ ] Given Login & security, when it loads, then it shows "Login & security", "How you get into Jovi. One login for every business you work with." and the login email from `GET /v1/me/login`
- [ ] Given a person with a username, when Login & security shows, then the Username row shows it
- [ ] Given a person with no username, when Login & security shows, then the Username row says "Not set"
- [ ] Given Login & security, when it shows, then the Password row says "Set" and never shows the password or its length
- [ ] Given Login & security, when it shows, then no phone, pending email or "Remove password login" is shown
- [ ] Given Login & security, when it shows, then the footer says to log out and tap "Forgot password" to get an emailed code
- [ ] Given `GET /v1/me/login` fails or there is no network, when Login & security opens, then an error with "Try again" shows and "Try again" loads it again

## Permissions

- [ ] Given no one is signed in, when Login & security is asked for, then it cannot be opened (signed out, only the log in screens exist)
- [ ] Given a signed-in person, when Login & security loads, then the app asks `GET /v1/me/login` with no user id, so it only ever shows the caller's own login

## Out of scope

- Change password, add or change username, change login email screens: design missing (Edan)
- Remove password login, phone row, device list, log out of all other devices: SMS-era design,
  no API (product question)
- Login spec B44 line 4 (add a password after an SMS login): V1, with SMS login (B31, B152)
- Web log in (B134); show-password toggle (not in the design)
