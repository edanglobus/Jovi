# Shape: Business logo (B148)

## Scope

The owner adds, replaces or removes the business logo in Business details (web). It is kept in a
private Storage bucket per business and shown on the receipt page and at the top of customer
emails (receipt, on the way, review request). No logo: the initials stay, as today.

Sources: issue #171 (coordinator default, agreed by Edan: "Logo: a separate item after B67's
bucket pattern: row B148"), backlog B148, designs approved 2026-12-21:
`design/mobile/new-business-logo-settle-up-day-and-close-photo` (B148 rows: receipt page with
logo `268:9125`, receipt email with logo `268:9192`: "Receipt, on-the-way and review emails show
the same logo at the top, next to the business name"; "No logo yet: the initials stay") and
`design/web/new-business-logo-settle-up-day-and-close-photo-web` (Logo card `269:13036`, logo
added `269:13232`, too big or wrong type `269:13447`: "PNG or JPG up to 2 MB, kept in a private
bucket per business"; "Checked in the browser and again by the API. Over 2 MB or not PNG/JPG: the
drop zone turns red and the old logo stays"). Builds on B170 (storage base: buckets, signed
links with the caller's token, Storage RLS on a pending row), B126 (receipt page `/r/{token}`,
sealed tokens), B125 (customer email footer), B128 and B127 (on-the-way, review emails), B195
(Business details drawer, Settle-up day card).

## Flow

```
Web drawer: pick file -> browser checks type and size (no request when wrong)
  -> POST /v1/businesses/{b}/logo {id, fileName, mimeType, sizeBytes}
     -> files.start_logo (pending row, committed) -> signed upload link (owner's token)
  -> browser PUTs the bytes to Storage (logos/<business_id>/<logo_id>; Storage RLS and the
     bucket's 2 MB, PNG/JPEG limits refuse the rest)
  -> POST /v1/businesses/{b}/logo/{id}/finish -> files.finish_logo: reads storage.objects size
     and type, marks it ready, the old ready logo becomes replaced (one ready logo per business)

Customer email / receipt page -> messaging SQL answers carry logoId (files door
  files.current_logo) -> files module door logoUrl(businessId, logoId) -> PUBLIC_API_URL/logo/<token>
GET /logo/{token} (no login) -> read token (business, logo) -> still the current logo?
  -> LogoReader signs a 300 s read link -> 302 to it
```

## Contract (written first, `packages/shared/src/contract/files.ts`, exported from `@jovi/shared`)

Written in the spec commit, **not yet** in `fileRoutes` or a pages list (the drift test refuses
a route the app does not serve): `test-writer` adds them to the lists, runs `pnpm contract` and
stages `apps/api/openapi.yaml` with the red tests.

| Method | Path                                               | Id                   | Access            | Answer                    |
| ------ | -------------------------------------------------- | -------------------- | ----------------- | ------------------------- |
| GET    | `/v1/businesses/{businessId}/logo`                 | `getBusinessLogo`    | `business.manage` | 200 `{ logo }` or null    |
| POST   | `/v1/businesses/{businessId}/logo`                 | `startBusinessLogo`  | `business.manage` | 201 `{ logoId, upload }`  |
| POST   | `/v1/businesses/{businessId}/logo/{logoId}/finish` | `finishBusinessLogo` | `business.manage` | 200 `{ logo }`            |
| DELETE | `/v1/businesses/{businessId}/logo`                 | `removeBusinessLogo` | `business.manage` | 204, no body              |
| GET    | `/logo/{token}` (page route, no login)             | `showBusinessLogo`   | the token         | 302 to a signed read link |

Errors: get 404 `not_found`, 503 `storage_unavailable`; start 400 `validation_failed` (not PNG or
JPG, over 2 MB), 404, 409 `logo_id_taken`, 429 `rate_limited` (`Retry-After`), 503; finish 404,
409 `file_missing`, 503; remove 404; `/logo/{token}` 404 (bad, changed or other kind of token,
replaced or removed logo, removed business, reader off), 503.

- `businessLogoFile` `{ maxBytes: 2 MB, mimeTypes: image/png, image/jpeg }`; the red step adds
  it to `storageBuckets` as `logos`, with the bucket in the migration (the parity db test reads
  both; add `logos` to its `where id in (...)` list)
- `businessLogoSchema` `{ id, fileName, mimeType, sizeBytes, addedAt, url, expiresAt }`; the link
  lasts `ATTACHMENT_LINK_SECONDS` (300)
- The red step adds `filePages = [showBusinessLogo]` to `pageRoutes` in `routes.ts`
- `getBusinessDetails` and `updateBusinessDetails` do not change: the logo has its own routes, so
  the drawer's Save never carries a file

## Database (`supabase/migrations/<ts>_business_logo.sql`, pgTAP `supabase/tests/business_logo.sql`)

- Bucket `logos`: private, `file_size_limit` 2 MB, `allowed_mime_types` png and jpeg
- Table `files.business_logos`: `id uuid pk`, `business_id` (fk, RLS), `file_name`,
  `mime_type`, `size_bytes`, `status` (`pending`, `ready`, `replaced`, `removed`), `uploaded_by`,
  `created_at`, `ready_at`, `ended_at`. Unique partial index: one `ready` row per business. RLS
  on: select for members holding `business.manage`; no insert, update or delete for anyone
  (definer functions only). Logo set and removed are audited (business, action, no file name)
- Storage RLS on `storage.objects` for bucket `logos`: insert only by the person who started a
  `pending` row at exactly `<business_id>/<logo_id>` and still holds `business.manage`; select
  for holders of `business.manage` of that business. No update or delete policy
- Functions, definer, `jovi_api` only, rights checked live as the caller: `files.start_logo`,
  `files.finish_logo` (reads `storage.objects` size and type; marks the old ready row
  `replaced`), `files.logo_of(business)` (owner GET), `files.remove_logo` (`ready` ->
  `removed`, idempotent). Rate limit as B202: 10 logo starts per caller per hour
  (`platform/rate-limit`); a retry of an id started in the window spends none
- Door `files.current_logo(business) returns uuid`, granted to no one: the ready logo id or null.
  `messaging.receipt_page`, `messaging.receipt_email`, `messaging.on_the_way_email`,
  `messaging.review_request_email` and `messaging.email_context` add `logoId` (drop and recreate,
  same answers plus one key). `files.logo_target(business, logo)` for the page route, run as the
  system: the path when that logo is still the ready one of a live business, else null

## Logo link and its credential (the one open security question)

Customers have no login and the bucket stays private, so an email or the receipt page cannot use
a short link signed with a person's token. Options weighed:

1. **Chosen: a stable API link** `PUBLIC_API_URL/logo/<token>`: sealed token as B125 and B126
   (`v1.` + AES-256-GCM, key from `EMAIL_LINK_SECRET` with its own label, content
   `{k: "logo", b, l}`, stable iv so a retried email is the same). The route checks that `l` is
   still the business's ready logo and answers **302 to a 300 s signed read link**, headers
   `Cache-Control: private, max-age=60`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`.
   Keeps "files only via short signed links" (product spec 8, `security/input-and-data.md`); a
   replaced or removed logo stops at once; nothing secret is saved. A new logo gets a new link
2. Long-lived signed link minted with the owner's token at finish and saved: no new key, but a
   stored bearer link for months, against the short-link rule. Not chosen
3. Inline (data URI or CID attachment): Gmail drops data URIs; CID needs the API to read the
   bytes (the same credential question) and grows every email. Not chosen
4. Public bucket: against the backlog row and the design ("private bucket"). Not chosen

The route has no person's token to sign with. Signing needs either a **fourth secret key use**
(ADR 0015: a `LogoReader` port in `integrations/storage`, `sb_secret_` only, read-sign only, the
adapter refuses any bucket but `logos`, given only to the `/logo/{token}` route), or a Storage
RLS select policy on `logos` for the anon role limited to ready logos (signed with the
publishable key). Every secret key use so far was approved by Edan (#409, #515), so this is a
**needs-edan** question. Until he answers:

- Built now with the `LogoReader` port and its fake (tests), plus an `off` reader that `app.ts`
  wires: with `off`, `logoUrl` answers null, emails and the receipt page show initials, and
  `/logo/{token}` answers 404. Owners can still add, replace and remove logos
- Out of scope: the real reader adapter and switching it on (one adapter, its config, the
  ADR 0015 line), done after Edan picks

## Receipt page and emails (messaging)

- Receipt page (200 and 410 answers): with a logo link, `<img class="logo" src="<link>" alt=""
width="48" height="48">` replaces the initials badge; the name stays next to it. CSP adds
  `img-src` with the API origin and the Storage origin (the redirect target) only; still no
  script
- Emails: the html part starts with the same `<img>` (48 px, `alt=""`) and the business name in
  one row; the text part is unchanged. No logo or reader `off`: html exactly as today
- Logs never carry the logo link, its token or the signed link

## Web (`apps/web/src/features/settings`)

- Card order in the drawer (design `269:13447`): Business, **Logo**, Settle-up day, Google
- Logo card: title "Logo", body "Shown on receipts and customer emails". No logo: dashed drop
  zone, "Upload your logo", "PNG or JPG, up to 2 MB. Square works best." (click or drop). With a
  logo: the image (read link from `getBusinessLogo`), file name, size ("84 KB"), Replace, Remove
- Logo actions apply at once, not on Save (Save keeps sending only changed text fields; Cancel
  does not undo an upload). Remove asks no question: adding a logo again is one click
- Browser check before any request: type `image/png` or `image/jpeg` and at most 2 MB. Too big:
  "<name> is 6.4 MB. Pick a PNG or JPG under 2 MB." Wrong type: "<name> is not a PNG or JPG.
  Pick a PNG or JPG under 2 MB." Drop zone red, the old logo stays. An API 400 shows the same
  state; other failures "The logo did not upload. Try again." While uploading, "Uploading..."
  and Replace and Remove are off
- One hook `use-business-logo.ts` (load, upload = start, PUT, finish, remove); the card is thin;
  the rule comes from `businessLogoFile`; text through `t()`; sizes in KB, or MB with one
  decimal; the PUT goes to the signed link (CSP already allows the Supabase origin)

## Decisions (autopilot, small and reversible)

- Logo rows live in the **files module** (Storage rows, links, rights), not on
  `identity.businesses`; identity and its routes stay as they are. Messaging reads the logo id
  through the `files.current_logo` door and gets the link from the files module's `index.ts`
- One `ready` logo per business; replacing keeps the old row `replaced` (its link answers 404)
- File names are shown only in the drawer, never in emails, the page, logs or the audit log
- No resizing or cropping: 2 MB at most, shown at 48 px; "Square works best" says the rest
- Deleting replaced and removed logo files from Storage is left out: the nightly cleanup's
  secret key (ADR 0015, second use) names its buckets, so adding `logos` goes with the
  needs-edan question. Those files are never served again

## Touches

`packages/shared/src/contract/files.ts`, `apps/api/src/modules/files`,
`apps/api/src/modules/messaging` (receipt page, receipt, on-the-way and review emails),
`apps/api/src/integrations/storage` (`LogoReader` port, fake, `off`), `apps/api/src/app.ts`,
`apps/web/src/features/settings`, `apps/web/src/i18n`, `supabase/migrations`, `supabase/tests`;
tables `files.business_logos` (new), `storage.buckets` (row `logos`), `storage.objects`
(policies for `logos`); functions `messaging.receipt_page`, `messaging.receipt_email`,
`messaging.on_the_way_email`, `messaging.review_request_email`, `messaging.email_context`.

## Out of scope

See `acceptance.md`.
