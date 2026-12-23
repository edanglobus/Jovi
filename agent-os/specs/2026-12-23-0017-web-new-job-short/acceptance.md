# Acceptance: web New job, short form (B380)

Each line becomes one test with the same words. (k) runs in a real browser (`visual/keys.spec.ts`).

## The short form

- [x] Given a new job, when the panel opens, then Phone, Name, Address, Job type, When and Who gets it show in that order, and the rest is under "Add price, notes or source"
- [x] Given the link, when it is pressed, then "Price, notes and source" shows Price, Length, Apt or gate, Email, Notes for the tech, "Where did they find you?" and Urgent in that order, with the focus in the first field
- [x] Given Hide is pressed after a price was typed, then the part closes, the focus is on "Show price, notes and source", and the price is still sent
- [x] Given a draft with a value in a hidden field, then that part opens by itself; given only the job type's own length, then it stays closed
- [x] Given a problem on a hidden field, from the form or the API, then that part opens and shows it
- [x] Given typed text, when the dimmed page is clicked, then the form stays open with the text
- [x] Given X, Escape or Cancel, then the panel closes, and opening it again shows the draft
- [x] Given a saved draft, then the footer reads "Draft saved"; given the tab refused it, then "We couldn't save the draft in this tab."
- [x] Given a page under 600 px, then the panel fills the screen, nothing scrolls sideways and the main button stays in view (k)
- [x] Given a job open in the panel behind New job, when Escape is pressed, then only New job closes

## Customer and address

- [x] Given a known phone number, then the customer's name and last address fill in, with "4 past jobs, last $185.00" and "Same as last time"
- [x] Given a known customer with no done job, then the line has only the count; with no job, it reads "New customer"
- [x] Given a phone number nobody has used, then the name can be typed beside it and is sent as `customerName`
- [x] Given a name was typed first, when the number is known, then the typed name stays
- [x] Given 3 or more typed characters, then suggestions show; a picked one sends its `placeId`, and typing over it sends none
- [x] Given an apt note, then it is sent after the address, as today

## Job type, fields, price and length

- [x] Given 7 job types, then the first 4 and More show; More shows them all; given 5, then all show with no More
- [x] Given a draft with the sixth type picked, then that type shows as picked
- [x] Given a picked type, then its required fields show under Job type and its optional ones first in the open part
- [x] Given a required field left empty, when the main button is pressed, then "Required" shows and nothing is sent
- [x] Given job types are loading, failed or none, then that line shows in place of the chips; failed has Try again
- [x] Given "$180.00", "1,250.50" or "0", then `quotedPriceCents` is 18000, 125050 or 0; blank sends none
- [x] Given "12,50" or "12.345", then "Enter an amount like 150 or 150.50." shows and nothing is sent
- [x] Given a type with a price range, then "Usually $120 to $220" is under Price; without one there is no line
- [x] Given a 45 minute type, then Length shows 45 min and it is sent; Other with 150 sends 150; another type starts from its own length
- [x] Given `team.manage`, then the open part says "Tech share 35% (business default)"; without it, or when that read fails, there is no line

## When

- [x] Given Now, then no `scheduledAt` is sent, even after a time was picked
- [x] Given Later today and 2:00 PM for a Chicago business in a browser in New York, then `scheduledAt` is 2:00 PM of the business's today in UTC
- [x] Given Pick a day, then a day and a time are sent as UTC of the business's zone
- [x] Given a time that has passed, or a Later today draft from yesterday, then "Pick a time later than now" shows and nothing is sent
- [x] Given the time zone is loading or failed, then the time can't be typed, the note says so, and Now still works

## Who gets it

- [x] Given `job.assign` and Now, then All free techs is picked and lists the board's free techs, without the caller, a tech on a job or one not taking offers, with "Free" or "Free until 5:15 PM"
- [x] Given 2 free techs and Now, when "Send to 2 free techs" is pressed, then the job is made and `sendOffers` gets exactly those 2 ids
- [x] Given a later time, then no list and no count show; the job is made, `getFreeTechs` is asked, and only those free then get the offer
- [x] Given a later time and no one free then, then the footer says the job was created but no tech can take it, with Done
- [x] Given Now and no one free, then the line says so, the button is Create job, and only `createJob` is sent
- [x] Given One tech, then the button is off and reads "Pick a tech" until one is picked, then "Assign to Mike" sends `assignJob` for Mike
- [x] Given Me, then `assignJob` gets the caller's id; given Decide later, then only `createJob` is sent
- [x] Given `tech_busy`, then the dialog asks; Assign anyway sends `allowOverlap`, and Decide later closes the form and leaves the job with no tech
- [x] Given the board fails, then One tech says so with Try again, and All free techs sends the offer with no `techIds`, so the API picks who takes offers
- [x] Given the board is still loading, when All free techs is sent, then the offer goes with no `techIds`
- [x] Given a tech stopped taking offers after the board was read, when the API refuses the offer, then the board is read again and the offer goes once more to those still taking offers
- [x] Given the job was made and the next step got no answer, when Try again is pressed, then only that step is sent, never a second `createJob`
- [x] Given a 400 on an offer, then the footer says the job was created but not sent, with the API's words and Done

## Sending and drafts

- [x] Given phone, address or job type is empty, when the main button is pressed, then nothing is sent and each shows "Required"
- [x] Given two quick presses, then `createJob` is sent once
- [x] Given a send is on its way, when X, Escape or Cancel is pressed, then the form stays open until the answer
- [x] Given a job was made and Try again is on its way, when Done or Escape is pressed, then the form stays open until the answer
- [x] Given an open job for that customer, then the warning shows and Create anyway sends the same job id with `allowOpenJob`, then the same Who gets it step; another phone takes the warning away
- [x] Given no connection, then everything typed is still there and the same job id is sent on the next try
- [x] Given the job is made, then the draft is gone, the lists are read again and the panel closes
- [x] Given the job was made but its next step failed, when X, Escape or Done is pressed, then the next New job starts empty
- [x] Given a draft saved before this change, then it opens with everything typed; its picked time shows under Pick a day
- [x] Given the session ends, then every draft in the tab is gone, and another person never sees one

## New job for a customer (the door for B469)

- [x] Given the opener is called with a customer, then New job opens with their phone, name and address filled in
- [x] Given a saved draft, then those three replace the draft's, what was typed for the earlier customer goes (Apt, Email, Notes, price, the job type's fields), the job id is new, and job type, When and Who gets it stay
- [x] Given a customer with no name or no address, then that field is empty, never the last draft's
- [x] Given a customer of business B, then the job, its draft and its lookups are B's
- [x] Given the toolbar's New job after it, then no customer is filled in by the opener

## Permissions (display only; the API checks every call)

- [x] Given no `job.create` in any business, then there is no New job button
- [x] Given no `job.assign`, then there is no Who gets it, no board read, and the button is Create job
- [x] Given no `job.accept`, then Me is not shown, and a draft that kept it reads All free techs
- [x] Given no `customer.view`, then no lookup is sent
- [x] Given no `job.view_all`, then the board is not asked for, All free techs says "It goes to every tech who takes offers." and sends the offer with no `techIds`
- [x] Given a customer of a business where the person has no `job.create`, then nothing of theirs is filled in

## Out of scope

- The parked redesign for phone calls; a business picker on the web (none today, none drawn)
- A route for who is free at a time before the job exists (`shape.md`, "Differences")
- The "New job for" button itself (B469), Edit job (B470), the phone's form (B379)
