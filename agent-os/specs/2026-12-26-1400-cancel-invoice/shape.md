# Shape: an owner cancels an invoice (B591, light F16)

Edan on #887, 2026-12-26: "yes, an owner can delete an invoice". Backlog B591: a draft is deleted, a sent one
becomes Canceled, leaves Unpaid and stays in the records, never erased. Builds on
`2026-12-22-1802-invoice-api` (B335), `2026-12-23-0002-undo-invoice-paid` (B421) and
`2026-12-24-0600-invoice-seen-version` (B570).

## What the owner can do

| The version | What the press does                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| Draft       | **Delete draft**: gone from every screen. The draft of a new version goes alone, the sent one still stands |
| Unpaid      | **Cancel invoice**: Canceled. Number, lines, total, day, address and PDF stay                              |
| Paid        | Refused, `invoice_paid`: Undo paid first (B421), then cancel                                               |
| Replaced    | Refused, `invoice_replaced`                                                                                |
| Canceled    | Refused, `invoice_canceled`                                                                                |

- An unpaid version with a newer draft: `not_newest`. Delete the draft first, so nobody's typed work goes unseen
- Works on an open, done or canceled job, and for an erased customer: it saves no text
- **Moves no money**: no ledger row, split, balance, job amount, tax or payment method changes. A done job the
  customer paid for keeps all its money when its invoice is canceled
- **A new invoice after it: yes**, with the next number and version 1, by Create invoice as for a job with none
  (not on a canceled job). Numbers are never used twice, a deleted draft's neither

## Contract (`packages/shared/src/contract/invoices.ts`, written)

| id              | method, path                           | access                          | answer                    |
| --------------- | -------------------------------------- | ------------------------------- | ------------------------- |
| `cancelInvoice` | POST `/v1/invoices/{invoiceId}/cancel` | `job.change_amount_after_close` | 200 `{invoice}` or `null` |

- Body `{businessId, updatedAt}`. `updatedAt` is required: a new route has no old callers. It stops a press on
  Delete from canceling a draft that someone sent meanwhile
- `null`: the draft is deleted. Idempotent through `onceAsCaller`
- **Order**: 404 `not_found`, 403, then 409 `invoice_canceled`, `invoice_paid`, `invoice_replaced`, `invoice_changed`,
  `not_newest`. `invoice_paid` is about this version: a draft over a paid version can be deleted
- `payInvoice`, `resendInvoice` and `reviseInvoice` gain 409 `invoice_canceled`, before their other 409s but for
  `job_canceled` (revise). `editInvoice` and `sendInvoice` keep `invoice_frozen`, `undoInvoicePaid` keeps `invoice_not_paid`
- Exported, not yet in `invoiceRoutes`, and `alreadyCanceled` is not yet on the three older routes: `test-writer`
  adds both and runs `pnpm contract`

### New answer fields, no new status

A new value in an answer's enum breaks every older app (`http-contract.md`, Versions). So the database has the
status `canceled` and the API answers it as `status: "replaced"` with `canceledAt` set. An older phone says "Replaced" and
offers only the PDF; the page still opens. New code reads `canceledAt` first, through one shared helper.

- `canceledAt`: null when not canceled. `canceledInvoices`: `[{id, number}]`, the job's other canceled invoices, highest
  number first, so a canceled one can be opened after a new one is made. Both optional for an older API
- `getJobInvoice`: the paid version, else the highest number's newest version. So a canceled one shows until a new
  one is made

## Repeats, two people, no network

- **Lost answer, same key**: the invoice as it is now, or `null` for the deleted draft. The read of a repeat,
  `documents.canceled_invoice`, checks both rights again (as `undone_invoice`)
- **New key after it worked**: 409 `invoice_canceled`, or 404 for a deleted draft. The page reads again
- Every write waits on the job's row lock, so the first one wins:

| First                           | Then                        | Second answers     |
| ------------------------------- | --------------------------- | ------------------ |
| Edit, or send, of the draft     | delete with the old time    | `invoice_changed`  |
| Mark paid (also a send as paid) | cancel                      | `invoice_paid`     |
| New version made                | cancel of the sent one      | `not_newest`       |
| Cancel                          | pay, resend, revise, cancel | `invoice_canceled` |
| Delete                          | edit, send, delete          | 404 `not_found`    |
| Create                          | create                      | `invoice_exists`   |

- **Trap**: a draft was never deleted before. `edit_invoice`, `send_invoice`, `revise_invoice`, `pay_invoice`,
  `resend_invoice` and `undo_invoice_paid` read the row again under the lock but don't check that it is still there; with a null row
  they fall through or answer another code. Each must answer `not_found`
- A resend, or an email swapped in the background (B693), moves `updatedAt` of a sent invoice: the press answers
  `invoice_changed` once, and works after the new read
- No offline saving: the button is off without a network, as every invoice action

## Email and notices

- The customer is not told. The check says so
- **An email still in the queue, or held by the daily limit (B525), is not sent**: `invoice_to_email` answers `replaced` true and
  `canceled` true, read at the start and right before the send. The PDF is still saved for the records. The log says
  `canceled`
- Canceled while the provider has the email: it went out. Nothing more is sent
- **An email that fails after the cancel** marks nothing and gives no notice. `emailFailedAt` and `emailWaitsUntil`
  are null on a canceled one, so no failed or waiting banner. A notice given before stays in the list and opens
  the job, as notices are history
- **Receipt**: a canceled invoice does not count as the customer's paper. `invoice_emailed` already takes only
  `sent` and `paid`, so a receipt can go out at the close, or by Send receipt. A cancel sends none by itself

## PDF

`getInvoicePdf` gives a canceled invoice's PDF as it was sent, not stamped: it is what the customer has. The page says
Canceled. An erase of the customer still clears its details and its PDF, as for every invoice ("never erased" is
about this action). A deleted draft had no PDF.

## Lists and reports

All read `documents.unpaid_invoices`, which takes only `sent`: Unpaid and its total, the Unpaid mark in lists and search,
Today, Jobs to settle and Insights "money to act on" drop it with no change. Revenue, tax and returning
customers come from closed jobs, never from invoices: they stay the same. The customer's page lists jobs, not
invoices.

## Database (versions `2026122718xxxx`; one file each, `standards/database/migrations.md`)

1. Indexes: unique `(business_id, number, version) where deleted_at is null`; plain `(business_id, job_id)`; plain
   `(business_id, number)` (the next number counts deleted rows too)
2. Main:
   - Drop the constraints `invoices_job_version` (a new invoice starts again at version 1) and `invoices_number_version` (a
     deleted version 2's number is used again, so version 3 never follows 1). Nothing names them; the running API
     can't make such rows. **The PR says so** (rule on `drop`)
   - `status` check gains `canceled`: the old one dropped, the new one named and `not valid`
   - `canceled_at timestamptz`, `canceled_by uuid` to `identity.users`: set together and only on `canceled`. Not personal in
     `audit.columns`. Checks and foreign key `not valid`
   - `keep_invoice_frozen`: `sent -> canceled` may change `status`, `canceled_at` and `canceled_by`. Nothing leaves `canceled`.
     Only a draft can get `deleted_at`: no erase or business close sets it on an invoice
   - New `documents.cancel_invoice(business, invoice_id, seen_at)`: `jobs.invoice_job` with the lock, then
     `job.change_amount_after_close` live (42501), as `undo_invoice_paid`. A draft gets `deleted_at`, not a real delete
     (`audit-and-delete.md`). `seen_at` null is refused. New `documents.canceled_invoice(business, invoice_id)`, no lock, finds a deleted row too
   - `create_invoice`: "exists" is a `draft`, `sent` or `paid` row not deleted. A canceled invoice's older versions are
     `replaced` and don't count
   - `job_invoice`: order by paid, number, version. `revise_invoice`: "newer" is the same number and not deleted
   - `invoice_answer`: the two new fields, the status as above, no email marks. `invoice_to_email`: `canceled`
   - The six functions of the trap. Start each from its newest body (grep the last migration that has it)
3. Index `(canceled_by)`
4. Validate the checks and the foreign key
5. Backstop: unique `(business_id, job_id) where status = 'draft' and deleted_at is null`, rows counted first

`erase_customer_details` has no filter on `deleted_at`, so it clears deleted drafts and canceled ones too: keep it so.

Who and when: the audit trigger keeps before, after and the person for both a cancel and a delete.

## Screens

No design draws Cancel, Delete or Canceled on an invoice (`design/v4/v0-release/phone-invoice.png`, `web-invoice.png`). No new screen
is needed: Undo paid (B336), also not in the drawing, set the pattern.

**Web, in this PR** (`apps/web/src/features/invoices`), only parts that exist:

- Secondary small button: Cancel invoice in the Payment card, where Undo paid sits; Delete draft under the draft's Options. The
  header stays as drawn
- `InvoiceCheckDialog`, with its own words: the dialog's usual "Cancel" button would mean two things here. "Keep invoice" or
  "Keep draft", and a `destructive` "Cancel invoice" or "Delete draft"
- `Badge` neutral "Canceled" on the page and in the job drawer's card; Payment: "Canceled. Nothing is owed."; History: "Canceled"
  with its time
- A canceled invoice offers Download PDF and Create invoice (when `whyNoInvoice` is null and it is the job's
  current one). History has a button per `canceledInvoices`, and one back to the current invoice
- `withAnswer` compares number, then version: a new invoice's version 1 is newer than a canceled version 2

**Phone, only what it must say**: "Canceled" on the page and card, and the line for `invoice_canceled`. The
actions are left (below).

## Decisions (autopilot default, small and reversible)

- The right is `job.change_amount_after_close`, as Undo paid: an owner's, not a tech's. No new key
- A paid invoice is not canceled in one press, so a paid mark never disappears unseen
- No reason is asked, no way back from Canceled: make a new invoice
- Canceling a job does not cancel its invoice; the owner does it on the invoice

## Left (for backlog rows)

- Phone: Cancel invoice, Delete draft, Create invoice after a cancel, and opening `canceledInvoices` (rows and the
  dialog exist; about 80 KB of the bundle limit is free)
