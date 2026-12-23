# Acceptance: phone New job, short form (B379)

Each line becomes one test with the same words. App lines test plain `.ts` rules; (ui) lines render in
`packages/ui`; (web) means the web's own tests stay green on the moved rule.

## The short form

- [ ] Given a new job, when the sheet opens, then Phone, Name, Address, Job type, When and Who gets it show in that order, and the rest is under "Add price, notes or source"
- [ ] Given the open part, then it has the optional custom fields, Price, Length, Apt or gate, Email, Notes for the tech, "Where did they find you?" and Urgent in that order
- [ ] Given a draft with a value in a hidden field, then that part opens by itself; given only the job type's own length, then it stays closed (web)
- [ ] Given a problem on a hidden field, from the form or the API, then that part opens (web)
- [ ] Given Hide after a price was typed, then the link reads "Show price, notes and source" and the price is still sent
- [ ] Given the last value of the open part is emptied, then the part stays open
- [ ] Given 7 job types, then the first 4 and More show, and More shows them all; given 5, then all show with no More; given the sixth is picked, then it shows too (web)
- [ ] Given a picked type, then its required fields show under Job type and its optional ones in the open part
- [ ] Given job types are loading, failed, offline or none, then that line shows in place of the chips
- [ ] Given a type with a price range, then "Usually $120 to $220" is under Price; without one there is no line
- [ ] Given 2 businesses, then the Business row is first; given one, then there is none

## Customer and address

- [ ] Given a known phone number, then the customer's name and last address fill in, with "Sarah Miller · 3 past jobs, last $180" under Phone and "Same as last time" under Address (web)
- [ ] Given a known customer with no done job, then the line has the name and the count; with no job, "New customer"; with no name, no name and no dot
- [ ] Given the known customer's name was filled in, then the Name field is hidden; given Change name, then it shows and the new name is sent
- [ ] Given a number nobody has used, a known customer with no name, a failed lookup or half a number, then the Name field shows
- [ ] Given a name or address was typed first, when the number is known, then what was typed stays and the Name field stays (web)
- [ ] Given a typed name that becomes equal to the known one, then the field stays while it is open
- [ ] Given a known customer filled in the name and address, when another number is typed, then both and the apt note of that address go, and the rest stays; given half a number, then nothing goes yet
- [ ] Given a name or address the owner typed, when another number is typed, then it stays, with its apt note
- [ ] Given a picked suggestion, then its `placeId` is sent; given the text is changed after, then none is

## When

- [ ] Given Now, then no `scheduledAt` is sent, even after a time was picked
- [ ] Given Later today and 2:00 PM for a Chicago business on a phone in New York, then `scheduledAt` is 2:00 PM of the business's today in UTC
- [ ] Given Later today at 11:52 PM in the business, then the picker starts at 11:45 PM the same day
- [ ] Given Later today, when the picker is closed without a pick, then When is what it was
- [ ] Given Pick a day, then the day and time are sent as UTC of the business's zone
- [ ] Given a time that has passed, or a Later today draft from yesterday, then "Pick a time later than now" shows and nothing is sent
- [ ] Given the time zone is loading or failed, then neither picker opens, the note says why, and Now still works

## Who gets it

- [ ] Given Now and the board, then the free techs are those taking offers and on no job, without the caller (web)
- [ ] Given 2 free techs and Now, then the button reads "Send job to 2 free techs" ("1 free tech" for one), and `sendOffers` gets exactly those ids with `only` "taking_offers"
- [ ] Given a later time, then the button has no count and `sendOffers` gets `only` "free" and no `techIds`
- [ ] Given no board, then "It goes to every tech who takes offers." shows and `sendOffers` gets only the `businessId`
- [ ] Given Now and nobody free, then the line says so, the button is Create job, and only `createJob` is sent
- [ ] Given One tech, then the button is off and reads "Pick a tech" until one is picked, then "Assign to Mike" sends `assignJob` for Mike
- [ ] Given One tech and Now, then each row says "Free", "Free until 5:15 PM", "On a job now" or "Not taking offers"; at a later time, then no line
- [ ] Given the board is loading, then All free techs says "It goes to every tech who takes offers.", and One tech says it is loading, not that it failed
- [ ] Given the board failed, then One tech says so with Try again
- [ ] Given a calendar slot with Mike, then One tech is picked with Mike before the board answers; given the board answers without him, then nobody is picked; given the caller's own slot, then Me is picked
- [ ] Given Me, then `assignJob` gets the caller's id; given Decide later, then only `createJob` is sent
- [ ] Given Pick a few techs, then the button reads "Create and pick techs", and the Pick techs step opens for the made job, busy techs included
- [ ] Given Pick a few techs or Decide later, then no part of the segment is picked

## Sending and drafts

- [ ] Given drafts saved before this change with Send to all, Pick techs, a kept tech, I'll take it and a picked time, then each opens with everything typed, as All free techs, Pick a few techs, One tech, Me and Pick a day
- [ ] Given a draft with Later today or Decide later, when it is saved and loaded, then it is the same draft
- [ ] Given every field of the form filled in, when it is sent, then the `createJob` body is the same as before this change
- [ ] Given phone, address or job type is empty, when the main button is pressed, then each shows "Required" and nothing is sent
- [ ] Given no connection, then everything typed is still there and the same job id is sent on the next try
- [ ] Given the job was made and the offer or the assign got no answer, when Try again is pressed, then only that step is sent again with the same techs, never a second `createJob`
- [ ] Given the job was made and the offers were refused (400) with Pick techs closed, then the form says so with Try again, and it sends only the offers
- [ ] Given an answer to the offers, then only one that did not go out has words, and Try again is not offered when no tech is available
- [ ] Given a send with no answer, when another customer's number is typed, then the next send has a new job id; the same number keeps it, also after the draft was saved and loaded
- [ ] Given a send with no answer and the phone emptied, when New job opens from a customer's card, then the job id is new
- [ ] Given an open job for that customer, then the warning shows and Create anyway sends the same job id with `allowOpenJob`
- [ ] Given the phone refused to save the draft, then "We couldn't save the draft on this phone." shows and "Draft saved" does not
- [ ] Given a saved draft, when New job opens from another customer's card, then their phone, name and address are in, the apt note, email, notes, price, custom fields, source and Urgent are empty, the job id is new, and job type, When and Who gets it stay
- [ ] Given the same, when the card is of the number in the draft, then everything typed and the job id stay

## Building blocks (ui)

- [ ] Given `SheetPage` with a footer and content taller than the sheet, then the footer is in view; given `titleEnd`, then it is across from the title
- [ ] Given `ChoiceChips` with `more`, then a More button is last, is not one of the choices, and calls `onMore`
- [ ] Given `Segmented` with `value` null, then no part is checked; when one is pressed, then `onValueChange` gets it
- [ ] Given `MoreRow` closed, then its fields are not there and the link says it is collapsed; given open, then the title, Hide and the fields show
- [ ] Given `ListRow` with `picked` in a radio group, then each row is a radio and the picked one is checked
- [ ] Given `Input` with `hintEnd`, then it is across from the hint, inside the field's width
- [ ] Given a 320 px wide phone and large text, then nothing is cut and every target is at least 44 high

## Permissions (display only; the API checks every call)

- [ ] Given no `job.create` in any business, then the form does not show
- [ ] Given no `job.assign`, then there is no Who gets it, the button is Create job and only `createJob` is sent; a kept tech or choice is dropped
- [ ] Given no `job.accept`, then Me is not shown and a draft that kept it reads All free techs, and is sent so
- [ ] Given no `job.view_all`, then One tech shows only for a kept tech, and All free techs works as with no board, also when One tech was kept with nobody picked
- [ ] Given no `customer.view`, then no lookup is sent and the Name field shows; a customer still in memory is not shown
- [ ] Given businesses A and B, when the job is for B, then its draft, board, lookup, offers and assign are B's

## Out of scope

- Who is free at a later time before the job exists (B499, done on the phone in B567: `../2026-12-23-2300-phone-who-is-free-later`); a tech adds a job (B436)
- The Pick techs step's look, Edit job's form, any change on the web a person can see
