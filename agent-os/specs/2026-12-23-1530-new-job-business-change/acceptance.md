# Acceptance: New job after the business changed (B519, B528)

"The switch": Create job was pressed in A, and the working business becomes B before the answer.

## The job was made

- [x] Given the switch, when the offer finds no tech, then the page says the job by type, number and business, and that no tech can take it; B's form is empty and says nothing of it
- [x] Given the switch, when the assign fails, is busy or has no connection, then the page says the job was created but not assigned
- [x] Given the switch and a made job with no tech, then A's draft is gone and the lists are read again
- [x] Given the switch, when the job is made and given out, then no banner shows and B's form stays open

## The job was not made

- [x] Given the switch, when Create job is refused or has no connection, then the page says so with the job type and business, and A's draft stays

## The banner

- [x] Given B's form is closed before the answer, when the late failure lands, then the banner still shows, and Close takes it away
- [x] Given two late failures, then each has its banner, newest first
- [x] Given no switch, when a send fails, then the drawer says it and the page has no banner

## Permissions

- [x] Given the switch, then the offer still goes with A's `businessId` and nothing is sent in B
- [x] Given a late failure, then the banner has no customer name, phone or address

## Test only (B528)

- [x] Given B's draft has an id with "201" in it, then the customer panel test still passes: it checks the fields without the id

## Out of scope

- A business picker on the web; acting on A's job from B
- An answer already on screen when the business changes: the person has read it
