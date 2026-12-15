# Shape: email footer, one-click unsubscribe, suppression list (B125)

## Scope

Backlog B125, ADR 0020 point 4, product spec F6 ("with an unsubscribe link and the business
address") and Security ("email unsubscribe and business address on customer emails
(CAN-SPAM)"). The base every customer email item uses (receipt B126, review request B127, on
the way B128):

1. **Footer**: one messaging function turns a customer email (to, subject, text, html, kind)
   into an `EmailMessage` in the business's name with the business name and postal address and
   an unsubscribe link in the footer, and the one-click headers (B123 port)
2. **Unsubscribe link**: an opaque signed token, no login. The link opens a tiny page the API
   renders (no app screen); its button, or the mail app's one-click POST (RFC 8058), unsubscribes
3. **Suppression list**: per business. A review request to a listed address is skipped; a
   receipt still goes (ADR 0020 point 4)

Nothing sends an email yet: B126 is the first caller. No Resend account (B129): the fake stays.

## Pages (not JSON, outside `/v1`)

| Method | Path                         | Contract             | Does                                        |
| ------ | ---------------------------- | -------------------- | ------------------------------------------- |
| GET    | `/email/unsubscribe/{token}` | `showUnsubscribe`    | Page: business name, one Unsubscribe button |
| POST   | `/email/unsubscribe/{token}` | `confirmUnsubscribe` | Adds the address to the list, "done" page   |

- New contract kind `PageRoute` (`packages/shared/src/contract/page.ts`): id, method, path, tag,
  summary, params. Pages answer HTML, so they are not in `apiRoutes` or `openapi.yaml`. A
  `pageRoutes` list (spread of `messagingPages`) is added with the red tests; the app route test
  then compares served routes with `apiRoutes` + `pageRoutes`, and `contractProblems`-style
  checks keep pages outside `/v1` and `/auth` with kebab-case paths
- The GET never changes anything: mail scanners and link previews open links. One click on the
  page's button (a form POST to the same path) unsubscribes. Mail apps that read
  `List-Unsubscribe-Post` POST the same path directly (body `List-Unsubscribe=One-Click`)
- POST takes any small body (at most `MAX_PAGE_BODY_BYTES`, 1 KiB; more is 413) and ignores it.
  Same POST again: same "done" page, one row (idempotent by the table key)
- Bad token (wrong shape, not readable with our key, changed, or a business that is gone): 404
  page "This link does not work", same page for each case, nothing saved
- Database down: 503 page "Try again in a minute", nothing saved
- Every page answer: `Content-Type: text/html; charset=utf-8`, `Cache-Control: no-store`,
  `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, `Content-Security-Policy:
  default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'`.
  The business name is HTML-escaped. English text (US pilot), kept in one file of the module
- Logs show the route pattern only (`/email/unsubscribe/:token`, as today), never the token
- No rate limit: a bad token costs one decrypt and no database call; a good one is idempotent
- Mounted from the messaging door (`mountMessagingPages`) in `app.ts`, outside `/v1` auth

## Token

`v1.<base64url(iv 12 bytes | ciphertext | GCM tag 16 bytes)>`, AES-256-GCM of the JSON
`{"b": businessId, "e": email}`, key `sha256("jovi-email-link-v1:" + EMAIL_LINK_SECRET)`. The
email is encrypted, never readable in the link, a forwarded mail or browser history; the GCM tag
signs it, so a changed token fails. No expiry: CAN-SPAM wants the link to keep working, and
old mails stay in inboxes. `v1.` leaves room for a key change later.

`adapters/crypto/unsubscribe-token.ts` in messaging: `makeUnsubscribeToken(secret, business,
email)` and `readUnsubscribeToken(secret, token)` (answers `{ businessId, email }` or null,
never throws on bad input).

## Config (fail fast, same names everywhere, `.env.example`, Terraform)

| Name                | Schema                                   | Local (`.env.example`) | Deployed              |
| ------------------- | ---------------------------------------- | ---------------------- | --------------------- |
| `EMAIL_LINK_SECRET` | optional, at least 32 characters         | `local-only-...` value | Secret Manager (B129) |
| `PUBLIC_API_URL`    | optional https base URL, no trailing `/` | empty                  | Terraform env (B129)  |

With `EMAIL_PROVIDER=resend` both are required (same `superRefine` as the key and sender).
With the fake and none set: a random key per process (never a fixed string in code: it would
be a known live key on a deployed env still on the fake) and `https://api.jovi.invalid` (reserved name;
the fake sends nothing, and the port's `checkMessage` wants https). Never logged, never in
errors; `configSummary` shows only whether each is set.

## Footer (messaging `application/customer-email.ts`)

`prepareCustomerEmail({ businessId, to, kind, subject, text, html?, idempotencyKey? })`, kind
`receipt` or `review_request`, answers one of:

- `{ outcome: "ready", message: EmailMessage }`: `senderName` = business name, `to`,
  `subject`, `idempotencyKey`, `unsubscribeUrl` = `PUBLIC_API_URL/email/unsubscribe/<token>`,
  `text` + footer, `html` + footer when html was given (values HTML-escaped). Footer:

  ```
  --
  <Business name>
  <street>[, <unit>]
  <city>, <region> <postalCode>
  <country>
  You get this email because you gave your email to <Business name>.
  Unsubscribe: <url>
  ```

- `{ outcome: "skipped", reason: "suppressed" }`: kind `review_request` and the address is on
  the business's list. A `receipt` is never skipped for this (ADR 0020 point 4)
- `{ outcome: "skipped", reason: "no_address" }`: the business has no postal address. CAN-SPAM
  needs it in every customer email, so we never send without it (ADR 0020 point 4)
- `{ outcome: "skipped", reason: "not_found" }`: the business was removed after the permission
  check. A caller without `customer.view` in a live business is refused (403), never told which

No `replyTo`: the business has no email field yet (ADR 0020 says "if set").
The address is matched lower case and trimmed (B124 saves it that way).

## Database (`supabase/migrations/20261215201500_email_suppressions.sql`)

- `messaging.email_suppressions`: `id uuid` primary key (the audit trigger keys rows by a uuid
  id), `business_id uuid not null references identity.businesses`, `email_hash bytea not null`
  (32 bytes, check), `created_at timestamptz not null default now()`, unique
  `(business_id, email_hash)`. RLS on; select policy for members with
  `customer.view` (`my_business_ids_with`); no insert, update or delete grant or policy: writes go
  through the function below, rows are never changed or deleted. `audit` trigger like the other
  business tables; `audit.columns` marks `email_hash` personal
- `messaging.email_hash(email text) returns bytea`: immutable, `sha256` of `lower(btrim(email))`.
  The list keeps the hash, not the address: erasing a customer (B59, CCPA) clears the address
  and the unsubscribe still holds. A plain sha256 of an address can be found by hashing guesses,
  so the hash is still personal data (`audit.columns` personal; an HMAC is a possible later step)
- `identity.business_for_email(business)`: door of identity, definer, granted to no one (called by
  messaging functions). `{name, address}` of a live business, or null
- `messaging.email_context(business, email)`: definer, granted to `jovi_api`. The caller is
  checked first: `platform.can(business, 'customer.view')` (live business, like the read policy),
  else `insufficient_privilege`, so a removed or foreign business id looks the same. Answers
  `{outcome: found, name, address, suppressed}` or `{outcome: not_found}`
- `messaging.unsubscribe_target(business)`: definer, `jovi_api`, no caller needed (page, run with
  `asSystem`). Business name of a live business, or `{outcome: not_found}`
- `messaging.unsubscribe_email(business, email)`: definer, `jovi_api`, no caller needed. Inserts
  `(business, email_hash(email))` on conflict do nothing. `{outcome: unsubscribed, name}` or
  `{outcome: not_found}`. The API only calls it after the token checked out

## Decisions (autopilot, small and reversible)

- GET shows, POST changes (scanners); the page button is the "one click"
- Token encrypted, not only signed: no address in any URL (input-and-data standard)
- Hash in the list, not the address: unsubscribes survive customer erase
- No address on the business means no customer email (fail closed)
- Pages are a second, small contract list, not JSON routes in `openapi.yaml`

## Out of scope

- See `acceptance.md`
