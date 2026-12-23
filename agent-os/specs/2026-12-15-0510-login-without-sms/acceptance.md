# Acceptance: Log in without SMS (B130)

Each line becomes one test with the same words. Tests are written before code. Lines marked
(choice N) follow a security choice at the top of `shape.md` and change if Edan changes it.

## Emailed codes (B132)

- [ ] Given a code is asked for, when the API makes it, then it is 6 digits from a secure random source and only a keyed HMAC of it is stored
- [ ] Given a code, when its row and the logs are read, then they hold no raw email address, IP or code
- [ ] Given a code email, when the email port gets it, then the subject holds no code and the body says it expires in 10 minutes
- [ ] Given a code older than 10 minutes, when it is typed, then the answer is `code_invalid` (choice 2)
- [ ] Given 5 wrong tries on a code, when the right code is typed, then the answer is `code_invalid` and a new code is needed (choice 2)
- [ ] Given a wrong, expired, used, replaced or never-sent code, when the API answers, then it is the same `code_invalid` status, body and message (choice 3)
- [ ] Given no live code for an address, when a code is typed, then one constant-time compare against a dummy HMAC still runs
- [ ] Given a code sent less than 30 s ago to an address, when a new one is asked for, then the answer is 429 `resend_too_soon` (choice 2)
- [ ] Given 5 codes sent to one address in the last hour, when a 6th is asked for, then the answer is 429 `rate_limited` (choice 2)
- [ ] Given 20 code requests from one IP in the last hour, when another comes, then the answer is 429 `rate_limited` (choice 2)
- [ ] Given 50 code emails sent today (UTC) for all addresses, when another is asked for, then the answer is 429 `rate_limited` (choice 2)
- [ ] Given the daily cap is reached, when more requests are refused that day, then the alert is reported once, not on every refused request
- [ ] Given 20 verify calls from one IP in 15 minutes, when another comes, then the answer is 429 `rate_limited`
- [ ] Given a refused code request, when the counts are read, then nothing was stored or sent and no count was reset
- [ ] Given two code requests for one address at once, when the caps allow one more, then only one passes
- [ ] Given a new code for an address and purpose, when the earlier unused code is typed, then the answer is `code_invalid`
- [ ] Given a code sent for "Sam@Example.com ", when it is typed for "sam@example.com", then it is accepted
- [ ] Given a `sign_up` code, when it is used to reset a password, then the answer is `code_invalid`
- [ ] Given a `password_reset` code, when it is used to sign up, then the answer is `code_invalid`
- [ ] Given an `email_change` code, when it is used to sign up or reset a password, then the answer is `code_invalid`
- [ ] Given a `sign_up` or `password_reset` code, when it is used to confirm an email change, then the answer is `code_invalid`
- [ ] Given a code sent to address A, when it is typed with address B, then the answer is `code_invalid`
- [ ] Given the email port fails after the code is stored, when the API answers, then it is 503 `email_unavailable` and the log line holds no address or code (a reset answers 202 since B468, an email change since B510)
- [ ] Given code rows older than 2 days, when a code is sent, then they are deleted

## Sign up (B132)

- [ ] Given a free email, when a sign up code is asked for, then a `sign_up` code is emailed and the answer is 202
- [ ] Given an email that already logs in, when a sign up code is asked for, then no code is sent, a "you already have an account" email goes to it, and the answer is the same 202 with the same body (choice 3)
- [ ] Given a removed person's email, when a sign up code is asked for, then no code is sent, the "you already have an account" email goes to it, and the answer is the same 202 (choice 3, B132 review)
- [ ] Given an email another person added but has not verified, when a sign up code is asked for, then a `sign_up` code is sent
- [ ] Given the right code, a valid password and a name, when sign up is sent, then the person, their proven login email and a session are made and the answer is 201
- [ ] Given sign up, when `auth.users` is read, then the user has only the placeholder email, no phone and no password hash
- [ ] Given a password under 10 characters, over 128 characters or on the leaked list, when sign up is sent, then the answer is 422 `password_rejected` and no code try is spent
- [ ] Given the leaked-password lookup fails, when sign up is sent, then it is refused with a try-again message and no code try is spent
- [ ] Given a wrong code, when sign up is sent, then the answer is `code_invalid` and no user is made
- [ ] Given an email that got an account after its code was sent, when sign up is sent with that code, then the answer is `code_invalid` and nothing is made
- [ ] Given two sign ups for one email at once with the right code, when both finish, then one user exists
- [ ] Given the session minter fails, when sign up is sent with the right code, then the answer is 503 `auth_unavailable` and the code is not spent
- [ ] Given a phone typed any way, when sign up saves it, then it is stored as E.164 contact phone; no phone is fine too
- [ ] Given a new sign up, when the audit log is read, then it has a sign up row with no email, phone, code or password

## Phone rules (B132)

- [ ] Given two people, when both save the same contact phone, then both saves work (choice 6)
- [ ] Given a person, when they save a contact phone, then no verified auth phone is needed (choice 6)
- [ ] Given a contact phone, when log in, forgot password or join is tried with it, then it is not accepted as a name or proof (choice 6)
- [ ] Given a signed-up person with no verified phone, when they create a business, then it is created (no `phone_not_verified`)
- [ ] Given V0 config, when Welcome shows, then no phone code button is shown

## Forgot password (B132, B37)

- [ ] Given a known email or username, when a reset is asked for, then a `password_reset` code goes to the account's proven email and the answer is 202
- [ ] Given an unknown name, when a reset is asked for, then nothing is sent and the answer is the same 202 with the same body (choice 3)
- [ ] Given a reset answer, when it is read, then it holds no email, masked email or phone
- [ ] Given an unknown name and a known name, when a reset is asked twice within 30 s for each, then both second answers are the same 429 `resend_too_soon` (choice 3)
- [ ] Given the right reset code and a valid new password, when the reset is confirmed, then the new password logs in and the answer holds a session
- [ ] Given the new password is not saved (the login is gone), when the reset is confirmed, then no session is minted and the answer is `code_invalid` (B132 review)
- [ ] Given the session minter fails after the new password is saved, when the reset is confirmed, then the answer is 503 `auth_unavailable`, the code is not spent and the retry answers a session (B132 review)
- [ ] Given a reset, when it is done, then other sessions and refresh tokens of that user stop working, the lockout for the account's names is cleared and an audit row with no values is written (choice 4)
- [ ] Given a reset or a cleared lockout, when code counts are read, then send and try counts are not reset
- [ ] Given a locked name, when its owner resets by emailed code, then the new password logs in at once (choice 4)
- [ ] Given a locked name with a proven email, when a reset is asked, then a `password_reset` code is sent like for any known name, and resend and per-address counts are the same locked or not (choice 4)

## Log in (B37, replaces the SMS lines of the login spec)

- [ ] Given a locked name or an unknown name, when the login error shows, then it never says "locked" and offers "Forgot password" the same way (choice 4)
- [ ] Given a logged-in person, when they change their password without the right current password, then it is refused with `login_failed` and nothing changes (choice 5)
- [ ] Given a logged-in person, when they change their login email, then a code goes to the new address and the email changes only after that code and the current password (choice 5)
- [ ] Given a login email change, when it is done, then the old address gets a notice email and other sessions stop working (choice 5)
- [ ] Given a logged-in person, when they add a username, then the current password is needed (choice 5)
- [ ] Given a new email already used by another person, when it is added, then the answer is the same as for a free email (choice 3)

## Invite by share sheet and join (B38)

- [ ] Given an owner creates an invite, when the app shows Share, then the share text holds the business name and the link, and no phone, percent or tech name
- [ ] Given an invite link, when it is built, then the token is after `#` and not in the path or query
- [ ] Given `POST /v1/invites`, when it answers, then the API sends no SMS and no email
- [ ] Given a live invite token, when the preview is asked, then the answer is the business name and the invited name
- [ ] Given a used, expired, replaced or unknown token or a deleted business, when the preview is asked, then the answer is one 404 `invite_not_found`
- [ ] Given 30 preview calls from one IP in 15 minutes, when another comes, then the answer is 429 `rate_limited`
- [ ] Given a person not logged in opens an invite link, when the Invitation screen shows, then it names the business and offers sign up and log in, then join
- [ ] Given a signed-in person and a live token, when they tap Join, then a technician membership with the invite's percent is added, with no phone match (choice 1)
- [ ] Given a joined invite, when another person joins with the same token, then the answer is 409 `invite_expired` and no membership is added (choice 1)
- [ ] Given a joined invite, when the same person joins again while still a member, then the answer is the business and nothing changes
- [ ] Given a person with no contact phone, when they join, then the invite's phone becomes their contact phone
- [ ] Given a person already an active member, when they join the same business again by a new invite, then no second membership is added
- [ ] Given the Join sheet, when the person taps Not now, then no membership is added and the invite stays open
- [ ] Given the owner of business A, when they join business B by an invite while logged in, then they get a technician membership in B with the invite's percent, stay owner of A, and no second account is made (Edan, #210)
- [ ] Given a tech of business B, when they create business A with the same login, then they own A and stay a tech in B (Edan, #210)
- [ ] Given an owner, when the team list shows a tech, then it shows the tech's login email; a tech never sees another tech's login email (choice 1)
- [ ] Given a join, when the audit log is read, then it has a join row with no email, phone or token

## Web (B134)

- [ ] Given an owner, when they log in on the web with email or username and password, then they are signed in with the session in tab storage
- [ ] Given a tech, when they log in on the web, then they see the use-phone-app page
- [ ] Given the web log in, when the password is wrong, unknown or locked, then the same neutral message offers "Forgot password"
- [ ] Given the web, when forgot password is used, then it uses the same two reset routes as the phone

## Permissions

- [ ] Given business A's owner, when they read business B's team list, then no login email is returned
- [ ] Given a tech, when they call `POST /v1/invites`, then the answer is 403 `permission_denied`
- [ ] Given any client role, when it reads the email code table, then nothing is returned
- [ ] Given the `anon` or `authenticated` role, when it calls the new definer functions, then it is refused

## Out of scope

- SMS, phone code login, owner second factor (V1); CAPTCHA; social login
- Universal link domain; owner approval of joins (only if Edan picks it); push when a tech joins
