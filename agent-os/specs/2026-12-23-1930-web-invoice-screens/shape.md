# Shape: invoices on the web (B336, part 1)

See a job's invoice, open its PDF, resend it, mark it paid and undo that. Design
`design/v4/v0-release/web-invoice.png` (309:3183). API: B335, B410, B421, B451, B494. **No API change.**
Part 2 is the phone, its own row and spec.

## Where things are

- **Card** "Invoice" in the job drawer, under Estimate: number, status, total, a failed email, and View
  invoice. Shown only when the job has an invoice, also on a done or canceled job
- **Page** `/jobs/$jobId/invoice`, as drawn: the paper, Payment and History. As with estimates, line items don't
  fit the side panel, so the panel only opens the page
- `apps/web/src/features/invoices/` (door: `InvoicePage`, `InvoiceCard`), `routes/job-invoice.tsx`,
  `routes/pages/job-invoice.ts`, the router. Jobs imports invoices, never the other way
- Business: `viewAllBusiness`. Query keys start `["jobs", "invoice", ...]` with business and job, `gcTime` 0
- Moved down to `features/ui`, not copied: `useActionKeys` and `SideCard` (from estimates), `downloadLink`
  (from notifications). UI from `@jovi/ui/web`: `PageHeader`, `Badge`, `LineItems`, `Card`, `Dialog`, `Button`

## Routes used

`getJobInvoice`, `getInvoice`, `getInvoicePdf`, `resendInvoice`, `payInvoice`, `undoInvoicePaid`,
`reviseInvoice`, `sendInvoice`; `getJobDetail` for the job number and status.

## Which version shows

- `getJobInvoice`: the paid version, else the newest. When that is a draft, the version before it is read too:
  it may be unpaid, or its email may have failed, and the draft can't say so (B451)
- "See version 1" and "See version 2" walk back (`previousVersionId`) and forth. This is page state, not the URL
- After an action the page stays on the version the API answered

## What each version offers

| Version shown                          | Badge    | Offers                                                           |
| -------------------------------------- | -------- | ---------------------------------------------------------------- |
| Draft                                  | Draft    | Send by email (not on a canceled job)                            |
| Sent                                   | Unpaid   | Download PDF, Resend, Mark as paid                               |
| Sent, `wentOutPaid`                    | Unpaid   | Download PDF, Make a new version instead of Resend, Mark as paid |
| Sent, `wentOutPaid`, a newer draft     | Unpaid   | Download PDF, Mark as paid, See version 2                        |
| Paid                                   | Paid     | Download PDF, Resend, Undo paid (owner's right)                  |
| Replaced                               | Replaced | Download PDF                                                     |
| Customer erased (sent, `sentTo` null)  | as it is | Only Mark as paid or Undo paid; the rest answers 404             |
| Customer erased (draft, `billTo` null) | Draft    | Nothing; a send answers 404                                      |

- Undo paid shows with `job.change_amount_after_close`. Make a new version is off the page on a canceled job
- One pure function, `invoiceActions`, holds this table (display only; the API decides)

## Rules

- **Money is the API's.** The page adds nothing up. Marking paid charges nothing and changes no split,
  balance or job amount; the check says so
- **Keys.** One `Idempotency-Key` per action, body and `updatedAt` pressed on: Try again reuses it, so nobody
  gets two emails; a new press after the invoice changed gets a new one
- **One action at a time.** While one runs, every action is off
- **A 409** closes the check, reads the invoice again, shows it as it is now and says why in one line. A
  `sent_as_paid` on a resend so ends with Make a new version in place of Resend
- **Send** reads the draft again first and stops if `updatedAt` moved: `sendInvoice` can't check what was
  seen. This narrows the race, it doesn't close it
- **PDF link** is asked on each click, opened through a hidden link and dropped: never shown, kept in a query
  or logged (`standards/web/app.md`). It is the paper as it was sent

## Decisions (decided by autopilot, small and reversible)

- **Send for a draft is in**: without it Make a new version ends in a draft nobody can send. It goes out as
  it is, unpaid. Creating and editing an invoice are not in (below)
- Make a new version shows only for `wentOutPaid`. With no edit form, any other new version would be the same
  paper. So the drawn line under History says only "A sent invoice can't be changed. The old one stays in history."
- Mark as paid opens a small check with Cash, Card, Check, Zelle, Venmo (the API's list), nothing picked at
  first. The drawn "other" is Zelle or Venmo (B335)
- Undo paid sits in the Payment card and asks first. Resend asks nothing, as drawn; after it a line says
  the address it goes to, never that it arrived (an email may wait, B525)
- Total due on an unpaid invoice, Total on a draft or a paid one; tax only when not 0; "Due on receipt" and
  "Questions? Call ..." as on the PDF
- History has only what the API answers: made (from estimate E-1007), sent, email failed, paid. No resends, no
  undo, no "Opened by customer" (cut in B335)
- The card says nothing while it loads: most jobs have no invoice
- The business's address is put in words in `invoices.ts`. Settings has a like helper, but another PR
  works in that folder; merge the two later

## Questions and findings

- **No screen makes the first invoice.** Create and edit are not in the B336 row, so until they exist this
  page opens only for invoices made through the API. Proposed row below; it should come right after this one
- **Unpaid filter in history: not possible yet.** No list route knows about invoices: `searchJobs`,
  `searchJobsTable` and `/v1/history/months` have no such filter or field. It needs an API row, which B373 needs too

## Proposed rows

- Web: create an invoice from the job (copies the approved estimate or the price) and edit a draft, needs B336
- Phone invoice screens (part 2 of B336)
- API: unpaid invoices as a job filter and field in the job list, before B373
