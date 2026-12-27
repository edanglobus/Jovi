# Shape: New job in any order (B858 phone, B859 web)

Approved by Edan on 2026-12-27 as version 8 of the tappable page ("Approved", then "Do it for the release").
It replaces the order and the look of `../2026-12-23-1435-phone-new-job-short` and `../2026-12-23-0017-web-new-job-short`;
sending, drafts, permissions and time rules stay. **No API, contract or table change, no new library.**

## Why

An owner on a call types what the caller says first. A customer they know should cost no typing.

## The page, on a cream ground

1. **Latest customers**: chips of the five last ones (`searchCustomers`, `last_job`). A press fills the customer in, a
   second press takes them out. Not there with no customers or without `customer.view`
2. One card: **Phone**, **Name**, **Address**, each an icon, a small label and the value. 4 digits, or 2 letters of the
   name, list up to 4 customers right under; more says "4 more. Keep typing to find them." A full known number picks the
   customer. The Name label says "4 past jobs, last $185" or "new customer". An address typed with nobody picked
   offers the customer who lives there
3. **Job type**: chips as before; pressing the picked one clears it. More opens every type with its price range.
   The type's questions are right under
4. **When**: as before, in a card
5. **Who gets it**: a card. Everyone free, then each tech with their status, free first. One = assign, more = the offer
   goes to those, none = Everyone free. The band says what will happen. Six techs or more: the first three, those
   picked, and "All 25 techs" with search. I'll do it, Decide later
6. A card: **Price**, **Note for the tech**; then the rest (tax, length, apt, email, source, urgent) under one link

**The button** says what is missing ("Next: which job?") and goes there; with nothing missing it says what it does
("Send to Mike and Dani"). **Finish later** keeps the job under "Not finished" on Today, where several can wait (phone).
Close asks when something is typed: Finish later or Throw it away.

## Who gets it, rules

- One tech who is free is picked from the start. No tech but the caller: the caller is
- Nobody free: nothing is picked and the button asks who gets it. Decide later still makes the job
- A tech who is off or takes no offers can get the job directly, alone: offers skip them
- A tech who gets busy after a change of time stays picked, and the band says "Mike is busy then"
- `sendOffers` takes 50 techs: the 51st press does nothing and the list says so
- The free techs still loading, or no board: the names show with no status, and the job can be sent

## Not in this one

"On a job until 4:00 PM" (`listTechsFreeAt` has no busy-until), the caller's last job type as a fifth chip, "Another job for
Maria" on the job page, Not finished on the web's Today (the web keeps one draft per business).
After the send the phone goes back to Today with the "Job sent" toast and Undo, as before, not to the job page. A tech's Add a job (B436)
gets the card for phone, name and address, and nothing about customers the business knows.
