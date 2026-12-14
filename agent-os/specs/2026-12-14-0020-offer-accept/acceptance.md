# Acceptance: Offer and accept (B13)

Sources: `reference/v0-acceptance.md` F2 ("Before accepting, a tech sees only job type, city and
urgency. Full address and phone never reach the device (checked in the API, not only on
screen)"; "When two techs accept in the same second, exactly one wins; the other gets 'Job
taken'"; "Direct assign gives the job to the tech with no accept step"; "A disabled tech gets no
offers and cannot accept"), `reference/product-spec.md` F1 (assign: send to all, pick techs,
direct assign, "I'll take it"), F2 (first to accept wins, `UPDATE ... WHERE status='offered'`,
then the winner sees address and phone), data model (`job_offers`: job, tech, sent, response),
8.6 (create and assign: owner yes, tech no; tech sees own jobs only; customer details only on
own active job). Database lines become pgTAP in `supabase/tests/offer_accept.sql`; API lines
become vitest in `apps/api/src/modules/dispatch/`.

## Database

- [x] Given a new job, when the owner sends it to two techs, then it is `offered` and each tech has one open offer
- [x] Given a new job, when the owner sends it to all, then everyone active who can accept gets an offer, except the owner and disabled techs
- [x] Given a disabled tech or a person of another business in the list, when the owner sends, then the answer names that id and nothing is sent
- [x] Given an offered job, when the owner sends it to one more tech, then that tech gets an offer and the others keep theirs
- [x] Given an accepted, done or canceled job, when the owner sends or assigns it, then the answer is not open
- [x] Given a job of another business, when the owner sends or assigns it, then the answer is not found
- [x] Given a tech, when they send or assign a job, then the database rejects it
- [x] Given an open offer, when the tech reads it, then they get job type, urgency, time and state, and no address, notes, custom fields or customer
- [x] Given no offer to the caller, when they read or accept it, then the answer is not found
- [x] Given an open offer, when the tech accepts, then the job is `accepted` with them as its tech, and they get the job and the customer's phone
- [x] Given two techs with offers, when the first accepts, then the second's offer is taken and their accept answers taken
- [x] Given an accepted offer, when the same tech accepts again, then they get the same answer
- [x] Given an open offer, when the tech declines, then it is declined and accept answers not found; declining again answers already answered
- [x] Given a disabled tech with an open offer, when they read, accept or decline it, then the database rejects it
- [x] Given a new or offered job, when the owner assigns it to a tech, then it is `accepted` with that tech and open offers turn taken
- [x] Given a tech with an open offer, when the owner assigns the job to them, then their offer is accepted and the others are taken
- [x] Given a business where no one else can accept, when the owner sends to all, then the answer is no techs
- [x] Given a new job, when the owner assigns it to themselves, then it is accepted with them as its tech
- [x] Given a disabled tech, when the owner assigns a job to them, then the answer is a bad tech and nothing changes
- [x] Given jobs and offers, when a tech reads the tables, then they see only their own offers and the active jobs given to them, never a job they only have an offer for; the owner sees the business's offers
- [x] Given the offers table, when its audit is checked, then every column is listed and none is personal
- [x] Given the dispatch functions, when their grants are checked, then the API role runs only the five dispatch functions and the jobs doors are granted to no one

## API

- [x] Given an owner, when they post offers for a new job to two techs, then they get 201 with the job `offered` and two offers
- [x] Given an owner, when they post offers with no techIds, then the job is sent to all
- [x] Given a bad tech id, when the owner posts offers, then the answer is 400 with `techIds.<n>` in details
- [x] Given an accepted job, when the owner posts offers or assign, then the answer is 409 `job_not_open`
- [x] Given no one else who can accept, when the owner posts offers to all, then the answer is 409 `no_techs`
- [x] Given a tech, when they post offers or assign, then the answer is 403
- [x] Given a business the caller is not in, when they call any of these routes, then the answer is 404
- [x] Given a tech with an open offer, when they get the offer, then the answer has no address, phone, notes or custom fields
- [x] Given a tech with an open offer, when they accept, then they get 200 with the full job and the customer's phone
- [x] Given an offer someone else won, when the tech accepts, then the answer is 409 `job_taken`
- [x] Given no offer, when a tech accepts or gets it, then the answer is 404
- [x] Given an open offer, when the tech declines, then the answer is 204; declining again is 409 `offer_answered`
- [x] Given an owner, when they assign a job to a tech, then they get 200 with the job `accepted` and its `techId`
- [x] Given a disabled tech, when the owner assigns a job to them, then the answer is 400 at `techId`
- [x] Given no token, when any of these routes is called, then the answer is 401

## Out of scope

- The push itself, notification actions and the `JobAccepted` event (B21 notifications)
- The owner alert when no one answers in time (B22)
- City or ZIP and estimated distance on the offer: need structured addresses (B62)
- A test with two database connections that accept at once (B63). The lock order was checked
  by hand: 40 runs of two accepts, and of assign against accept, gave one winner each, no errors
- Taking a job back from a tech, editing after accept and cancel (B14, B16)
- The tech's list of open offers and the offer card screen (B15); the create job screen calls
  these routes after create (B12)
- Status moves after accept (B14)
