# Shape: undo "paid" on an invoice (B421, light F16)

## Scope

A paid mark made by mistake can be undone by the owner: the invoice is unpaid (`sent`) again. Edan,
2026-12-22, on #667: "The owner may undo paid when it was marked by mistake"; a tech can't. Backlog
row: save who and when, the paid mark stays in the audit log. API only; B336 builds the screens.
Follows `../2026-12-22-1802-invoice-api` (B335) and `../2026-12-22-2107-invoice-pdf-email` (B410).

## How an invoice gets paid today

1. `payInvoice` on a sent invoice. Emails nobody; the PDF does not change
2. `sendInvoice` with a `paymentMethod`: it goes out paid, and its PDF and email say "Paid"

Nothing marks an invoice paid by itself: closing a job does not touch invoices. No ledger row, event
or analytics number comes from a paid mark, so an undo has nothing else to take back.

## Contract (`packages/shared/src/contract/invoices.ts`)

| id                | method, path                              | access                          | answer          | route errors              |
| ----------------- | ----------------------------------------- | ------------------------------- | --------------- | ------------------------- |
| `undoInvoicePaid` | POST `/v1/invoices/{invoiceId}/undo-paid` | `job.change_amount_after_close` | 200 `{invoice}` | 404, 409 invoice_not_paid |

- Body `{businessId}`, idempotent through `onceAsCaller`. Exported now, not yet in `invoiceRoutes`:
  `test-writer` adds it and runs `pnpm contract`
- The answer has status `sent`, `paidAt` and `paymentMethod` null
- `resendInvoice` gains 409 `sent_as_paid` (below)

## What an undo does

- `paid -> sent`; `paid_at`, `paid_by` and `payment_method` become null; `paid_undone_at` and
  `paid_undone_by` are set. The same audit row holds the old paid values, who and when
- After it the invoice is a normal sent one: mark paid again (any method), revise, resend. An
  unsent version 2 draft can be edited and sent again
- A later paid mark keeps `paid_undone_*` (the last undo); every earlier one is in `audit.log`
- Works on a canceled job and for an erased customer, as marking paid does: it saves no text
- Emails nobody and queues nothing. The receipt rule (`documents.invoice_emailed`) counts `sent` and
  `paid` alike, so it does not change
- The person who marked it paid may have left or been erased: `paid_by` is an id only
- **Repeats**: the same key answers the invoice as it is now. An old `payInvoice` key repeated after
  the undo does not mark it paid again; paying again needs a new key, as for every new action

## An invoice that went out paid

Its PDF says "Paid ... Cash" and is frozen: a fix is a new version (Edan, B335). Today "went out paid"
is worked out as `paid_at = sent_at`, which an undo would lose: a retry or resend would then build
another PDF for the same version, and a retry with another body under one email key is refused.

- The undo saves the method on the row first: `sent_paid_with`. `invoice_to_email` answers `paid_with`
  from it, so the PDF and a waiting email stay the same bytes and body
- **Resend is refused while it is unpaid**: 409 `sent_as_paid`. The email would say money is due with
  a PDF that says paid. The way out is `reviseInvoice` and send: version 2 says "Total due"
- Marked paid again, it can be resent; the PDF shows the first method. The PDF link still opens the
  paper as it was sent
- An email still waiting in the queue at the undo goes out as it was asked for (a window of seconds)

## Database (`supabase/migrations/20261223125000_undo_invoice_paid.sql`)

- `documents.invoices` gains `paid_undone_at timestamptz`, `paid_undone_by uuid` (to
  `identity.users`, indexed) and `sent_paid_with text` (the payment methods). Checks: the first two
  are set together; `sent_paid_with` only with them. All three not personal in `audit.columns`
- Helper `documents.went_out_paid_with(invoice)`, granted to no one: `sent_paid_with`, else
  `payment_method` when `paid_at = sent_at`, else null. Used by the undo, the trigger and
  `invoice_to_email`, so the rule is in one place. No backfill needed
- `keep_invoice_frozen` replaced: `paid -> sent` may change the paid fields and the three new columns,
  only when `paid_undone_by` is set, `paid_undone_at >= old.paid_at` and `sent_paid_with` is what the
  helper says of the old row. A direct write that only clears the paid fields is still refused
- New `documents.undo_invoice_paid(business, invoice_id)` for `jovi_api`: `jobs.invoice_job` first
  (member, `job.close`, own-job rule, job row lock; null is not_found), then
  `job.change_amount_after_close` live (42501), then reads the invoice again. Answers undone |
  not_found | invoice_not_paid
- New `documents.undone_invoice(business, invoice_id)` for `jovi_api`: the read of a repeated undo.
  `documents.invoice` and then `job.change_amount_after_close` live, so a person who lost the right
  gets 403 on the repeat too (as B407)
- The three constraints are added `not valid` and validated in `20261223125020`; the index of
  `paid_undone_by` is in `20261223125010` (`standards/database/migrations.md`)
- `resend_invoice` replaced: answers `sent_as_paid` when it is `sent` and has `sent_paid_with`.
  `invoice_to_email` replaced: `paid_with` from the helper. Copy both from `20261223070000`

## Decisions (autopilot, small and reversible)

- **No new permission key.** `job.change_amount_after_close` is the owner's right to fix money after
  the fact (matrix 8.6: tech no; Partner, V1, yes). A new key would need every business's roles and
  every open token changed. If Partner should not undo, add a key then
- One code `invoice_not_paid` for every other status: the screen just reloads
- No reason is asked, no time limit: Edan asked for neither
- Who undid it and when are not in the API's answer: no design shows them. B336 may add them
- No event: nobody listens
