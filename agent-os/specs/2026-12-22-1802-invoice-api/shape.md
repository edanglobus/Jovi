# Shape: invoice API (B335, light F16)

## Scope

Backlog B335. Product spec F16 (light in V0), roadmap V0 "Release basics" ("invoice with number
and PDF, paid marked by hand"). Edan's choices (2026-12-22): tax in basis points, a number per
business, the sent copy is frozen (a fix is a new version), paid is marked by hand, no card.
Designs `design/v4/v0-release/phone-invoice.png`, `web-invoice.png`. Screens are B336; "unpaid" in
the jobs table is B373. Follows B332 (`../2026-12-22-1400-estimates`) line by line.

**Two slices.** B332 alone was about 1,540 changed production lines; an invoice with PDF and email
is well above the 1,500 limit for one reviewable PR.

- **Slice 1 (this PR)**: model, number, versions, freeze, paid by hand, routes, erase
- **Slice 2 (follow-up PR, designed below)**: PDF in Storage, invoice email, resend, download, and
  the receipt rule. B336 needs both slices

**Until slice 2 a send emails nothing**: `sendInvoice` freezes the invoice, writes `InvoiceSent` and
answers `sent`, but the customer gets no email. So no screen in `apps/web` or `apps/mobile` may offer
it yet (none does); B336 waits for slice 2.

## Where it lives

New module `apps/api/src/modules/documents` and schema `documents`, as `architecture.md` planned.
`modules/jobs` is not touched: the database asks jobs through one new door function,
`jobs.invoice_job`, added by this migration (no jobs function is replaced).

## Model

- One invoice per job (one `number`), many versions. A version is a row of `documents.invoices`;
  its lines are rows of `documents.invoice_lines`. Number: per business from 1001, the same on
  every version, its own counter (not the job's or the estimate's number)
- Status: `draft`, `sent` (screens say "Unpaid"), `paid`, `replaced`
- `create`: a draft, on any job not canceled or deleted, open or done. Lines left out are copied:
  1. the job's approved estimate (lines and tax; `estimateNumber` keeps "Made from estimate E-1007").
     On a done job only when its total equals the amount charged: the invoice must equal the charge
  2. else one line: the job type's name x 1 at the job's amount (done) or quoted price, tax 0
  3. else (no price yet) no lines
- `send` freezes: lines, tax, note, totals, and a snapshot of the business (name, phone, postal
  address), bill to (customer name, job address) and the address sent to. Later changes to the
  business or customer never change a sent invoice. A draft shows the live details
- `revise`: from the newest version when it is `sent`; a new draft, `version + 1`, lines copied.
  Sending it turns the version before it into `replaced`
- `pay`: `sent -> paid` with `paidAt`, `paidBy` and the payment method. Once a version is paid, no
  version can be edited, sent, revised or paid (`invoice_paid`). `getJobInvoice` answers the paid
  version when there is one (an unfinished draft fix never hides it), else the newest
- `send` takes an optional `paymentMethod`: a customer who already paid at the close must not get a
  bill that says money is due, so the invoice goes out `paid` in the same step
- Money: as B332. Line total = quantity x unit; tax = `(subtotal x bp + 5000) / 10000`; total =
  subtotal + tax; bigint cents worked out in the one saving function and stored

## Marking paid never touches the money

The ledger is append-only and its split is written once, at the close, from the job's amount.
`payInvoice` writes only the invoice row: no `ledger` row, no balance, split, parts, job amount or
`jobs.payment_method` change, no card charge. An invoice total may differ from the closed amount
(tax, a fix); the owner corrects the job with `correctAmount` when the split must change.

## Contract (written first: `packages/shared/src/contract/invoices.ts`)

Tag `documents`, access `job.close` (as estimates: the owner any job, a tech only their own, live in
the definer function; else 404). `invoiceRoutes` is exported from `@jovi/shared`; `test-writer`
spreads it into `apiRoutes` and runs `pnpm contract`. All POSTs are idempotent.

| id              | method, path                           | answer          | route errors                                                                                                              |
| --------------- | -------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `createInvoice` | POST `/v1/jobs/{jobId}/invoices`       | 201 `{invoice}` | 404, 409 job_canceled, 409 invoice_exists, 422 total_too_large                                                            |
| `getJobInvoice` | GET `/v1/jobs/{jobId}/invoice`         | 200 `{invoice}` | 404 (also: no invoice yet)                                                                                                |
| `getInvoice`    | GET `/v1/invoices/{invoiceId}`         | 200 `{invoice}` | 404                                                                                                                       |
| `editInvoice`   | PATCH `/v1/invoices/{invoiceId}`       | 200 `{invoice}` | 404, 409 job_canceled, 409 invoice_frozen, 409 invoice_paid, 422 total_too_large                                          |
| `sendInvoice`   | POST `/v1/invoices/{invoiceId}/send`   | 200 `{invoice}` | 404, 409 job_canceled, 409 invoice_frozen, 409 invoice_paid, 422 no_lines, 422 no_customer_email, 422 no_business_address |
| `reviseInvoice` | POST `/v1/invoices/{invoiceId}/revise` | 201 `{invoice}` | 404, 409 job_canceled, 409 invoice_draft, 409 invoice_paid, 409 not_newest                                                |
| `payInvoice`    | POST `/v1/invoices/{invoiceId}/pay`    | 200 `{invoice}` | 404, 409 invoice_draft, 409 invoice_replaced, 409 invoice_paid                                                            |

- Inputs reuse the estimate schemas and limits (`linesInput`, `taxBasisPoints`, `customerNote`,
  `MAX_QUOTED_PRICE_CENTS`). Payment methods are the shared `paymentMethods`; the design's "other" is
  Zelle or Venmo there, so one list serves job and invoice
- Check order: not_found, job_canceled, invoice_frozen, invoice_paid, then 422s in the table's order.
  `editInvoice` and `sendInvoice` on a paid version itself answer `invoice_frozen`. `payInvoice` and
  `reviseInvoice` check `invoice_paid` first: paying a version 2 draft when version 1 is paid answers
  `invoice_paid`, not `invoice_draft`
- `createInvoice` with `lines: []` is a choice, not "left out": an empty draft, nothing is copied
- A repeat with the same Idempotency-Key runs nothing and reads the invoice again as the caller
  (`documents.invoice`), so it answers the invoice as it is now. A tech past the contact hours or off
  the job never gets the old `billTo` and `note` back
- A tech never sees `sentTo` (null without `job.view_all`, B124). `billTo` and `note` are null for a
  tech once their job closed more than `TECH_CONTACT_HOURS` ago

## Database (`supabase/migrations/<ts>_invoices.sql`, after the newest on pre-develop and open PRs)

- Schema `documents` with the usual grants (as `support`). `documents.invoices`: id (uuid v7),
  business_id, job_id, number, version, previous_version_id, status, estimate_number,
  tax_basis_points, note, subtotal_cents, tax_cents, total_cents, business_name, business_phone,
  business_address jsonb, customer_name, job_address, sent_to, created_by, created_at, updated_at,
  sent_at, paid_at, paid_by, payment_method, deleted_at. Unique `(business_id, job_id, version)` and
  `(business_id, number, version)`; the money, version and status checks of `jobs.estimates`; sent_at
  and business_name set exactly when not draft; paid_at, paid_by and payment_method set exactly when
  paid
- `documents.invoice_lines`: as `jobs.estimate_lines` (no `deleted_at`, same reason)
- Doors used: new `jobs.invoice_job(business, job, lock)` answers jsonb (status, title, address,
  customer id, price, approved estimate with lines and tax, whether customer details show) through
  `jobs.estimate_job`, so right, own-job rule and the job row lock stay in one place; existing
  `jobs.estimate_lines_subtotal`, `customers.email_of`, `customers.name_of`,
  `identity.business_for_email`, `identity.business_for_receipt`, `jobs.customer_job_ids`
- Definer functions for `jovi_api`, as the caller: `documents.create_invoice`, `job_invoice`,
  `invoice`, `edit_invoice`, `send_invoice`, `revise_invoice`, `pay_invoice`. Every write locks the
  job row first; numbers use a per-business advisory lock
- Partial unique index: one `paid` version per `(business_id, job_id)`
- Frozen triggers on both tables. A draft may only stay `draft` or become `sent` or `paid` (sent with a
  payment method). After the send only these move: `sent -> paid` (with the paid
  fields), `sent -> replaced`, `deleted_at`, and the erase below
- Event `InvoiceSent {invoiceId}` in the outbox, in the send's transaction. No listener in slice 1:
  nothing is emailed, and slice 2 does not send late ones. No `InvoicePaid` event: nobody listens
- RLS on, no policy, no table grant to any role (as estimates). Audit triggers on both; personal in
  `audit.columns` (ADR 0011): note, line text, customer_name, job_address, sent_to, and
  business_name, business_phone, business_address (a sole owner's are a person's)
- Erase: `documents.erase_customer_details(business, customer)`, called by `customers.erase` and
  `customers.re_erase` (both replaced, so a restore erases again): customer_name, job_address, sent_to
  and note become null and line text `erased`. Number, amounts and dates stay: business records.
  After it create, edit, send and revise answer 404 `not_found` (no new code): a second erase returns
  early, so text saved later would stay for good. Reading and marking paid still work

## Slice 2 design (own PR, `tasks.md` 7 to 12)

- **Receipt or invoice, one automatic email per job**: at the close (`JobDone`), a job with a `sent`
  or `paid` invoice gets no receipt email; `messaging.receipt_email` answers skipped, reason
  `invoiced`, through a door `documents.invoice_sent(business, job)`. With no invoice the receipt goes as
  today. An invoice a person sends after the receipt went out does go: they asked for it, and it is
  the formal copy. It ships with the email, never before it, or the customer would get neither
- **Email**: the `InvoiceSent` listener in the business's name through messaging's
  `composeCustomerEmail`, new kind `invoice`: postal footer and unsubscribe link, and like the receipt
  it still goes to an unsubscribed address (a bill, not marketing). To `sent_to`, PDF attached (the
  email port gains attachments), key `invoice-<invoiceId>`. A failed send retries as the receipt does.
  Resend: `POST /v1/invoices/{invoiceId}/resend`, idempotent, rate limited, newest sent or paid version
- **PDF**: `pdfkit` 0.21 (MIT, released 2026-11-20, pure JS, no browser), checked on npm 2026-12-22.
  `pdf-lib` was dropped: no release since 2022. Behind a port `integrations/pdf` with a fake. Built from
  the frozen row only, with `CreationDate` and `ModDate` = `sent_at`: two builds in a spike gave the
  same bytes. An embedded Inter font, as the built-in fonts only write Latin-1 names. Logo as in the
  email. Marking paid later does not rebuild it
- **Storage**: private bucket `invoices`, path `<business_id>/<invoice_id>.pdf`, written only by the
  listener. `GET /v1/invoices/{invoiceId}/pdf` answers a 60 s signed link made with the caller's own
  token. Storage RLS asks `documents.may_read_invoice`: `job.close`, a tech only their own job and
  only inside `TECH_CONTACT_HOURS` (the file holds the customer's name and address)
- **Erase and retention**: kept as long as the invoice row (a business record, no age limit). After a
  customer erase `files.stale_files` answers the PDFs, and the nightly cleanup removes them
- **Needs Edan before slice 2** (secret key, ADR 0015): the Storage writer may today write only to
  `exports`, and the remover clean only its listed buckets. Slice 2 adds `invoices` to both

## Decisions (autopilot, small and reversible)

- No new permission key: `job.close` covers it, so a tech can invoice and mark paid on their own job
- `send` needs the customer's email and the business's postal address (CAN-SPAM: with none, slice 2
  would silently send nothing)
- Marking paid stays allowed on a job canceled after the send (a call-out fee can still be paid)
- Lines or a tax the person gives are their choice, also on a done job: only what the API copies must
  equal the amount charged
- Invoices are sent by hand; no automatic invoice at the close (F16). The receipt at the close stays
- "Opened by customer" in the web design's history: cut, it needs open tracking
- "Due on receipt" is fixed text for the screens and PDF; no due date is stored
