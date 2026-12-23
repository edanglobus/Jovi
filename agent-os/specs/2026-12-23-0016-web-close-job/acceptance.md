# Acceptance: close the job in the web side panel (B321)

Each line becomes one test with the same words. "Dani" is the tech, "Bright Home" the business.

## Opening the form

- [ ] Given an `arrived` job and `job.close`, then the main button is Close the job, with Edit job and Cancel job
- [ ] Given `accepted` or `on_the_way` and no `job.view_all`, then there is no Close the job; with it, there is (B521, `../2026-12-23-0951-owner-close-early/`)
- [ ] Given Close the job is pressed, then the form opens in the same panel, dimmed, with a Back link to the job, and nothing is sent but the preview
- [ ] Given typed values, when Back or Cancel is pressed and the form opens again, then they are all still there
- [ ] Given typed values, when the dimmed page is clicked, then the form and the values stay
- [ ] Given typed values, when another job or another business is opened, then its form starts clean

## Amount, method and who has the money

- [ ] Given a quote of $130.00, then Customer paid starts at 130.00 with "Same as the quote", and the hint goes once it differs
- [ ] Given an amount nobody typed in, when Edit job changes the quote, then the form has the new quote; a typed amount stays
- [ ] Given no quote, then Customer paid is empty and the main button is off
- [ ] Given "1,250.50", then 125050 cents are sent; given text that is not money or is over the limit, then the field says so and the button is off
- [ ] Given $0, then the job can be closed
- [ ] Given no method, then the button is off and Who has the money is not shown
- [ ] Given cash, check, Zelle or Venmo, then the money starts on the tech; card starts on the business
- [ ] Given who has the money was picked by hand, when the method changes, then the pick stays
- [ ] Given Other, then Check and Venmo show and no method is picked until one of them is

## Parts

- [ ] Given a part with a name, a price for one, a count and who paid, when it is added, then the row counts it, and the preview and the close send its whole line cost
- [ ] Given parts, when a count changes or a part is removed, then the total and the split follow
- [ ] Given only parts Dani paid for, then the row reads "Parts Dani paid for"; given a part the business paid, then "Parts"
- [ ] Given a part with no name, no price or a line over the limit, then it is not added
- [ ] Given a part typed but not added, when Close job is pressed, then nothing is sent and the form says "A part isn't added yet" and to add or clear it

## The split

- [ ] Given an amount and a method, then the split is asked 300 ms after the last change and shows the API's numbers
- [ ] Given the tech has the money, then it reads "Dani keeps" and "Dani gives you"; given the business, "You give Dani" and "You keep"
- [ ] Given the business has the money and paid for a part, then the last line is "Your share with your parts back", not "You keep"
- [ ] Given a change after a split showed, then the old numbers go at once, and a late answer for the old values is dropped
- [ ] Given the business loses money on the job, then its line is not green
- [ ] Given a share below zero, then the words say who pays whom ("You give Dani $20.00") and no line has a minus
- [ ] Given the preview answers 404 or 409, then the job is read again and the split says it changed
- [ ] Given no connection, then the split says so with Try again, and the job can still be closed
- [ ] Given the preview fails, then the split says so with Try again, and the job can still be closed

## Closing

- [ ] Given a filled form, when Close job is pressed, then `closeJob` is sent once with `done`, the cents, parts, method, who has the money and an `Idempotency-Key`, even on two quick presses
- [ ] Given the job closed, then the panel shows the job with its saved money first and "Job closed", and the list is read again
- [ ] Given the In progress view, when the job is closed and leaves the list, then the panel stays with "Job closed" and its saved money
- [ ] Given that view and typed values, when the tech closes the job meanwhile, then the form stays with what was typed and says the job changed
- [ ] Given a try with no answer or a 5xx, then the job is read again
- [ ] Given such a try, when a later one, also after the panel was closed or another job opened, finds the job changed, then it says "Your last try may have closed it", until a close is sure
- [ ] Given no answer, when Try again is pressed with nothing changed, then the same key and body are sent
- [ ] Given no answer, when a value is changed and it is sent again, then the key is new
- [ ] Given any failed close, then the reason shows and everything typed is still there
- [ ] Given the tech closed it meanwhile, when the close answers 409 `illegal_status_change` or 404, then the panel says the job changed, offers Back to the job and reads it again
- [ ] Given the form is open, when the job is read and can no longer be closed (B521), then it says the job changed and the button is off
- [ ] Given a close in flight, then the fields, Back and Cancel are off; given the panel was closed and it fails, then the page names the job and why
- [ ] Given parts above the amount, then "Are you sure? The parts cost more than the job." shows and nothing is sent; Close anyway sends the confirm flag, Cancel or Escape keeps the form
- [ ] Given the API answers `parts_above_amount_not_confirmed`, then the same question shows
- [ ] Given the parts question is open, when the job is read as done, then Close anyway is off and the question says why

## Photo

- [ ] Given a photo is picked, then its name row shows it with Change and Remove, and nothing is uploaded yet
- [ ] Given a picked photo, when Back is pressed and the form opens again, then the photo is still there and is sent
- [ ] Given a photo, when the job is closed, then start, PUT and finish run before `closeJob`
- [ ] Given a 4000 px photo, then what is sent is a JPEG of 1600 px on its long edge with no EXIF, never the picked file
- [ ] Given the upload fails, then `closeJob` is not sent and the form says so; after Remove, the job closes with no photo
- [ ] Given the photo was finished and the close failed, when it is tried again, then the photo is not sent again
- [ ] Given the finish gets no answer or a 5xx, then it says the photo may already be saved and the job isn't closed, and Try again finishes the same photo
- [ ] Given a file the browser can't read, then the form says to pick a JPG or PNG
- [ ] Given the person logs out during the PUT, then neither finish nor `closeJob` is sent

## Permissions

- [ ] Given no `job.close`, then there is no Close the job
- [ ] Given an owner and Dani's `arrived` job, when the owner closes it, then the closer is the owner and the ledger move is Dani's (API test exists: `close_job.sql`)
- [ ] Given business A's job with the form open, when the business changes to B, then the form is gone and nothing of A is sent
- [ ] Given a 403, then the form says the person can't close this job, with no Try again

## Shared with the phone

- [ ] Given the rules moved to `@jovi/shared`, then every phone close test passes with no change to its lines
- [ ] Given the same amount in cents, parts and method, then the web and the phone send the same body

## Out of scope

- Closing from accepted or on the way: built in B521, see `shape.md`
- Customer email, Customer canceled, saving a close offline
- Tech accounts on the web (B425), new API fields, deleting an uploaded photo
