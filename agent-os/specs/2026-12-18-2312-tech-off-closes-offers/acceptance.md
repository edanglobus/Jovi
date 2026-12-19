# Acceptance: Turning a tech off closes their waiting offers (B261)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B261 (from #377, the B256 Out of scope line), the B256 spec, v0-acceptance F2
("a disabled tech gets no offers and cannot accept") and Security, the B115 resend rule. Lines
are pgTAP in `supabase/tests/tech_off_closes_offers.sql`.

## Turn off

- [x] Given Dani has two offers waiting for an answer, when the owner turns Dani off, then both read taken with an answered time
- [x] Given Dani declined one offer, when the owner turns Dani off, then that offer still reads declined
- [x] Given Ann also has an offer waiting on the same job, when the owner turns Dani off, then Ann's offer stays open and the job stays offered
- [x] Given Dani has an offer waiting in another business, when the owner of A turns Dani off, then that offer stays open
- [x] Given Dani's offer closes, when the owner turns Dani off, then no one gets a notification and no outbox row is written
- [x] Given Dani's offer closed and Dani is turned back on, when the owner sends the job to Dani again, then the offer is open again
- [x] Given Dani is already off with an offer still open from before this change, when the owner turns Dani off again, then the answer is disabled and that offer reads taken
- [x] Given Dani has an offer waiting and an accepted job, when the owner turns Dani off, then the offer reads taken and the job is new with no tech (B256 still holds)

## Permissions

- [x] Given a tech of the business, when they try to turn Dani off, then the database rejects it and Dani's offers stay open
- [x] Given the owner of B, when they try to turn off Dani of A, then the database rejects it and Dani's offers stay open
- [x] Given the owner turns off another owner, when the answer is protected_member, then that owner's offers stay open
- [x] Given the API role or a signed in person, when they call dispatch.close_open_offers, then they may not

## Out of scope

- See `shape.md`: web confirm text, moving an offered job back to new
