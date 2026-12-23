# Acceptance: web side panel

## The shared panel and the job (B374)

- [ ] Given a page 1200 px or wider, when a job is opened, then the panel is 560 px, the list beside
      it can still be scrolled and clicked, and another row changes the panel
- [ ] Given a page under 1200 px, when a panel is open, then the page behind is dimmed; under 600 px
      the panel fills the screen and nothing scrolls sideways
- [ ] Given a long job, when the content scrolls, then the head and the footer stay in view
- [ ] Given a job with no tech, then "Who can take it" lists free techs first, then busy ones, each
      with Assign, and the main button sends the job to the free ones
- [ ] Given no free tech, then the send button is not shown and busy techs can still be assigned
- [ ] Given each status, then the footer has the main button from the table in `shape.md`
- [ ] Given a done job, then the money comes first and matches the API's split
- [ ] Given an empty field, then its label is hidden
- [ ] Given the details fail to load, then the head stays, and Try again loads them
- [ ] Given everything under "Kept from today's drawer", then it still works
- [ ] Given a keyboard, then Escape closes the panel and focus goes back to the row; in a dimmed
      panel the focus stays inside
- [ ] Given a form with typed text, when the dimmed page is clicked, then the form stays open

## New job (B380)

- [ ] The short form lines in `../2026-12-22-0900-ux-review/acceptance.md`, in the new panel
- [ ] Given a phone number nobody has used, then the name can be typed beside it

## Close the job (B321)

- [ ] Given an arrived job, when Close the job is pressed, then the form opens in the same panel with
      a Back link, and Back returns to the job
- [ ] Given an accepted or on the way job and `job.view_all`, then Close the job is there too, not as the
      main button (B521, issue 770)
- [ ] Given amount, method, who has the money and parts, then the split shown comes from the API
- [ ] Given cash, check, Zelle or Venmo, then the money starts on the tech; card starts on the business
- [ ] Given a failed close, then everything typed is still there and Try again never closes twice

## Customer and tech (B469)

- [ ] Given a customer, then the panel shows spent, jobs and last job, the address, and their jobs
- [ ] Given a job in that list, when clicked, then it opens in the same panel with Back to the customer
- [ ] Given "New job for" the customer, then New job opens with phone, name and address filled in
- [ ] Given a tech, then the panel shows their balance, today's jobs, share and access
- [ ] Given a zero balance, then there is no Settle up button
- [ ] Given a person who may not see balances, then the balance part is not shown
- [ ] Given no change to the share, then Save share and Cancel are not shown

## Every other panel (B470)

- [ ] Given filters, edit job, resend, assign, settle-up and questions, then they use
      the shared panel and keep all they do today
- [ ] Given the move is done, then the old Drawer file is gone
