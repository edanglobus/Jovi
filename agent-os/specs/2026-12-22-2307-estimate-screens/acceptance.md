# Acceptance: estimates on the web (B334, part 1)

Each line becomes one test with the same words. Sources: backlog B334, B332 and B385 specs, #633,
product spec F16 (light in V0) and 8.6, design `web-estimate`. Part 2 (phone) gets its own file.

## Shared rules

- [ ] Given "45", "$1,250.50", "0", "" and "12.345", when `centsOfText` reads them, then it gives 4500, 125050, 0, null and undefined, and the web's door gives the same function
- [ ] Given "8.25", "8.25%", "0.07", "100", "" and " ", when `basisPointsOfText` reads them, then it gives 825, 825, 7, 10000, 0 and 0; "8.255", "101", "-1" and "abc" give undefined
- [ ] Given 825, 800 and 0, when `taxPercentText` shows them, then it reads "8.25%", "8%" and "0%"
- [ ] Given a form with "Rekey cylinder" 2 x "45", an empty line, tax "8.25", valid for "30" and a note, when it is checked, then the body has one line (quantity 2, unitCents 4500), taxBasisPoints 825, validDays 30 and the trimmed note
- [ ] Given a line with no text, a quantity of "0", "1000" or "1.5", an empty price or one above the limit, tax "101", valid for "0" or "366", or a note over 1000 characters, when it is checked, then the problem names that field and there is no body
- [ ] Given a line priced "0", when the form is checked, then it passes
- [ ] Given a saved estimate turned into a form, when nothing is changed, then `estimateFormChanged` is false; one changed character makes it true
- [ ] Given each status, an open or closed job and a person who may or may not decide, when `estimateActions` is asked, then it gives the actions of shape.md's table

## Card in the job drawer

- [ ] Given an open job with no estimate, when its drawer opens, then the Estimate card shows "Create estimate" linking to `/jobs/<id>/estimate`
- [ ] Given a job with a draft, sent, approved, declined or expired estimate, when its drawer opens, then the card shows its number (E-1007), that status and the API's total, with Edit estimate for a draft and View estimate for the rest
- [ ] Given a done or canceled job with no estimate, when its drawer opens, then there is no Estimate card
- [ ] Given the estimate read fails with anything but 404, when the drawer shows, then only the card says it couldn't load, with Try again; the rest of the drawer works

## Build and save a draft

- [ ] Given an open job with no estimate, when the page opens, then it shows an empty form, valid for 30 and tax empty, and no create call is sent
- [ ] Given a filled form, when Save draft is pressed, then `createEstimate` is sent once with the checked body, and the page shows the answer's number, Draft and totals
- [ ] Given a saved draft, when lines, tax, valid for or the note change and Save draft is pressed, then `editEstimate` is sent with all the lines and the page shows the answer's totals
- [ ] Given a draft with a total of 46981, when the owner changes a price and hasn't saved, then every amount that could change reads "—" with "Save to see the new total"; after the save they are the API's
- [ ] Given a field with a problem, when Save draft is pressed, then nothing is sent, the field says what is wrong and gets the focus
- [ ] Given 50 lines, when the form shows, then Add item is off; removing a line turns it on
- [ ] Given 422 total_too_large, when a save fails, then a line says the total is too high and the form keeps what was typed
- [ ] Given a save that fails on the network, when Try again is pressed with the same form, then it sends the same Idempotency-Key; after a change it sends a new one
- [ ] Given a save is running, when Save draft is pressed again, then nothing more is sent

## Mark as sent

- [ ] Given a saved draft with lines and a customer email, when Mark as sent is pressed, then a check shows the total, says no email goes out and that the estimate can't be changed after; nothing is sent before the owner confirms
- [ ] Given the check is confirmed, when `sendEstimate` answers, then the page is read only and shows Sent, the sent day and valid until in the business's time zone
- [ ] Given unsaved changes, when Mark as sent is pressed, then the draft is saved first and the check shows the saved total; a failed save opens no check
- [ ] Given a customer with no email, when the draft shows, then Mark as sent is off, a line says why, and Mark approved and Mark declined still work; a 422 no_customer_email shows the same line
- [ ] Given a draft with no lines, when the page shows, then Mark as sent and both by hand buttons are off
- [ ] Given a sent estimate, when any page text is read, then it never says an email was sent or that the customer can approve online

## New version

- [ ] Given a sent, declined or expired estimate, when Make a new version is pressed, then `reviseEstimate` is sent and the page shows the new draft's form with the same number and "Version 2"
- [ ] Given a version 2 draft whose version 1 is sent, when the page shows, then a line says version 1 still stands until this one is sent
- [ ] Given a version 2 draft whose version 1 was approved, when the page or the card shows, then it shows version 1, Approved, with no actions
- [ ] Given a 409 not_newest or estimate_draft, when a new version is asked, then the page reads the newest one and shows it

## Decided by hand

- [ ] Given a draft with lines, a sent or an expired estimate, when Mark approved is pressed, then the check shows the total, says it becomes the job's price and can't be undone, and Confirm is off until By phone, In person or By message is picked
- [ ] Given the check is confirmed, when it is sent, then `decideEstimateByHand` holds the decision, the way picked and the `totalCents` that the check showed, and one Idempotency-Key
- [ ] Given an approval, when it answers, then the page shows Approved, the day and how, and the job drawer shows the new price
- [ ] Given Mark declined is confirmed, when it answers, then the page shows Declined with the day and how, and offers Make a new version

## Changed meanwhile

- [ ] Given another person saved the draft after the page read it, when the owner saves or marks it as sent, then nothing is written, a banner says it changed, the typed text stays, and Show the saved one loads it
- [ ] Given 409 total_changed on a decision, when it answers, then the check closes, the estimate is read again and a banner asks to check the new total; nothing is decided by itself
- [ ] Given 409 estimate_exists on the first save, when it answers, then the typed text stays with the same banner and Show the saved one
- [ ] Given 409 estimate_frozen, estimate_approved, estimate_replaced, already_decided or job_closed, when an action answers it, then the page reads again, shows the estimate as it is now and says in one line why the action didn't happen
- [ ] Given a form with changes, when the estimate is read again in the background, then the typed text stays

## Offline and unsaved changes

- [ ] Given the browser is offline, when the page shows, then the offline banner is up, typing works, and every button that sends is off; back online they work with the text kept
- [ ] Given unsaved changes, when the owner follows a link or goes back, then a check asks Leave without saving or Keep editing; Keep editing keeps page and text
- [ ] Given unsaved changes, when the tab is closed or reloaded, then the browser's own warning asks; with none it doesn't
- [ ] Given unsaved changes, when the person logs out or the session ends, then no check holds it up and the text is gone

## Permissions

- [ ] Given a person with no `job.view_all`, when they open the page's URL, then they see the "use the phone app" page and no estimate is asked for
- [ ] Given a person with `job.view_all` but no `job.close`, when the drawer or the page shows, then there is no card, the page says no access, and no estimate is asked for
- [ ] Given a job id of another business, not a uuid, or one that is gone, when the page opens, then it says the job isn't available and shows no form
- [ ] Given a 403 or 404 after the page showed an estimate, when it answers, then the held estimate no longer shows
- [ ] Given the page's business changes from A to B, when it draws again, then A's estimate, typed text and open check are gone, nothing typed for A is sent to B, and a late answer for A shows nothing on B

## Small windows and access

- [ ] Given a 390 px window, when the page shows, then it doesn't scroll sideways, each item is a block (item on its own row, then quantity, price and total), and Send to and Options come under the totals (real browser)
- [ ] Given a 390 px window, when the job drawer opens, then it fills the window, and a 200 character note or item never widens the card or page (real browser)
- [ ] Given a keyboard, when the owner adds or removes an item, then the focus goes to the new item's text, or to the item before the removed one; every field has a label and each remove button names its item

## Out of scope

- The email, the approve page `/e/{token}`, a customer link to copy, and notices (B333)
- The phone (part 2, its own row); a tech on the web
- Pick from parts used on this job (drawn); lines filled from the job type; reordering lines;
  a saved tax rate for the business; deleting a draft; a list of old versions; who marked it by name
- Adding the customer's email from this page; invoices (B336)
