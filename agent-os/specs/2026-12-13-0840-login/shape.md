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
- Username: 3 to 30 characters, letters, digits, "." and "_", saved lowercase so `Sam` and
  `sam` are one name. Unique among all users, deleted ones too: a removed person's name is never
  given to someone else.
  The "taken" check is rate limited (20 per person per minute), since it tells which usernames
  exist
- Password: at least 10 characters, checked against leaked passwords. Supabase Auth does this
  on the Pro plan (planned); if it is off for a project, or with option (b) below, B37 adds a
  k-anonymity lookup behind a port with a fake (`api/integrations`). Tests use the fake either way
- Wrong email, username or password gives one neutral message, so nobody learns which accounts
  exist. Rate limit per IP (30 wrong logins per 15 minutes) and per typed email or username
  (known or not); after 5 wrong tries that name waits 15 minutes with the same message. The
  message never says "locked"; it always offers the SMS code login, for known and unknown names
- The API is the only password path. A client holds the anon key, so it can call Supabase's
  password sign-in directly, and Supabase cannot turn that grant off for clients only while the
  API still uses it. Open choice for Edan before B37 starts:
  - (a) Supabase Teams plan: the password verification hook (Teams and Enterprise only) gets
    every password check with the user id and a valid flag and rejects during a lockout
  - (b) Pro plan: Supabase holds no password. The API keeps its own Argon2 hash in `identity`
    and, on a right password, ends the login the same way as an SMS login. B37 picks the exact
    server-side session call and keeps the service key out of the request path
- Known trade-off 1: anyone can block password login for a known name for 15 minutes. The owner
  then logs in by SMS code. Accepted because every account has a verified phone
- Known trade-off 2: an attacker who also burns the 5 codes per hour can keep someone out for up
  to an hour. A code sent before the cap still works until it expires, and the global cap alert
  lets us step in. A forgot-password reset needs an SMS code too, so it waits the same hour;
  accepted for the pilot (the owner can also ask Edan to clear the limit by hand)
- Both trade-offs are accepted for the V0 pilot (one business). Edan re-confirms them before a
  second business joins (gate in `roadmap.md`, V1)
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
- Unknown names do the same work as known ones (compare against a dummy hash), so response time
  does not tell which accounts exist. Tested by checking the dummy compare runs, not by timing
- An added email logs in only after it is verified by a link sent to it, so nobody can claim
  someone else's email. A pending email is never a login name and never shown as the account
  email. If the email already belongs to another user, the answer is the same ("check your
  inbox"); the first to verify wins, the other link stops working
- iOS: `textContentType` one-time-code and telephone number, so the keyboard fills both
- Invite: a person new to Jovi (or not logged in on this phone) opens the SMS link, sees 0.6 and
  proves the invited number by SMS code; that is the account. A person already logged in gets the
  0.7 Join sheet in the app, with no login, only when the invited phone equals their verified auth
  phone (B36); Join adds a membership (ADR 0010)
- Username login is a server-only path: the API finds the user, then checks the password with
  (a) a server-side Supabase sign-in by the user's phone + password, or (b) its own hash. No
  admin API and no service key on this path. The matched email or phone never goes back to the
  app, and the typed name is never logged. The lookup runs as the API's own DB user through one
  `SECURITY DEFINER` function that returns only the user id for a username (no other columns).
  The API records each failure once, in one place: with (a) the hook counts known users and the
  API counts unknown names; with (b) the API counts all
- One password per person, one hash, so email and username logins check the same one: (a) in
  `auth.users` (Supabase keeps one per user, not per identity), (b) in `identity`, and
  `auth.users` has none. Setting or changing it (fresh SMS code) updates that one hash
- Setting or changing a password, email or username ends the person's other sessions and
  refresh tokens and writes an audit row with no values (ADR 0011)
- Lockout counters live in a global `identity.login_attempts` table (no `business_id`, no RLS
  read for anyone, only the API's DB user), keyed by an HMAC of the typed name and of the IP
  with a server secret (in secrets, never in code). Logs use the same HMAC, never raw values
- Usernames live on the person (`identity.users`), not a business, so that row has no
  `business_id`: an allowed exception. RLS lets a person read only their own row
- Adding or changing a password, email or username needs a fresh SMS code, so a stolen session
  cannot take the account
- Forgot password for an unknown email or username gives the same neutral answer, never a masked
  phone, and shares the SMS send limits
- Invite links carry a random token that works once and expires after 7 days
- New device login goes to the audit log (product-spec 8.6)
- Until B37 ships, 0.1 shows only "Continue with phone"; the email or username button comes with
  B37
- Owner 2-step login stays V1 (roadmap)

## Out of scope

- Real SMS on a hosted project (B31)
- Social login (Apple, Google)
