# Acceptance: New job from a customer card (B84)

Source: `reference/product-spec.md` F1 (entry: "New job" from a customer card; a known phone fills
name and last address and shows the past jobs chip), `reference/v0-acceptance.md` F1 ("Typing an
existing customer's phone fills name and last address and shows the past job count", "If the
phone already has an open job, a warning shows", "An unsent draft is saved and comes back"), and
the approved designs `design/mobile/new-owner-phone-dashboard-and-customers/` (Customer detail /
Default) and `design/mobile/owner-companion-new-job/` (Phone first). The app has no component test
runner: lines test the feature logic (`features/customers/customers.test.ts`,
`features/new-job/*.test.ts`).

## Customer card button

- [ ] Given the customer "Tom Becker", when the card shows, then the button reads "New job for Tom"
- [ ] Given a customer with no name, when the card shows, then the button reads "New job"
- [ ] Given "New job for Tom" in business B, when it is tapped, then New job opens with `businessId` B and Tom's phone (E.164), name and last address

## New job filled from the customer

- [ ] Given no saved draft, when New job opens from Tom's card, then phone is Tom's phone, name is "Tom Becker", address is "88 Bay Ridge Pkwy, Brooklyn" and every other field is as in a new draft
- [ ] Given a customer with no name and no last address, when New job opens from the card, then phone is the customer's and name and address are empty
- [ ] Given a saved draft with another phone, name, address, apt note, job type and notes, when New job opens from Tom's card, then phone, name and address are Tom's, the apt note is empty and the job type and notes stay
- [ ] Given New job opened from Tom's card, when the lookup answers for Tom's phone, then name and address stay Tom's and the chip shows his past job count and last amount
- [ ] Given Tom already has an open job, when the owner taps Create job, then the open job warning shows and the owner can still continue (unchanged, B12)
- [ ] Given New job opened from the card and then closed without sending, when New job opens again from "+", then the draft comes back with Tom's phone, name and address

## Permissions

- [ ] Given a person with `customer.view` but without `job.create` in the card's business, when the card shows, then there is no New job button
- [ ] Given a person in businesses A and B with `job.create` in both, when they tap New job on a card of business B, then New job opens for business B with B's own draft and Create job names business B
- [ ] Given route params naming a business where the person has no `job.create`, when New job opens, then the customer's phone, name and address are not put in the draft
- [ ] Given a person without `job.create` who still sends Create job, when it lands, then the API answers 403 (unchanged, B12; covered by the jobs route tests)

## Out of scope

- **"Duplicate" on a past job** (needs Edan): no owner Past job screen on the phone yet, the
  approved Past job / Read-only design has no Duplicate button, and which fields it copies (job
  type, custom fields, price, source, notes?) is not in the spec. It also needs a route that
  answers a past job's job type id and fields to the owner
- Tapping a job row on the customer card; Owes and Possible duplicate / Merge on the card
- Any API, contract or table change
