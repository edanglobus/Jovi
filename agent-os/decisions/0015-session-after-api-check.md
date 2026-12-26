# 0015 How the API makes a Supabase session, and who owns the SMS code

Status: accepted (third secret key use, B173 Storage writer, approved by Edan on #515, 2026-12-20; fourth use, B318 `LogoReader`, approved by Edan on #574, 2026-12-21; fifth use, B182 job `backup-files`, reads every bucket but `exports` and `imports` for the nightly copy, outside the API and in its own identity, approved by Edan on 2026-12-22; bucket `invoices` added to the Storage writer and remover, B410, approved by Edan on 2026-12-22, recorded on #667; the logo reader also for the invoice PDF, B454, approved by Edan on 2026-12-22, recorded on #714; the fifth use gets its own read-only key instead of the secret key, B419, approved by Edan on 2026-12-23, recorded on #743, off until switched on per environment); point 4 (SMS code) superseded in part by 0020 for V0, the session path stands
Date: 2026-12-14

## Context

ADR 0013: Supabase holds no password, the API checks its own Argon2 hash, and on a right
password the API must hand back a normal Supabase session. That ADR left two questions open:
how the API makes that session, and who owns the SMS code and its try counters (B42). This ADR settles that open part of 0013. B43 ran a
real local Supabase Auth (GoTrue, CLI 3.6) and tried each way. The proof is in
`specs/2026-12-13-0840-login/spike/` (`proof.mjs`, logs `results-*.log`, steps in its README).

## Result of each way

| Way                                   | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a. admin `generate_link` + `verify`   | **Works** with one change: the user needs an email. Phone-only users fail (`An email address is required`). With a placeholder email on the user it gives a real session: `auth.sessions` row, refresh token, the access token hook runs (the real `identity.custom_access_token_hook` added `businesses`), one-time link, deleting sessions kills refresh and the access token. Works with the email provider **off**. Needs the secret key                                     |
| b. API signs its own ES256 JWT        | **Does not work for us.** No session row, no refresh token, no hook. A token with a made-up `session_id` is refused; one without it is accepted and **stays valid after sessions are deleted** until it expires, so B29 and B46 do not cover it                                                                                                                                                                                                                                  |
| c. random password + password sign-in | Works (session, hook), but needs the secret key **and** writes a hash into `auth.users`, so the shape.md trigger refuses it. A narrower trigger (allow it when the same call sets an `app_metadata` marker) was refused too in the spike, probably because GoTrue writes the hash and the metadata in separate statements. Not chosen                                                                                                                                            |
| d. other                              | No other supported call turned up in the Supabase docs search (sessions, signing keys, hooks). One more found by test: **hook-delivered OTP** (API calls `/otp`, the Send SMS hook hands it the code, API calls `/verify`). Works with the publishable key only, but refused client calls to `/otp` still spend the project-wide hourly SMS cap, so any client can starve every API login (proved), and a user can get one code per `max_frequency` (60 s on hosted). Not chosen |

Also found: GoTrue has **no try cap per code** (12 wrong codes, then the right one still works),
so with Supabase phone OTP the API cannot enforce B42's 5 tries. Wrong tries go from the app
straight to Supabase.

## Decision

1. **Way a.** The API makes the session itself, after its own check (password or SMS code):
   admin `generate_link` (magiclink) then `verify` with the `hashed_token`. It needs the Supabase
   **secret key** (`sb_secret_...`, env `SUPABASE_SECRET_KEY`; the legacy `service_role` JWT also
   works, we do not use it). The key lives only in one adapter behind a port (for example
   `SessionMinter` in `apps/api/src/integrations`) with a fake, read from the secret store, never
   in the app, never logged. The secret key can do everything Auth can, so the adapter exposes
   only "mint a session for this user id"
2. **Placeholder email.** The API gives every user an email like `<random uuid>@login.invalid`
   when it creates the user (one admin call with the phone, `phone_confirm` and `email_confirm`).
   It is not personal and never shown. The Supabase email provider stays off; the real email, the
   username and the password hash stay in `identity` only. Before minting, the adapter reads the
   email from the user's own row (a client with a session may try to change it)
3. **Turn the Supabase phone provider off** (Auth > Providers > Phone), email stays off. Clients
   with the publishable key then cannot ask for a code, sign up, or sign in by password
   (`phone_provider_disabled`, `email_provider_disabled`; proved). This also settles ADR 0013's
   worry that a client could call password sign-in directly. A client keeps only: refresh,
   read its own session, sign out
4. **The API owns the SMS code and every counter** (B42): it makes the 6-digit code, sends it
   through the SMS port, counts tries, sends and IPs, and on a right code creates the user if new
   (admin create) and mints the session as in 1. Supabase's phone OTP is not used, so the Send SMS
   hook is not needed. Code and password logins share one session path

No unsafe gap exists, so Edan's Teams plan or "no password in V0" choice is **not needed**.

## Requirements for B37 and B42 (from the security review)

These are hard requirements, each becomes an acceptance line:

- **Mint by user id only.** `SessionMinter.mint(userId)` takes no email. It reads the user with
  `GET /admin/users/{id}`, fails closed if the user is missing, and checks the email is the
  placeholder it stored in `identity` when it created the user. A mismatch refuses and alerts
- **Clients cannot change `email`, `phone` or the hash in `auth.users`.** A trigger refuses any
  such change that does not come from the API's own admin call. Locally a client email change
  returned 500 (probably because email is off); do not rely on that. Test that
  `PUT /user {email|phone|password}` with a session changes nothing. The spike's trigger covered
  updates only; B37 proves create and mint with the real trigger on
- **No credential leaks.** `generate_link` returns `hashed_token`, `email_otp` and `action_link`,
  each a bearer credential until used. The adapter calls `verify` at once, never returns, stores
  or logs them, and keeps them out of error logs. Test with a fake logger
- **Create is idempotent on phone.** Two first logins at once: the loser re-reads the user. A
  crash between the `auth` row and the `identity` row is repaired, and tested
- **Secret key is an exception to the "service key only in named jobs" rule** in
  `standards/security`: it sits in the request path, in one adapter, `sb_secret_` only (never
  the legacy `service_role` JWT), with every mint audited (user id, method, no values) and a
  rotation note in `infra/README.md`. **Second allowed use (B174, approved by Edan on #409, 2026-12-20):**
  the Storage remover in `integrations/storage` (`StorageRemover.remove`, its own port and
  adapter, `sb_secret_` only), given only to the nightly `files.clean_storage` queue job, never
  to request-path code. It deletes only paths under the business's own folder in `exports`,
  `imports`, `job-media` and (since #574) `logos`, and in `receipts` only a deleted receipt's
  photo past 30 days (Edan on #406); the handler drops anything else
- **Third allowed use (B173, approved by Edan on #515, 2026-12-20):** the Storage writer in
  `integrations/storage` (`StorageWriter.put`, its own port and adapter, `sb_secret_` only),
  given only to the `analytics.export_jobs` queue handler, never to request-path code. It saves
  only to the private `exports` bucket, at `<business_id>/<export_id>.xlsx` of a row the
  handler read with no caller; the adapter refuses any other bucket before calling Storage.
  Why a key at all: the queue worker has no person's token to sign an upload with, and the
  publishable key has no insert right on `exports` (Storage RLS is read-only there). Rejected
  option: an insert policy on `exports` and an upload link signed with the requester's token
  when the export is queued (more moving parts, and the link lasts only 2 hours)
- **Fourth allowed use (B318, approved by Edan on #574, 2026-12-21):** the logo reader in
  `integrations/storage` (`LogoReader`, its own port and adapter, `sb_secret_` only), given
  only to the files module, for the `/logo/{token}` route and, since B454, the invoice PDF of the
  `documents.email_invoice` queue handler (below); never to other request-path code. Read-only: it
  signs read links of at most 300 seconds for the private `logos` bucket, for customer emails and
  the receipt page (no signed-in person there). The adapter refuses any other bucket and any write before
  calling Storage. Token rules (sealed, one business's current logo, same 404 for a bad token
  and a missing logo) are in the business-logo spec's acceptance.md. Rejected
  option: an anon read policy on `logos` (the bucket would be readable without the API)
- **Bucket `invoices` for the second and third use (B410, approved by Edan on 2026-12-22, recorded
  on #667):** the Storage writer may also save invoice PDFs, and the Storage remover may also delete
  them. Nothing else changes: no new adapter, no read with the key, no other bucket. The writer goes
  only to queue handlers (`analytics.export_jobs`, `documents.email_invoice`), never to request-path
  code, and saves to `<business_id>/<invoice_id>.pdf` of a row the handler read with no caller. The
  remover deletes there only the PDF of an invoice whose customer was erased, at exactly that path.
  People read a PDF with a link signed with their own token, checked by Storage RLS
- **Invoice PDF for the fourth use (B454, approved by Edan on 2026-12-22, recorded on #714):** the
  logo reader may also be used while the documents module's `documents.email_invoice` queue handler
  makes the invoice PDF. This is the only use next to the `/logo/{token}` route; no other queue or
  request-path code gets it. No new key: read-only, `logos` only, one of the
  business's own logos. `LogoReader.read` signs a 60-second link with the key and gets the file's bytes from
  that link without it, at most 2 MB. Which logo: the one the email was asked with, also when it was replaced
  since (Edan on 2026-12-26, #795), never one the owner removed (`files.logo_for_invoice`). The public
  logo link still answers the current logo only. With no logo, or when it can't be read, the PDF shows
  the business name
- **A key of its own for the fifth use (B419, approved by Edan on 2026-12-23, recorded on #743):**
  `backup-files` reads Storage with `backup-storage-key`, our own random key in the header
  `x-backup-key`, next to the publishable key. A Storage rule for `anon` (`backup_read`) checks the
  bucket by name and, once per query, the key's hash. Whoever has it can download any business's job photos, receipts, logos and invoices when they
  know the file's path, and can't change, delete or list anything. Only the jobs `backup-files` and
  `backup-login` may read it. Until `backup.read_only_storage` is `true` in an environment, the job there
  keeps the secret key; after that no backup job holds it. Rejected: a second secret key, S3 keys, a
  signed token or a robot user (all can do more, see the spec's `shape.md`)
- Same answer and same work for known and unknown phone, email or username (B37, B42)
- Hosted project: Auth signup off, anonymous off, phone and email providers off; a smoke test
  that `/signup` and `/otp` with the publishable key answer provider-disabled. The dev project
  holds no real data while its phone provider is still on

## Consequences

- B11's screens call Supabase phone OTP from the app today. They must move to API routes (B42
  adds them; contract first, ADR 0012). Until then the dev project keeps its phone provider on
  with fake numbers only, as today
- B42 adds the `SessionMinter` port and its fake (`integrations/auth-session`); B37 reuses it.
  The placeholder email of each user is kept in `identity.login_emails`; mint refuses any other
- Limits seen locally: 60 mints in a row from one IP had no 429. Hosted limits (token
  verifications per IP; all API traffic shares one IP) must be checked and raised if needed on
  the first hosted project (B31), together with: hosted accepts the secret key on
  `/auth/v1/admin/*` with the email provider off, a short link expiry, and that the real
  `follow_auth_phone` trigger keeps `identity.users` right with the placeholder email (not
  exercised in the spike)
- A session made this way has `amr` `otp` for both password and code logins; if the app must
  tell them apart, the API records the method in the audit log
