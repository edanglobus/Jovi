# Acceptance: estimates on the phone (B485, B597, B539, B556)

Each line becomes one test with the same words, except those marked "Real screen". Rules: `shape.md`.
Sources: product spec F16 (light in V0) and 8.6, design `phone-estimate`, and the web's specs (B334, B333, B532, B487).
"The owner" has `job.view_all`, `job.close` and `customer.view`; "the tech" has `job.close` on their own job only.

## API: the saved tax rate (B597)

- [ ] Given a business with a rate of 825, when its tech or its owner asks `getBusinessTaxRate`, then the answer is `{ taxBasisPoints: 825 }`; a saved 0 answers 0
- [ ] Given a business with no rate, when a tech asks, then the answer is `{ taxBasisPoints: null }`
- [ ] Given a member without `job.close`, when they ask, then they get 403 `permission_denied`; the same when they lost it after the token was issued (checked live)
- [ ] Given a tech of business B or a disabled member of A, when they ask for A, then they get 404 `not_found`; the same for a removed business. Someone in no business gets 403 `no_business` at the API's gate, and `not_found` from the database function
- [ ] Given no token, when the rate is asked, then the answer is 401
- [ ] Given `identity.business_tax_rate`, then only `jovi_api` may run it, and it answers nothing else about the business
- [ ] Given a tech, when they ask `getBusinessDetails`, then it is still 403

## Shared rules

- [ ] Given a draft over an approved version, a draft over a sent one, and one version alone, when `countingEstimate` is asked, then it gives the approved one, the draft, and that one
- [ ] Given a sent estimate whose email failed, one whose customer's email changed, one with both, and a draft, when `emailMark` is asked, then it gives failed, changed, failed and null; `markedEstimate` finds the mark on the version before a draft
- [ ] Given each refusal code of the estimate routes, when `estimateRefusal` reads it, then it gives its short name; an unknown code or null gives null
- [ ] Given a saved draft nobody changed, when `saveDraftOver` runs, then it reads again, sends one `editEstimate` with the seen `updatedAt` and gives the answer
- [ ] Given someone else saved meanwhile, when `saveDraftOver` runs, then it answers "changed" and writes nothing; the same for a 409 `estimate_changed`
- [ ] Given a save that landed but whose answer got lost, when it runs again with the same body, then it counts as saved and sends nothing more
- [ ] Given a send that landed but whose answer got lost, when `sendSeenDraft` runs again, then it answers "sent" and sends no second one
- [ ] Given `actionKeys`, when the same action and body is tried again, then the key is the same; after an answer, or with another body, it is a new one
- [ ] Given the web's estimate and invoice pages, when they use the moved rules, then their tests pass unchanged

## The card on a job

- [ ] Given an open job with no estimate, when its page opens, then the Estimate card says "Create estimate" and opens the estimate page
- [ ] Given an open job with a draft, sent, approved, declined or expired estimate, when its page opens, then the card shows E-1007, that status and the API's total
- [ ] Given a sent estimate whose email failed, or whose customer's email changed, when the card shows, then it says "The email didn't go out" or "Customer's email changed"
- [ ] Given a version 2 draft whose version 1 was approved, when the card shows, then it shows version 1's total and Approved
- [ ] Given a done or canceled job with no estimate, or a 403, when the page shows, then there is no card
- [ ] Given the estimate can't be read, when the job page shows, then only the card says it couldn't load, a press reads it again, and the job's buttons work
- [ ] Given an estimate was saved, sent or decided on its page, when the person goes back, then the card shows it as it is now

## Build and save

- [ ] Given an open job with no estimate, when the page opens, then it shows one open empty item, valid for 30, and no create call is sent
- [ ] Given a business rate of 825 and no estimate, when the page opens, then Tax reads "8.25%", Save draft is off and going back asks nothing; the tech gets the same rate
- [ ] Given the rate is loading, then the form waits; given it can't be read, then the page says so and Try again reads it; given a 403 or 404 on it, then Tax is empty and the form works
- [ ] Given an estimate exists, when the page opens, then its own rate shows and the business's isn't asked for
- [ ] Given a filled form, when Save draft is pressed, then `createEstimate` is sent once with the checked body, and the page shows the answer's number, Draft and totals
- [ ] Given a saved draft, when an item, tax, valid for or the note changes and Save draft is pressed, then `editEstimate` is sent with all the lines and the page shows the answer's totals
- [ ] Given a draft of $469.81, when a price is changed and not saved, then the item's total, subtotal, tax and total read "—" with "Save to see the new total"; a changed note alone changes no amount
- [ ] Given a draft, when an item's row is pressed, then its text, quantity and price open in place and the one open before closes; Done closes it and the row shows what is typed
- [ ] Given an item is removed, then its fields go and the draft is unsaved; given 50 items, then Add item is off
- [ ] Given a field with a problem, when Save draft is pressed, then nothing is sent, the first item with a problem opens and the field says what is wrong
- [ ] Given 422 `total_too_large`, when a save fails, then a line says the total is too high and the typed text stays
- [ ] Given a save is running, when Save draft or Send is pressed again, then nothing more is sent

## Send, Resend and new version

- [ ] Given a draft with items, when Send by email is pressed, then a check shows the number and the saved total and says it can't be changed after; nothing is sent before it is confirmed
- [ ] Given unsaved changes, when Send by email is pressed, then the draft is saved first and the check shows the saved total; a failed save opens no check
- [ ] Given the check is confirmed, when `sendEstimate` answers, then the page is read only and shows Sent, the sent day and valid until in the business's time zone
- [ ] Given a draft with no items, then Send by email is off, and Mark approved and Mark declined too
- [ ] Given 422 `no_business_address` or 429, when the check is confirmed, then it stays open and says why
- [ ] Given a sent estimate with a mark, when the page shows, then a notice says what is wrong with Resend; pressed, `resendEstimate` is sent once and a line says it is emailed again
- [ ] Given a version 2 draft over a version 1 whose email failed, when Resend is pressed, then version 1 is sent again and what is typed on version 2 stays
- [ ] Given text typed on version 2 while another person saved it, when Resend of version 1 runs between two saves, then both saves write nothing and the page still says it changed
- [ ] Given a refused Resend (approved meanwhile, no email, too many tries), then a line says why, the page reads again when something changed, and what is typed on version 2 stays
- [ ] Given a customer with no saved email, or a done or canceled job, when a sent estimate whose email failed shows, then there is no Resend
- [ ] Given a done or canceled job with a draft, when the page shows, then it is read only with no action
- [ ] Given a version 2 draft over an approved version 1, when the page shows, then it shows version 1 and Approved with no action
- [ ] Given a sent, declined or expired estimate, when Make a new version is pressed, then `reviseEstimate` is sent and the page shows the new draft with the same number and "Version 2"
- [ ] Given a version 2 draft whose version 1 is sent, when the page shows, then a line says version 1 still stands until this one is sent

## Decided by hand (owner)

- [ ] Given a draft with items, a sent or an expired estimate, when Mark approved is pressed, then the card asks with the total, says it becomes the job's price and can't be undone, and Confirm is off until By phone, In person or By message is picked
- [ ] Given it is confirmed, then `decideEstimateByHand` holds the decision, the way, and the `totalCents` and `updatedAt` that were shown, with one Idempotency-Key
- [ ] Given an approval answers, then the page shows Approved with the day and how, no action, and Owner job, the job page and Jobs read their price again
- [ ] Given Mark declined is confirmed, then the page shows Declined with the day and how, and offers Make a new version

## Changed meanwhile

- [ ] Given another person saved the draft after the page read it, when it is saved, sent or decided, then nothing is written, a notice says it changed, and typed text stays until Show the saved one is pressed
- [ ] Given 409 `estimate_exists` on the first save, then the typed text stays with the same notice
- [ ] Given another refusal that means the estimate moved on (frozen, approved, replaced, decided, expired, job closed, total changed), when an action answers it, then the page reads again, shows it as it is now and says in one line why nothing happened
- [ ] Given typed text, when the estimate or the rate is read again in the background, then the typed text stays

## Offline and leaving

- [ ] Given no network, when the page opens, then it shows the app's offline state with Try again
- [ ] Given no network, when a save, send, resend, answer or new version is pressed, then a line says nothing was saved, the typed text stays, and Try again sends the same Idempotency-Key
- [ ] Given no network and typed text, when Save draft, Send by email, Mark approved, Mark declined or Resend is pressed, then a line says nothing was saved and the typed text stays
- [ ] Given unsaved changes, when the person goes back, then a check asks Keep editing or Leave without saving; Keep editing keeps the text; with nothing unsaved nothing is asked
- [ ] Given unsaved changes, when the person signs out or the session ends, then no check holds it up and the text is gone
- [ ] Given the page was left, when a late answer comes, then nothing shows and nothing is held

## Permissions

- [ ] Given a tech on their own job, when the page shows, then they can build, save, send and make a new version, and there is no Mark approved, no Mark declined and no customer email
- [ ] Given a tech whose customer has no email, when the send answers 422 `no_customer_email`, then the page says to ask the owner to add one and the draft stays
- [ ] Given an owner whose customer has no email, when a draft shows, then Send by email is off with the reason, and Mark approved and Mark declined work
- [ ] Given a person without `job.close` in the business, when they open a job or the page's link, then nothing about an estimate is asked for and the page says no access
- [ ] Given a job of another tech or business, when the page is opened by a link, then it says the job isn't available and shows no form
- [ ] Given a 403 or 404 after the page showed an estimate, then the names, items and note no longer show
- [ ] Given another person signs in on the phone, then nothing typed or read by the first one shows

## Help (B539)

- [ ] Given a person with `job.close`, when Help opens on the phone, then "How do I send an estimate?" shows, in the web's place in the list; without `job.close` it doesn't
- [ ] Given its answer, then it names the phone's own buttons (Create estimate, Save draft, Send by email), and no question or answer names a trade or "Jovi"

## Tech job page (B556)

- [ ] Given the phone's time zone changes while the app is open, when the job page or Today draws again, then its times are in the new zone
- [ ] Given `jobDetailRows`, then it takes the job and the zone only

## Small screens and access

- [ ] Real screen (Storybook or the web build, looked at): 390 px and the largest text size, a 200 character item and note; nothing is cut, and the focused field stays over the keyboard
- [ ] Given a screen reader, then each item's fields and Remove name their item, and a notice is read out when it comes
- [ ] The bundle grows by at most 35 KB and stays under `bundle-limit.json` (measured, in the PR). **Not met: +53 KB**, under the limit; why is in `shape.md`, Size

## Out of scope

- The card on Past job, and one for estimates on Today or in the Jobs list
- Lines from the parts used or the job type, reordering items, deleting a draft, a list of old versions, a link to copy (as on the web)
- Adding the customer's email from this page: the owner does it in Customers, a tech can't before the close (B496)
- Working on an estimate offline; invoices on the phone
- The web's editor hook on a shared flow; the web reading the rate from the new route
