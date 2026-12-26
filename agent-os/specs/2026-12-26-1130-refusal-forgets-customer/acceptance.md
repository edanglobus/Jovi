# Acceptance: what a refusal still leaves on the web (B700)

Each line becomes one test with the same words. "Refused" is any of `not_found`, `permission_denied`, `no_business`: a
test of a refusal runs all three. Lines marked (guard) hold today.

## New job

- [ ] Given the lookup filled the name and address, when it is refused, then both are empty at once, on the form and in the saved draft, and the typed phone stays
- [ ] Given the lookup filled the name and address and the person changed the name, when it is refused, then their name stays and the address goes
- [ ] Given an address picked from the customer's own list, when the lookup is refused, then it goes
- [ ] Given a filled draft and the page loaded again, when the lookup is refused, then the name and address go from the form and the saved draft
- [ ] Given New job opened for a customer, when the lookup is refused, then their phone, name and address go
- [ ] Given a saved draft with a filled name and New job opened from a slot, when the lookup is refused, then the name goes from the saved draft, which stays without the slot
- [ ] Given a filled name, when the techs' read or the send is refused, then the lookup is asked again, and its refusal empties the name
- [ ] Given a filled name, when the lookup gets a 500, then the name stays (guard)
- [ ] Given the lookup was refused, when it is answered again, then the empty name and address are filled again
- [ ] Given a draft saved before this change, then it opens with what it had
- [ ] Given a filled draft, when the job is sent, then the body has no `filled` (guard)

## Close the job

- [ ] Given a close on its way and the open job's detail is refused, when the close works, then the page says "Job closed" with no customer or amount
- [ ] Given a close on its way and Jobs is refused, when the close works, then the page says "Job closed", and Close takes the line away
- [ ] Given a close that worked, when the reads after it are refused, then the page says "Job closed"
- [ ] Given a close that worked after a refusal, when the job is read again, then the line goes and the panel says "Job closed"
- [ ] Given a close on its way and the person closed the panel, when it works, then the page says nothing (guard)
- [ ] Given a close that worked after a refusal, when another business is picked, then the line goes

## Team's erase

- [ ] Given a past member's erase on its way and Team is refused, when the erase fails, then the page says the data wasn't erased, with no name, and Close takes the line away
- [ ] Given a tech's erase on its way and Team is refused, when the erase fails, then the page says the same
- [ ] Given that erase gets no answer, then the page says to check the connection
- [ ] Given that line, when another business is picked, then it goes
- [ ] Given an erase that fails with its confirm open, then only the confirm says so (guard)

## Settings, Job types

- [ ] Given a job type's panel is open, when the list is refused, then the panel closes, and stays closed when the list is back
- [ ] Given a job type's panel with its own share, when only the shares are refused, then the panel stays and its percent goes, and it shows again once read

## Out of scope

- See "Left out" in `shape.md`; the phone app; what the API answers
