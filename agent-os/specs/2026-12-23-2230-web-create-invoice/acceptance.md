# Acceptance: create an invoice and edit a draft on the web (B562)

Each line becomes one test with the same words, except the one marked "Real browser". Rules: `shape.md`.
Sources: backlog B562; product spec F16 (light in V0) and 8.6; the B335, B336, B334 and B486 specs; designs `web-estimate`, `web-invoice`.
Three B336 lines change here, marked (B336); its tests change with them. The estimate page's tests don't change.

## Which actions

- [x] Given each row of shape.md's table, when `invoiceActions` is asked, then it gives that row's actions
- [x] Given a canceled job, an erased customer or another version that is paid, when `invoiceActions` is asked about a draft, then it gives none (B336)

## Card in the job drawer

- [x] Given an open or a done job with no invoice, when its drawer opens, then the Invoice card shows Create invoice linking to `/jobs/<id>/invoice`; while the read runs there is no card (B336)
- [x] Given a canceled job with no invoice, when its drawer opens, then there is no Invoice card
- [x] Given an erased customer, when the drawer of a job with no invoice opens, then there is no Invoice card; a person without `customer.view` still has Create invoice

## Create

- [x] Given a job with no invoice, when the page opens, then it says so, says what the invoice starts with and offers Create invoice, and no create call is sent (B336)
- [x] Given Create invoice is pressed, when `createInvoice` is sent, then its body holds only the business, once with an Idempotency-Key, and the answer shows as a form with its number, Draft, its items, tax and the API's totals
- [x] Given Create invoice pressed twice, when the first is still running, then one request is sent
- [x] Given an answer with no lines, when the form shows, then it has one empty item and Send by email is off
- [x] Given a create that fails on the network, when Try again is pressed, then it sends the same Idempotency-Key
- [x] Given a create whose answer got lost, when the invoice is read again, then its draft shows as the form and nothing more is sent
- [x] Given 409 invoice_exists, when the create answers it, then the invoice is read again and shown, and a line says the job already had one
- [x] Given 409 job_canceled, when the create answers it, then the job is read again, a line says why and there is no Create invoice
- [x] Given 404 not_found, when the create answers it, then all is read again: a job that is gone says it isn't available, else a line says it can't be created
- [x] Given a canceled job, or an erased customer and a person with `customer.view`, when the page opens with no invoice, then it says why there is none to make and there is no Create invoice

## Edit a draft

- [x] Given a draft, when the page opens, then its items, tax and note are fields, Send to shows the customer's name, email and address, and Save draft is off
- [x] Given changed items, tax or note, when Save draft is pressed, then `editInvoice` is sent once with all the lines, the tax in basis points and the note, and the page shows the answer's totals
- [x] Given an emptied note, when the draft is saved, then the body's note is empty
- [x] Given a draft with a total of 46981, when a price or the tax changes, then every amount that could change reads "—" with "Save to see the new total"; after the save they are the API's, and a changed note alone keeps them
- [x] Given a field with a problem, when Save draft or Send by email is pressed, then nothing is sent, the field says what is wrong and gets the focus
- [x] Given 50 items, when the form shows, then Add item is off; removing one turns it on
- [x] Given 422 total_too_large, when a save answers it, then a line says the total is too high and the typed text stays
- [x] Given a save is running, when Save draft is pressed again, then nothing more is sent; text typed meanwhile stays and is still unsaved
- [x] Given a save that fails on the network, when it answers, then the typed text stays and Try again saves it
- [x] Given a save that landed but whose answer got lost, when Try again is pressed, then no second `editInvoice` is sent and the page shows it as saved

## Send

- [x] Given unsaved changes, when Send by email is pressed, then the draft is saved first and the check shows the saved total; a failed save opens no check
- [x] Given a draft with nothing unsaved, when Send by email is pressed and confirmed, then no `editInvoice` is sent, `sendInvoice` is sent once and the page shows the paper, Unpaid
- [x] Given a customer with no email, when the draft shows, then Send by email is off, a line says why, and Save draft works
- [x] Given a customer's email that can't be read, when the draft shows, then Send by email is on, and a 422 no_customer_email shows in the check

## Send as already paid (B335: who paid at the close never gets a bill that says money is due)

- [x] Given a done job, when Send by email is pressed, then the check asks how it was paid: Not paid yet, Cash, Card, Check, Zelle, Venmo; the job's own payment method is picked when the job answers one, else nothing is, and Send waits for a pick
- [x] Given a done job, when its payment method is read, then it is picked and can be changed; while it loads or when it fails nothing is, and Send waits for a pick
- [x] Given an open job, when a draft shows, then its payment method is not asked for
- [x] Given a send as paid that landed but whose answer got lost, when Confirm is pressed again, then no second `sendInvoice` is sent and the page shows Paid
- [x] Given a send that failed, when it is confirmed again, then the same way keeps its Idempotency-Key and another way gets a new one
- [x] Given an open job, when the check shows, then Not paid yet is picked and can be changed
- [x] Given a method is picked, when the send is confirmed, then `sendInvoice` gets that `paymentMethod`, the page shows Paid, and the line says it went out as paid
- [x] Given Not paid yet, when the send is confirmed, then no `paymentMethod` is sent and the page shows Unpaid
- [x] Given a job closed after the check opened as open, when Not paid yet is confirmed, then nothing is sent and the check asks again with the job's payment method; the next Confirm sends it as paid
- [x] Given Not paid yet was pressed on an open job, when a background read shows it done, then the pick is the job's payment method
- [x] Given a done job whose payment method was corrected, or is read only now, when another way is confirmed, then nothing is sent and the check asks again with it
- [x] Given Not paid yet picked before a done job's payment method was read, when that lands and the pick is confirmed, then nothing is sent and the check asks again with it
- [x] Given a job canceled after the check opened, when the send is confirmed, then nothing is sent, the check closes and a line says the job is canceled
- [x] Given the job, or a payment method read before, can't be read again, when the send is confirmed, then nothing is sent and the check says it didn't go through

## New version

- [x] Given a sent invoice that is its newest version, when the page shows, then Make a new version is there beside Resend; a paid, a replaced one or one with a newer draft has none
- [x] Given Make a new version is pressed, when `reviseInvoice` answers, then the page shows version 2 as a form with the same number and the copied items, tax and note, and says version 1 still stands until this one is sent
- [x] Given 409 not_newest, when a new version is asked, then the invoice is read again and a line says there is already a newer one
- [x] Given unsaved text on version 2, when See version 1 and then See version 2 are pressed, then the text is still there and unsaved
- [x] Given version 1 is marked paid while version 2 is a draft, when version 2 shows, then it is read only with no Save draft and no Send by email

## Changed meanwhile, offline, leaving

- [x] Given another person saved the draft after the page read it, when Save draft or Send by email is pressed, then nothing is written, a banner says it changed, the typed text stays, and Show the saved one loads it
- [x] Given nothing typed and a draft another person saved, when Send by email is pressed, then no check opens, the saved one shows and a line says it changed
- [x] Given typed text on version 2, when See version 1 is refused, then a line says why and the text stays unsaved
- [x] Given 409 invoice_frozen, invoice_paid or job_canceled, or 404 not_found, when a save answers it, then the invoice is read again, shows read only as it is now, and one line says why nothing was saved
- [x] Given typed text, when the invoice is read again in the background, then the text stays
- [x] Given typed text on version 2, when a background read shows version 1 paid, then version 2 is read only and leaving asks nothing; when it shows version 2 sent, then the text stays and Save draft says it changed
- [x] Given the browser is offline, when a draft or the create part shows, then typing works and Create invoice, Save draft and Send by email are off; back online they work with the text kept
- [x] Given unsaved changes, when the person follows a link, goes back, or closes or reloads the tab, then they are asked first and Keep editing keeps the text; with none, or when the session ends, nothing asks

## Mark as paid (left over from B336)

- [x] Given a mark as paid whose answer comes back unpaid, when it shows, then no line says it is marked paid, and one says it isn't marked paid any more

## Permissions

- [x] Given a person with `job.view_all` but no `job.close`, when the drawer or the page shows, then there is no card, the page says no access, and nothing is read or created
- [x] Given a person without `customer.view`, when a draft shows, then no customer is asked for and the form works
- [x] Given 403 on a create or a save, when it answers, then a line says they have no access and no typed text or invoice from before shows once the read is refused too
- [x] Given a job of another business, when the page opens, then it says the job isn't available and there is no Create invoice
- [x] Given the page's business changes from A to B, when it draws again, then A's draft and typed text are gone, nothing typed for A is sent to B, and a late create or save for A shows nothing on B

## Small windows and access

- [x] Real browser at 390, 900 and 1440 px (looked at, no test): no sideways scroll, items as blocks when narrow, four buttons on a sent invoice wrap, a 200 character item never widens the page; the estimate page looks as before
- [x] Given a keyboard, when an item is added or removed, then the focus goes to the new item's text, or to the item before the removed one; every field has a label and each remove button names its item
- [x] Given a keyboard, when a create or a new version opens the form, then the focus goes to the page's title

## Out of scope

- The API refusing a save or a send over a newer draft (`updatedAt`): proposed row
- Deleting a draft or a number; parts used on the job as items; a saved tax rate (B487); a due date; another address to send to
- The phone (part 2 of B336); unpaid in the Jobs table (B373)
