# Shape: a waiting invoice email follows the paid mark (B693)

Backlog: B693. Builds on `2026-12-25-1901-email-waits-for-tomorrow` (B525) and the paid copy of
`2026-12-23-0850-invoice-pdf-paid-logo` (B452).

The words of an invoice email (due or paid, when and how) are set when it is asked for. One held back
by the daily limit can go out most of a day later. Marked paid or undone since, it says the wrong thing
unless somebody presses Resend.

## The rule

A held email is checked when its turn comes, not when somebody marks the invoice. If the paid mark
(paid or not, day, way) is not the one it was asked with, a new email with the right one takes its
place, and the old one is skipped with `newer_email`. So paid, undone and paid again in one evening is
still one email, and marking paid emails nobody by itself.

It happens in `documents.invoice_to_email`, which the queue handler reads at the start and again right
before the send, in one transaction under the invoice's row lock. Only when all are true:

- the business is still there
- the invoice is `sent` or `paid`, not erased, and this is its newest email
- the limit held it back (`email_waits_until` is saved)
- it is surely not sent: its queue item is in its first try (`tries = 1`; a hold gives its try back) and
  no earlier try failed. A try that timed out may have reached the customer, so that email stays as it is

## Races

| When                                       | What happens                                                  |
| ------------------------------------------ | ------------------------------------------------------------- |
| Marked paid while the PDF is made          | the second read swaps it                                      |
| Marked paid while the provider has it      | it went out unpaid; no second email. Resend sends a paid copy |
| Marked paid during a try that is then held | swapped at its next turn                                      |
| Resend pressed at the same time            | both queue one, only the newest goes out                      |
| A new version is a draft                   | the sent version's email still follows its own mark           |
| The new version is sent                    | the older email is skipped as `replaced`, as today            |

## It went out marked paid, and that was undone

Resend refuses this one (`sent_as_paid`), as its saved PDF says paid. But a held one has not reached the
customer. It is swapped too: the email and its PDF say the total is due. The saved PDF stays as sent, as
for every paid copy (B452), and the screen still offers a new version.

## Database: `20261226230000_invoice_waits_paid.sql`

- `documents.email_paid_mark(invoice)`: the paid mark an email carries, taken out of `documents.queue_invoice_email`,
  which now calls it
- `documents.swap_held_email(business, invoice_id, email_id)`: the rule above. Both granted to no one
- `documents.invoice_to_email`: calls it first, so it is no longer `stable`. Same signature and grants

No table, route or screen change. In the handler one line: an email asked for as unpaid never takes the
paid mark of the saved PDF.

## Known limits

- When the wait could not be saved (B525 logs a warning) the email goes out as it was asked for
- The swapped email joins the queue as a new one, after those already due
- Until the new API is live after the migration, the old one can send "due" words with a PDF that says paid
