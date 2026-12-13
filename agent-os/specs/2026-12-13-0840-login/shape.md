# Shape: Log in (B11 screens, auth methods)

## Scope

How a person gets into the app. Edan's decisions on 2026-12-13 (issue #26):

- Two ways in: **phone + SMS code**, or **email or username + password**
- Screens: `design/app/00-login/` (0.1 to 0.7). App icon and wordmark: `design/brand/`
- Copy and sample data are trade-neutral, not locksmith only

## Decisions

- One login per person, not per business. A person in several businesses logs in once and sees
  all of them (ADR 0010, B34)
- The first login is always by SMS code (invite or new owner). A password is optional: the person
  adds an email or username and a password in Me > Login & security after that
- One field takes email or username. Has "@" means email, else username. The API looks the
  username up and logs in to the same Supabase Auth user, so there is one user with phone,
  optional email and optional password
- Username: 3 to 30 characters, lowercase letters, digits, "." and "_", unique among live users.
  The "taken" check is rate limited, since it tells which usernames exist
- Password: at least 10 characters, checked against leaked passwords (Supabase Auth setting)
- Wrong email, username or password gives one neutral message, so nobody learns which accounts
  exist. Rate limit per IP and per typed email or username (known or not); after 5 wrong tries that
  name waits 15 minutes with the same message. SMS code login still works during the wait, so an
  attacker cannot lock the owner out. Known trade-off: anyone can block password login for a
  known name for 15 minutes; the owner then logs in by SMS code. Accepted because every account
  has a verified phone
- Forgot password: SMS code to the phone on the account, then a new password
- SMS code: 6 digits, valid 10 minutes, resend after 30 s, at most 5 tries per code. At most 5
  codes per number per hour and 20 per IP per hour (SMS cost and guessing)
- Unknown names do the same work as known ones (compare against a dummy hash), so response time
  does not tell which accounts exist
- An added email logs in only after it is verified by a link sent to it, so nobody can claim
  someone else's email
- iOS: `textContentType` one-time-code and telephone number, so the keyboard fills both
- Invite: a person new to Jovi (or not logged in on this phone) opens the SMS link, sees 0.6 and
  proves the invited number by SMS code; that is the account. A person already logged in gets the
  0.7 Join sheet in the app, with no login, only when the invited phone equals their verified auth
  phone (B36); Join adds a membership (ADR 0010)
- New device login goes to the audit log (product-spec 8.6)
- Owner 2-step login stays V1 (roadmap)

## Out of scope

- Real SMS on a hosted project (B31)
- Social login (Apple, Google)
