# Acceptance: jobs closed early, addresses near the business first

## Closed early (B627)

- [x] Given a job planned for Dec 27 and done on Dec 24, then the lists, the Jobs table, the calendar and the date filters have it on Dec 24, and not on Dec 27
- [x] Given a job done later than planned or earlier the same day, canceled early, or made for now, then it stands where it did
- [x] Given a day boundary, then days are the business's own, not UTC
- [x] Given such a job, then its row carries `plannedStart`; no other row does
- [x] Given such a job is opened, then the panel says "Closed on Dec 24 · Originally scheduled for Dec 27", also right after it was closed there
- [x] Given such a job in a list, a calendar or on Today, then its row says "Originally Dec 27" in gray
- [x] Given Today, then its totals count the jobs its schedule lists

## Near addresses (B626)

- [x] Given a business with picked addresses, then suggestions are asked around their middle, and the closest come first
- [x] Given one job far away, then the middle does not move
- [x] Given no picked address yet, then its own address, else its newest job's, is looked up once
- [x] Given nothing is known or the lookup fails, then suggestions come as before
- [x] Given someone who can't make jobs, then the place is refused to them
