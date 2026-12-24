# Shape: editing and sending an invoice check what the person saw (B570)

## Scope

Backlog B570, from the review of #859. Parent specs: `2026-12-22-1802-invoice-api` (B335),
`2026-12-23-2230-web-create-invoice` (B562) and `2026-12-23-0320-estimate-changed-check` (B486), whose
shape this copies. The web page reads the draft again right before a save or a send, but another
save can land between that read and the write: it is then lost, or sent to the customer unseen.
The API has to check, under the lock; then the web needs no read right before a write.

B417's rules for format, precision ("Precision" in `2026-12-23-0003-estimate-seen-version/shape.md`)
and equal, not "at or before", hold here unchanged.

## Contract (`packages/shared/src/contract/invoices.ts`)

| Route                                           | Change                                                |
| ----------------------------------------------- | ----------------------------------------------------- |
| `editInvoice`, PATCH `/v1/invoices/{invoiceId}` | body `updatedAt`, optional; new 409 `invoice_changed` |
| `sendInvoice`, POST `.../{invoiceId}/send`      | the same                                              |

- Path, access (`job.close`) and answer stay. Left out, both work as today: a web tab opened before
  the deploy sends none. Required later, with the estimate's (B498)
- `seenUpdatedAt` is the estimate's schema, exported from `contract/estimates.ts`
- **Order, edit**: `not_found`, `job_canceled`, `invoice_frozen`, `invoice_paid`, `invoice_changed`,
  `total_too_large`
- **Order, send**: `not_found`, `job_canceled`, `invoice_frozen`, `invoice_paid`, `no_lines`,
  `invoice_changed`, `no_customer_email`, `no_business_address`, `rate_limited`

## Database (new migration, `<time>_invoice_changed_check.sql`)

- `documents.edit_invoice` and `documents.send_invoice` get a last argument,
  `seen_at timestamptz default null`, with B486's condition on `current`, the row read again under
  the job's lock
- Drop and create, revoke and grant again, one version of each. The default keeps the running
  API's calls (three arguments each) working
- **Start from the newest bodies**: `edit_invoice` from `20261222190000_invoices.sql`,
  `send_invoice` from `20261223213200_tech_adds_reads.sql` (its email rule, B435, must stay)
- No table, column, index or audit change

### What moves `updated_at` of a draft

Checked for this spec, over every `update documents.invoices` in the migrations:

- An edit, a send, and an erase of the customer when the draft has a note (its writes answer
  `not_found` then)
- Nothing in the background. The failed-email mark (B451) is only set on a sent or paid invoice, and
  the trigger's `when` leaves it out. `last_email_id` and `email_asked_at` are written by a send or
  resend. A new, paid or undone version updates its own row, never the draft
- Customer and business details on a draft are read live and move nothing: `updatedAt` doesn't
  cover them, as the web's read before it didn't

## API (`apps/api/src/modules/documents`)

`updatedAt` goes beside the changes, not into `InvoiceChanges`: it is not a change. The repo passes it as
the last argument, null when left out. `invoice_changed` joins `invoiceRefusals` and `refusals`.

## Repeats

- **Send**, same `Idempotency-Key` and body: the invoice as it is now, though the send itself moved
  `updatedAt`; one email. The same key with another `updatedAt`: 409 `idempotency_key_reused`. A
  refusal does not use up the key, and does not count as an email
- **Edit** has no key. The same edit sent again with the old `updatedAt` answers `invoice_changed`,
  though it landed: the app reads again and sees its own text saved (`holdsBody`)

## Web (`apps/web/src/features/invoices`)

- **Save**: no read before it. `editInvoice` holds the `updatedAt` of the draft the typed text
  started from (`base`). On `invoice_changed` the page reads the draft once: it holds the typed text
  (`holdsBody`): that save landed, go on as saved. Else the conflict banner; the text stays
- When the page already holds a newer copy of the draft than `base` (a background read), it decides
  the same way from that copy and sends nothing. This keeps B562's line about a draft sent elsewhere
- **Send**: no read of the invoice at Confirm. `sendInvoice` holds the `updatedAt` of the invoice
  its check showed. On `invoice_changed`: the check closes, all is read again and
  `invoices.refused.changed` shows, through `REFUSALS`
- **A send whose answer got lost**: Confirm sends again with the same key and body, and the API answers the
  sent invoice. `isSentAs` and `wasTried` go; the action key keeps `updatedAt` and the way
- **What stays**: the read when Send by email is pressed with nothing typed, so the check never opens over an
  old total, and the read of the job at Confirm (`jobNow`): the API can't check how the
  customer paid
- One image serves the API and the web, so the new page never talks to an old API for longer than
  the switch of a deploy

## Decisions (Autopilot default, small and reversible)

- The code is `invoice_changed`, beside `invoice_frozen` and `invoice_paid`, as the estimate has
  `estimate_changed`
- Any save counts as a change, the note too, as in B486
- A draft someone sent meanwhile, unknown to the page, answers `invoice_frozen` on a save: the page says it was
  already sent and shows it read only (B562's line for that code), not the conflict banner
- Two lines of B562 change, listed in `acceptance.md`

## Out of scope

- See `acceptance.md`
