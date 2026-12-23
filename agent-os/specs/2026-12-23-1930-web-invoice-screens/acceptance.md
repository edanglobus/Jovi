# Acceptance: invoices on the web (B336, part 1)

Each line becomes one test with the same words, except the one marked "Real browser". Rules: `shape.md`.
Sources: backlog B336; product spec F16 (light in V0) and 8.6; the B335, B410, B421, B451 and B494 specs; design
`web-invoice`.

## Which actions

- [x] Given each row of shape.md's table, when `invoiceActions` is asked, then it gives that row's actions
- [x] Given a canceled job, when `invoiceActions` is asked, then a draft has no send and a `wentOutPaid` one has no new version; resend, mark paid and undo stay

## Card in the job drawer

- [x] Given a job with a draft, sent, paid or replaced invoice, when its drawer opens, then the Invoice card shows its number, Draft, Unpaid, Paid or Replaced, the API's total, and View invoice linking to `/jobs/<id>/invoice`; also on a done and a canceled job
- [x] Given a job with no invoice (404), or while the read runs, when its drawer shows, then there is no Invoice card
- [x] Given an invoice with `emailFailedAt`, or a draft whose version before it has it, when the drawer opens, then the card says the email failed
- [x] Given the invoice read fails with anything but a 403 or 404, when the drawer shows, then only the card says it couldn't load, with Try again; the rest of the drawer works

## See an invoice

- [x] Given a sent invoice, when the page opens, then it shows the invoice's own number, Unpaid, the day it was sent and to which address, from, bill to, lines, subtotal, tax, Total due and the note, all from the API's answer
- [x] Given a tax of 0, no note, no business phone or no address, when the page shows, then that line is left out
- [x] Given a paid invoice, when the page opens, then it shows Paid, the day and how it was paid, and Total in place of Total due
- [x] Given an invoice sent at 11:30 PM in the business's time zone, when the page shows, then every day and time is the business's, not the browser's
- [x] Given an invoice made from estimate 1007, sent and paid, when History shows, then it lists Paid, Sent by email and Made from estimate E-1007 with their times, newest first; with no estimate it says Made
- [x] Given version 2, when See version 1 is pressed, then `getInvoice` is asked for `previousVersionId` and version 1 shows as Replaced with only Download PDF; See version 2 goes back
- [x] Given a draft version 2 over a sent version 1, when the page opens, then the draft shows and a line says version 1 still stands until this one is sent
- [x] Given an invoice of an erased customer, when the page shows, then bill to says the details were erased, and there is no Download PDF, Resend, Make a new version or Send by email
- [x] Given a job with no invoice, when the page opens, then it says this job has no invoice yet and offers no action

## PDF

- [x] Given a sent, paid or replaced invoice, when Download PDF is pressed, then `getInvoicePdf` is asked and its link opens once through a hidden link that leaves the page; the link is in no query cache or page URL
- [x] Given Download PDF pressed a second time, when it runs, then a new link is asked
- [x] Given 409 pdf_not_ready, 503 storage_unavailable or no network, when Download PDF is pressed, then a line says to try again in a moment and nothing opens
- [x] Given the person leaves the page or the session ends while the link is asked, when it answers, then nothing opens

## Resend

- [x] Given a sent or a paid invoice, when Resend is pressed, then `resendInvoice` is sent once with an Idempotency-Key and a line says it is being emailed again to that address
- [x] Given a resend that fails on the network, when Try again is pressed, then it sends the same Idempotency-Key; a resend after one that worked has a new key
- [x] Given a resend that may have worked but whose answer got lost, when Try again is pressed after a new read, then it sends the same Idempotency-Key; a fresh press of Resend after that read has a new one
- [x] Given 429 rate_limited, when a resend answers, then a line says too many tries, try again later, and nothing else changes
- [x] Given a resend that answers 409 sent_as_paid, then the invoice is read again, a line says its PDF still says paid, and Make a new version is there in place of Resend

## Failed email

- [x] Given a sent or paid invoice with `emailFailedAt`, when the page shows, then a banner says the email didn't go out, with Resend, and History has the time
- [x] Given a failed email, when Resend works, then the banner is gone, as the answer has `emailFailedAt` null
- [x] Given a failed email on a `wentOutPaid` invoice, when the banner shows, then it offers Make a new version, not Resend
- [x] Given a draft version 2 and a failed email on version 1, when the page shows the draft, then the banner names version 1 and opens it

## Mark as paid and undo

- [x] Given an unpaid invoice, when Mark as paid is pressed, then a check shows the number and total, says it charges nothing and changes no split, and Confirm is off until Cash, Card, Check, Zelle or Venmo is picked; nothing is sent before Confirm
- [x] Given the check is confirmed, when `payInvoice` answers, then the body holds the way picked and the page shows Paid with it
- [x] Given Confirm pressed twice, when the first is still running, then one request is sent
- [x] Given a paid invoice and a person with `job.change_amount_after_close`, when Undo paid is pressed and confirmed, then `undoInvoicePaid` is sent and the page shows Unpaid; Cancel sends nothing
- [x] Given a person without `job.change_amount_after_close`, when a paid invoice shows, then there is no Undo paid
- [x] Given version 1 paid with a draft version 2, when it is undone, then the page stays on version 1, Unpaid, with See version 2
- [x] Given a mark or an undo that fails on the network, when it answers, then the check stays open and says so, and Confirm again sends the same Idempotency-Key
- [x] Given a mark whose answer got lost, when it was undone elsewhere and the invoice is marked paid the same way again, then it has a new Idempotency-Key and the page shows Paid

## Went out paid

- [x] Given a `wentOutPaid` invoice, when the page shows, then a line says its PDF still says paid, Make a new version is there and Resend is not
- [x] Given Make a new version is pressed, when `reviseInvoice` answers, then the page shows the draft with the same number, Version 2 and Send by email
- [x] Given a draft, when Send by email is pressed, then a check shows the number and total and says it can't be changed after; Confirm sends `sendInvoice` without a payment method, and the page shows Unpaid and the day it was sent
- [x] Given a draft that changed since it was read, when Send is confirmed, then nothing is sent, the new one shows and a line asks to check it
- [x] Given 422 no_customer_email, no_business_address, no_lines or 429 rate_limited on a send, when it answers, then the check stays open, says which, and it stays a draft
- [x] Given a draft with no lines, when it shows, then Send by email is off

## Changed meanwhile, offline

- [x] Given 409 invoice_paid, invoice_replaced, invoice_not_paid, invoice_frozen, invoice_draft, not_newest or job_canceled, when an action answers it, then the check closes, the invoice is read again and one line says why it didn't happen
- [x] Given an action is running, when the page shows, then every other action is off
- [x] Given the browser is offline, when the page shows, then the offline banner is up, the invoice stays and every action is off; back online they work
- [x] Given a later read fails, when the page shows, then the invoice from before stays with a banner that says so and Try again

## Permissions

- [x] Given a person with no `job.view_all`, when they open the page's URL, then they see the "use the phone app" page and no invoice is asked for
- [x] Given a person with `job.view_all` but no `job.close`, when the drawer or the page shows, then there is no card, the page says no access, and no invoice is asked for
- [x] Given a job id of another business, not a uuid, or one that is gone, when the page opens, then it says the job isn't available
- [x] Given a 403 on a read after the page showed an invoice, or a job that is gone, when it answers, then the held invoice no longer shows
- [x] Given a 403 on an undo, when it answers, then the invoice stays Paid and a line says they have no access to do this
- [x] Given the page's business changes from A to B, when it draws again, then A's invoice and open check are gone, and a late answer for A shows nothing on B

## Small windows and access

- [x] Real browser at 390 and 900 px (looked at, no test): no sideways scroll, items as blocks, Payment and History under the paper, a 200 character line never widens the page or the card
- [x] Given a keyboard, when a check closes, then the focus goes back to the button that opened it, or to the page's title when that button is gone; news of an action is in a live region

## Out of scope

- **Part 2: the phone** (see, resend, mark paid, for owner and tech), its own row and spec
- Creating an invoice and editing a draft: not in the B336 row, no screen has it yet (own row, see `shape.md`)
- The unpaid invoices filter in history: no API list knows about invoices (API row, see `shape.md`)
- The Unpaid view, total and button in the Jobs table (B373)
- Sending a draft already marked paid; changing the address it goes to (a new version takes the customer's email now)
- Who undid a paid mark and when, resends in History, "Opened by customer": the API doesn't answer them
- An email that waits for tomorrow (B525); the logo on the paper (B454)
