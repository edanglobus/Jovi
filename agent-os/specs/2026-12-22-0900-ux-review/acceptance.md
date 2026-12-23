# Acceptance: UX review

Small fixes first (B366-B370), then the 8 approved changes. Each line becomes one test with the
same words.

## Web New job, same as the phone (B366)

- [ ] Given the web New job drawer, then it has Urgent, Apt / gate, Notes for the tech and Where
      did they find you
- [ ] Given they are filled, when the job is sent, then `createJob` gets `urgent`, `notes`,
      `leadSource`, and the apt note after the street, as the phone sends them
- [ ] Given a draft saved before these fields, then it still opens

## Job answers name the custom fields (B367)

- [ ] Given a job with custom fields, when its tech reads `getJobWork` or the owner reads the job
      detail, then the answer lists each filled field's label and value in the job type's order
- [ ] Given the job type was edited later, then the labels are those of the job's own type row
- [ ] Given an offer, then it still has no notes and no custom fields

## A tech opens their own job from Jobs (B368)

- [ ] Given a tech's own accepted, on the way or arrived job in Jobs, when tapped, then the job
      page opens
- [ ] Given a done or canceled row, then a tech's tap still opens nothing

## Tech job page shows what to know (B369)

- [ ] Given a job with notes, custom fields, a quoted price and a time, then the job page shows
      each one; what is missing shows no row
- [ ] Given a job kept offline, then the same rows show from the saved copy

## Web job drawer shows the custom fields too (B370)

- [ ] Given a job with custom fields, then the drawer shows each label and value
- [ ] Given a customer phone, then it is a `tel:` link

## Today says what needs you first (B375, B346, B352)

- [ ] Given a job with no tech, a late tech, a job not closed from an earlier day and a balance on
      settle-up day, when an owner reads Today, then the API lists each once with its reason, in
      the order of `shape.md`
- [ ] Given an accepted job 14 minutes past its start, then it is not late; at 15 minutes it is
- [ ] Given no such job, then the list is empty and the screen says "Nothing needs you right now"
- [ ] Given each reason, then its row shows one button: Assign, Call, Review or Settle up; Call
      only when the tech has a phone number
- [ ] Given each tech, then the answer says their job now, or free and until when
- [ ] Given web and phone, then both show the same rows in the same order

## Offers and next job on a tech's Today (B376, B352)

- [ ] Given two open offers, then the API lists them with type, time, area and sent time, and no
      address, phone, customer name or price
- [ ] Given an accepted, declined or expired offer, then it is not listed
- [ ] Given an offer on Today, when Accept is tapped, then the job is taken without another page
- [ ] Given the next job, when On my way is tapped, then the status moves once and directions open

## Assign a tech on the phone (B376, B377)

- [ ] Given a job with no tech, when tapped on Today or Jobs, then "Who should take it?" opens
- [ ] Given the techs, then free ones come first and busy ones show the clash time
- [ ] Given a busy tech is picked, then the overlap question shows before the job is assigned
- [ ] Given Offer to all free techs, then only free techs get the offer
- [ ] Given a person without `job.assign`, then the sheet can't be opened

## Tech job page has one next step (B378)

- [ ] Given each status, then the steps show where the job is and the one main button is On my
      way, I've arrived or Close the job
- [ ] Given a field with no value, then its row is hidden

## Close the job on one page (B353)

- [x] Given cash, check, Zelle or Venmo, then "Who has the money" starts on the tech; card starts
      on the business; both can be changed
- [x] Given amount, parts and who has the money, then You keep and You give come from the API
- [x] Given a failed close, then everything typed is still there
- [x] Given a part typed but not added, when Close job is pressed, then the page asks to add or clear it first
- [x] Given the sheet, then a drag never closes it (what was typed would go); Cancel does. Android can't lock a
      sheet, so there it is a full page

## Short New job form (B379, B380)

- [ ] Given a new job, then phone, address, job type, when and who show first, and the rest is
      under "Add price, notes or source"
- [ ] Given a draft with a value in a hidden field, then that part opens by itself
- [ ] Given a known phone number, then the customer's name and last address fill in

## Money starts with who owes you (B381, B347)

- [x] Given balances, then the total and one row per tech with Settle up come before This month
      and History
- [x] Given a zero balance, then it has no Settle up button

## Out of scope

The jobs table (B345), the wider web drawer (B374), any change to who may see what.
