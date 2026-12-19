# Acceptance: Login lockout hardening (B274)

Each line becomes one test with the same words. Tests are written before code. Every line keeps
the B37 rules (login spec `2026-12-13-0840-login`, "Email or username and password API"): one
neutral 422 `login_failed` for wrong, unknown and locked, after the same hash compare.

## Lock per account

- [ ] Given a person with an email and a username, when 3 wrong passwords come by email and 2 by username within 15 minutes, then the 6th try by either name is refused with the neutral `login_failed`
- [ ] Given a person locked by 5 wrong passwords on their username, when the right password comes by email within 15 minutes, then it is refused with the neutral `login_failed`
- [ ] Given a person with 4 wrong passwords in the Me current-password check, when a wrong login by email comes, then the account is locked (one counter for log in and Me checks)
- [ ] Given one failed username login through the API, when `identity.login_attempts` is read, then it counts one failure, not two
- [ ] Given a failed login for a known name and for an unknown name, when the rows are counted, then each took exactly one row and the dummy compare ran for the unknown one
- [ ] Given 5 wrong tries on an unknown name, when a 6th comes within 15 minutes, then it is refused with the same neutral message
- [ ] Given a locked account, when its owner resets the password by emailed code, then the new password logs in at once by email and by username
- [ ] Given a locked account, when the owner's username is changed, then the lock still holds for the new username until 15 minutes after the 5th failure
- [ ] Given a lockout, when its stored rows and the logs are read, then they hold only HMACs (server secret), never the typed name, the user id or the IP

## IP cap

- [ ] Given 29 wrong tries from one IP, when 5 tries for 5 different names come from that IP at once, then at most 1 more try is taken and the rest answer 429 `rate_limited`
- [ ] Given `identity.login_attempt_take`, when it runs, then it takes the IP advisory lock before any name lock
- [ ] Given 30 wrong tries from one IP within 15 minutes, when a try for a new name comes, then it answers 429 `rate_limited` and takes no row

## Limit names in the log

- [ ] Given the per-IP cap is full, when `PUT /v1/me/username` is called, then it answers 429 `rate_limited` and the log names the limit `login_per_ip`
- [ ] Given 20 username tries by one person in a minute, when a 21st comes, then it answers 429 `rate_limited` and the log names the limit `username_per_user`

## Permissions

- [ ] Given any client role, when it calls `identity.login_attempt_take` or reads `identity.login_attempts`, then it is refused (unchanged after the replace)
- [ ] Given person A locked, when person B logs in with the right password from another IP, then B is logged in (one account's lock never touches another)

## Out of scope

- A lock key that survives an account being erased and made again (rows end in 15 minutes)
- Changing the limits (5 per account, 30 per IP, 15 minutes) or the trade-off that anyone can
  keep a known account locked out (choice 4; Edan re-confirms before a second business, roadmap V1)
- Contract text for the 429 of `PUT /v1/me/username` (the per-IP cause): docs only, no behavior
- CAPTCHA (not in V0)
