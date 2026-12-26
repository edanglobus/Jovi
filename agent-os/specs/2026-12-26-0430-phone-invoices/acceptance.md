# Acceptance: the invoice on the phone (B563)

Each line becomes one test with the same words, except those marked "Real screen". Rules: `shape.md`. Sources:
`product-spec.md` F16 and 8.6, backlog row B563, design `phone-invoice` and `phone-estimate`, and the web's specs B336, B562, B566 and B570.
"The owner" has `job.view_all`, `job.close`, `customer.view` and `job.change_amount_after_close`.

## Shared rules

- [x] Given each refusal code of the invoice routes, when `invoiceRefusal` or `createInvoiceRefusal` reads it, then it gives its short name; an unknown code or null gives null
- [x] Given someone else saved the draft, when `saveInvoiceOver` runs, then it answers "conflict"; given its own save had landed, then the saved draft
- [x] Given the web's invoice page, when it uses the moved rules, then its page tests pass unchanged

## The card on a job

- [x] Given an open or a done job with no invoice, when Owner job or Past job opens, then the Invoice card says "Create invoice" and opens the invoice page; nothing is made
- [x] Given a draft, sent or paid invoice, when the card shows, then it says "Invoice 1042", Draft, Unpaid or Paid, and the API's total
- [x] Given an invoice whose email failed or waits, or a draft whose version before it has that, then the card says "The email didn't go out" or "The email is waiting"
- [x] Given an erased customer and no invoice, or a person without `job.close`, or a 403, then there is no card
- [x] Given the invoice can't be read, then only the card says so, and a press reads it again

## See

- [x] Given a sent invoice, when the page opens, then it shows "Invoice 1042", Unpaid, the total, the day and address it was sent to, "due on receipt", the items, subtotal, tax and total
- [x] Given a paid invoice, then it shows Paid, the day and how it was paid
- [x] Given a tax of 0, then there is no tax line on a sent invoice
- [x] Given version 2, when See version 1 is pressed, then version 1 shows as Replaced with only Download PDF; See version 2 goes back
- [x] Given a draft version 2 over a sent version 1, then a line says version 1 still stands until this one is sent
- [x] Given an invoice of an erased customer, then the page says so and offers only Mark as paid or Undo paid

## PDF and Resend

- [x] Given a sent invoice, when Download PDF is pressed, then a new link is asked, "Invoice 1042.pdf" opens in the share sheet, and the link is in no query, route or log
- [x] Given `pdf_not_ready`, `storage_unavailable` or a failed download, then a line says to try again in a moment
- [x] Given a sent or paid invoice, when Resend email is pressed, then `resendInvoice` is sent once with a key and a line says the address; with the email still waiting it says that
- [x] Given an invoice whose email failed, then a notice says so; given `wentOutPaid`, then a line says its PDF still says paid, and there is Make a new version and no Resend
- [x] Given 429 on a resend, then a line says too many tries

## Mark as paid and undo

- [x] Given an unpaid invoice, when Mark as paid is pressed, then a check shows the number and total and says it charges nothing; Confirm is off until a way is picked, and nothing is sent before it
- [x] Given it is confirmed, then `payInvoice` holds the way, and the page shows Paid; the Jobs list reads again
- [x] Given a paid invoice, when Undo paid is pressed and confirmed, then `undoInvoicePaid` is sent and the page shows Unpaid; without `job.change_amount_after_close` there is no Undo paid
- [x] Given no network at Confirm, then the check stays with a line, and Confirm again sends the same Idempotency-Key
- [x] Given Undo paid got no answer, then Confirm again sends the same key
- [x] Given a pay or a send that got no answer, when a read shows the invoice changed since, then the next one gets a new key
- [x] Mark as paid is the outlined button, as drawn
- [x] Given a repeat that answers an invoice not paid any more, then the page says so, not that it is paid

## Create

- [x] Given a job with no invoice, when the page opens, then it says what the invoice starts with and sends no create; Create invoice sends the business alone once, and the draft's form shows
- [x] Given `invoice_exists`, then the one there shows, with a line that says so; given `job_canceled`, then the page says why there is none to make
- [x] Given a create that failed, when Try again is pressed, then the same key goes

## Edit

- [x] Given a draft, when an item, tax or the note changes and Save draft is pressed, then `editInvoice` holds all of it and the `updatedAt` seen, and the page shows the answer's totals
- [x] Given a changed price not saved yet, then the amounts read "—" with "Save to see the new total"; a changed note alone changes none
- [x] Given a field with a problem, when Save draft is pressed, then nothing is sent, its item opens and the field says what is wrong
- [x] Given another person saved the draft, when it is saved, then the typed text stays under a notice until Show the saved one
- [x] Given a save that landed but whose answer got lost, when it is saved again, then it counts as saved
- [x] Given a save that failed, when Try again is pressed, then it saves the text on the page now; with the old text put back it sends nothing
- [x] Given a read asked before a save and answered after it, then the saved draft still shows
- [x] Given typed text on version 2, when version 1 can't be found, then a line says so and the text stays
- [x] Given `total_too_large`, then a line says the total is too high and the typed text stays
- [x] Given a sent invoice, when Make a new version is pressed, then the form of version 2 shows with the same number
- [x] Given typed text on version 2, when version 1 is marked paid elsewhere and the page reads again, then version 2 is read only and leaving asks nothing

## Send

- [x] Given a draft, when Send by email is pressed, then what is typed is saved first and the check shows the saved total; a draft with no items, or a customer with no email, has it off
- [x] Given a done job, then the check starts with the way the job was paid at its close, and with nothing when that can't be read; given an open job, then with Not paid yet
- [x] Given it is confirmed as Not paid yet, then no payment method is sent and the page shows Unpaid; with a way, it is sent and the page shows Paid
- [x] Given the job was closed or canceled after the check opened, when it is confirmed, then nothing is sent: the check asks again with the job's way, or closes with why
- [x] Given 422 `no_customer_email`, `no_business_address`, `no_lines` or 429, then the check stays open and says which
- [x] Given the draft changed since the check opened, then nothing goes out and the new one shows with a line

## Offline, leaving, permissions

- [x] Given no network, when the page opens, then it shows the offline state with Try again
- [x] Given no network, when an action is pressed, then a line says no change was confirmed, the typed text stays, and Try again sends the same key
- [x] Given Create, Confirm (pay or send) or Resend is pressed twice at once, then one call goes; while one action runs, no check opens
- [x] Given a 409 that says the invoice moved on, when an action answers it, then the page reads again and says in one line why nothing happened
- [x] Given unsaved text, when the person goes back, then a check asks; with none nothing asks
- [x] Given a person without `job.close` or `job.view_all`, when they open the link, then nothing is asked for and the page says no access
- [x] Given a person without `customer.view`, then no email is asked for, and they can make and send the invoice
- [x] Given a job of another business, a 403 or a 404 after the page showed an invoice, then no name, item or note shows
- [x] Given another person signs in on the phone, then nothing of the first one shows

## Small screens and access

- [x] Given `Dialog` with children, then they stand between its words and its buttons; without them it is as before
- [x] Real screen (looked at): 390 px and large text, a 200 character item; nothing is cut. Looked at in a web build of the real screen at 390 px, and at 195 px for 200% text; not on a device
- [x] The bundle grows by less than 10%: 5.86 to 5.91 MB on both phones (+0.9%, measured by CI). That is over the old limit, so `bundle-limit.json` goes from 5,880,000 to 5,960,000

## Out of scope

- **B589** (Unpaid in Jobs with its total, the word on a job, Mark paid) and **B590's phone half** (Needs you on Today): the next PR
- A tech's way in: one line on their job page (`features/tech-job`), and the erased rule for who never sees the address
- History, From and Bill to, and the "..." menu: no picture of them holds anything on the phone
- An invoice of a canceled job from its own page: there is no such page. A Help question about invoices: the web has none
- Deleting a draft, voiding an invoice (B591), part payments, reminders
