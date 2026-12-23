# Shape: the invoice says it went out already paid (B494, API)

An invoice that went out marked paid and was then undone (B421) can't be resent: its PDF says paid, so
`resendInvoice` answers 409 `sent_as_paid`. Today the screen learns that only by trying. Now the
invoice says so, and the screen (B336) offers a new version instead of Resend.

## Contract (`packages/shared/src/contract/invoices.ts`)

- `invoiceSchema.wentOutPaid`: boolean, on every invoice answer. No new route, input or error code
- **True exactly when a resend would answer `sent_as_paid`**: the version is `sent` (unpaid) now, it went
  out marked paid, and that mark was undone
- False for a draft, a normal sent invoice, one marked paid after the send and undone (its PDF says "Total
  due"), a paid one (also when it went out paid: it can be resent) and a replaced one

| Invoice now                              | `wentOutPaid` | The screen offers      |
| ---------------------------------------- | ------------- | ---------------------- |
| Went out paid, undone                    | true          | New version (`revise`) |
| Went out paid, undone, marked paid again | false         | Resend                 |
| Went out paid, never undone              | false         | Resend                 |
| Marked paid after the send, undone       | false         | Resend, New version    |
| Draft, replaced                          | false         | As today               |

## Inside

- The row already knows (`status`, `sent_paid_with`), but no answer carries it. One migration,
  `20261224001000_invoice_went_out_paid.sql`: `documents.invoice_answer` from its newest text
  (`20261223221000`) plus `went_out_paid`. No column, backfill, new function or grant
- Repo: `went_out_paid` in the row, `wentOutPaid` in the answer
- Deploy: the migration runs first; the old API ignores the extra key. Older apps ignore the new field

## Decisions (Autopilot default, Edan can change)

- One flag that means "undone and unpaid now", not "ever went out paid": the API decides, the screen only
  shows, and the flag can't disagree with the 409
- Everyone who may read the invoice sees it, a tech too: they may resend and revise it. It names no person,
  address or method, and says nothing about the customer, so it is the same on a job the tech added (B435)
- After an erase it stays as it is: it is a fact about the paper. Resend and revise answer 404 then, as today
