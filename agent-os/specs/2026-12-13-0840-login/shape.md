# Shape: Log in (B11 screens, auth methods)

> **2026-12-14, ADR 0020**: no SMS code in V0. Login is email or username + password, and the
> SMS code parts below (first login, forgot password, invite proof) move to V1. B130 writes the
> V0 spec for login without SMS (`specs/2026-12-15-0510-login-without-sms/`); the password, lockout and session parts here still hold.

## Scope

How a person gets into the app. Edan's decisions on 2026-12-13 (issue #26):

- Two ways in: **phone + SMS code**, or **email or username + password**
- Screens: `design/mobile/onboarding-and-login/` (+ states in `states-onboarding-and-login`), forgot
  password and Login & security in `design/mobile/new-account-access-and-roles/`, web in
  `design/web/new-communication-and-system-web/`. App icon and wordmark: `design/brand/`
- Copy and sample data are trade-neutral, not locksmith only

## Decisions

- One login per person, not per business. A person in several businesses logs in once and sees
  all of them (ADR 0010, B34)
- The first login is always by SMS code (invite or new owner). A password is optional: the person
  adds an email or username and a password in Me > Login & security after that
- One field takes email or username. Has "@" means email, else username. The API looks either
  up and logs in to the same Supabase Auth user, so there is one user with phone, optional email
  and optional password
- The real email, username and password hash live only in `identity`, never in `auth.users`
  (which holds only a placeholder email, see below, and GoTrue's own random hash that no one
  knows). The Supabase email and phone providers stay off, so clients get no OTP, magic link,
  recovery or password sign-in from Supabase. A
  trigger on `auth.users` refuses any write of a password hash, so a client with a session
  cannot set one through Supabase either
- Username: 3 to 30 characters, letters, digits, "." and "_", saved lowercase so `Sam` and
  `sam` are one name. Unique among all users, deleted ones too: a removed person's name is never
  given to someone else. A name a person changes away from is kept too, so nobody else can take it
  and pass as them. When a person is erased, the readable name is removed and only an HMAC
  of it stays in a reserved-names list, so it is still never reused. That HMAC uses its own
  secret, separate from the lockout one and never rotated, kept in the cloud secret store
  with a copy in Edan's password manager
  The "taken" check is rate limited (20 per person per minute), since it tells which usernames
  exist
- Password: at least 10 characters, checked against leaked passwords. Supabase holds no
  password here (see below), so B37 adds a k-anonymity lookup behind a port with a fake
  (`api/integrations`). Tests use the fake
- Wrong email, username or password gives one neutral message, so nobody learns which accounts
  exist. Rate limit per IP (30 wrong logins per 15 minutes) and per typed email or username
  (known or not); the 5th wrong try within 15 minutes starts a lock that lasts 15 minutes
  from that try, with the same message. The
  message never says "locked"; it always offers the SMS code login, for known and unknown names
- The API is the only password path. A client holds the anon key, so it can call Supabase's
  password sign-in directly, and Supabase cannot turn that grant off for clients only while the
  API still uses it. Supabase's password verification hook would fix that, but only on the
  Teams plan. Edan chose (2026-12-13, ADR 0013): Supabase holds no password. The API keeps its
  own Argon2 hash in `identity` and, on a right password, hands back a normal Supabase session.
  Settled by the B43 spike (ADR 0015, proof in `spike/`): the API gives each user a placeholder
  email (`<random uuid>@login.invalid`, not personal, never shown) and mints the session with
  admin `generate_link` + `verify`. That gives a real `auth.sessions` row and refresh token, runs
  the access token hook (`businesses`) and is covered by session revocation (B29, B46). It needs
  the Supabase **secret key** (`SUPABASE_SECRET_KEY`), only in one adapter behind a port with a
  fake (`api/integrations`), from secrets, never in the app. Signing our own JWT was rejected
  (no session row, survives revocation); a random one-time password was rejected (writes a hash
  into `auth.users`, against the trigger above)
- Email verify links go out through an email port with a fake (`api/integrations`); a link
  expires in 24 hours, works once, and only for the user who added the email
- Known trade-off 1: anyone can block password login for a known name for 15 minutes. The owner
  then logs in by SMS code. Accepted because every account has a verified phone
- Known trade-off 2: an attacker who also burns the 5 codes per hour can keep someone out for up
  to an hour. A code sent before the cap still works until it expires, and the global cap alert
  lets us step in. A forgot-password reset needs an SMS code too, so it waits the same hour;
  accepted for the pilot. The owner can also ask Edan to clear the limit: Edan alone deletes
  that phone's rows in Supabase Studio and adds a line to `infra/README.md` (date, reason);
  no feature in V0
- Known trade-off 3: the 500-a-day global SMS cap can be used to stop all SMS login for the
  rest of the day; the alert lets Edan raise it by hand
- All three trade-offs are accepted for the V0 pilot (one business). Edan re-confirms them
  before a second business joins (gate in `roadmap.md`, V1)
- Forgot password: SMS code to the phone on the account, then a new password. A reset ends all
  other sessions and refresh tokens, clears the lockout for that account's names and writes an
  audit row. Reset codes share the login code limits (5 per number and 20 per IP per hour, 5
  tries per code). Setting a password for the first time also ends other sessions
- SMS code: 6 digits, valid 10 minutes, resend after 30 s, at most 5 tries per code. At most 5
  codes per number per hour and 20 per IP per hour (SMS cost and guessing), and a global cap of
  500 codes per day with an alert. The client IP comes from `X-Forwarded-For`, counted from the
  end by a config value `TRUSTED_PROXY_COUNT` (1 for Cloud Run alone today, 2 behind a load
  balancer), never a value the client set. The API does not start without it. A request whose
  header is missing or too short counts under one shared "unknown" key, never skipped
- The API owns the SMS code and all its counters (B43, ADR 0015). Supabase phone OTP cannot
  cap tries (GoTrue accepts the right code after any number of wrong ones) and a hook cannot
  stop a client from calling it directly, so the Supabase phone provider is turned off. The API
  makes the code, sends it through the SMS port, counts tries, sends and IPs, then creates the
  user if new and mints the session the same way as for a password. No Send SMS hook
- Per-IP caps can hit people behind one carrier or office IP. Accepted for the pilot; the caps
  per number and per name do most of the work. Part of what Edan re-confirms before a second
  business
- Unknown names do the same work as known ones (compare against a dummy hash), so response time
  does not tell which accounts exist. Tested by checking the dummy compare runs, not by timing
- An added email logs in only after it is verified by a link sent to it, so nobody can claim
  someone else's email. A pending email is never a login name and never shown as the account
  email. If the email already belongs to another user, the answer is the same ("check your
  inbox"); the first to verify wins, the other link stops working
- iOS: `textContentType` one-time-code and telephone number, so the keyboard fills both
- Invite: a person new to Jovi (or not logged in on this phone) opens the SMS link, sees the Invitation screen and
  proves the invited number by SMS code; that is the account. A person already logged in gets the
  Join sheet in the app, with no login, only when the invited phone equals their verified auth
  phone (B36); Join adds a membership (ADR 0010)
- Username login is a server-only path: the API finds the user, then checks the password
  against its own hash. The lookup itself uses no admin API and no service key. The matched email or
  phone never goes back to the app, and the typed name is never logged. The lookup runs as the
  API's own DB user through one `SECURITY DEFINER` function that returns only the user id for
  a username (no other columns). The API records each failure once, in one place (it does all
  password checks)
- One password per person, one hash in `identity`, so email and username logins check the same
  one; `auth.users` has none. Setting or changing it (fresh SMS code) updates that one hash
- Setting or changing a password, email or username ends the person's other sessions and
  refresh tokens and writes an audit row with no values (ADR 0011)
- Lockout counters live in a global `identity.login_attempts` table (no `business_id`, no RLS
  read for anyone, only the API's DB user), keyed by an HMAC of the typed name and of the IP
  with a server secret (in secrets, never in code). Logs use the same HMAC, never raw values.
  Rotating the secret resets live counters (at most a 1-hour window), so rotate it off-hours.
  The typed name is trimmed and lowercased before the HMAC, like stored names. Rows older than
  the longest window (1 hour) are deleted by a scheduled job, so random names cannot pile up
- Passwords use Argon2id with at least OWASP's current minimum (19 MiB memory, 2 passes);
  never lowered. The leaked check sends only the first 5 characters of the SHA-1 hash
- A forgot-password SMS code is only good for setting a new password, never as a login
- Usernames live on the person (`identity.users`), not a business, so that row has no
  `business_id`: an allowed exception. RLS lets a person read only their own row
- Adding or changing a password, email or username needs a fresh SMS code, so a stolen session
  cannot take the account
- Forgot password for an unknown email or username gives the same neutral answer, never a masked
  phone, and shares the SMS send limits
- Invite links carry a random token that works once and expires after 7 days
- New device login goes to the audit log (product-spec 8.6)
- Until B44 ships, Welcome shows only "Continue with phone"; the email or username button comes with
  B44
- Owner 2-step login stays V1 (roadmap)

## Out of scope

- Real SMS on a hosted project (B31)
- Social login (Apple, Google)
