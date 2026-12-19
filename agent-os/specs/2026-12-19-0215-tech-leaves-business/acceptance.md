# Acceptance: Tech leaves a business (B116)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B116, product spec 8.6, v0-acceptance Security (B117 session rule, a tech in
two businesses), Edan's B256, B261 and #333 decisions (see `shape.md`). Database lines are
pgTAP in `supabase/tests/tech_leaves_business.sql`; route lines call the app with fakes in
`members.routes.test.ts`, plus one real database run in `identity.routes.db.test.ts`.

## Leave

- [x] Given Dani is an active tech of Key Pro, when Dani leaves Key Pro, then the answer is left with her member not active and her membership is removed
- [x] Given Dani left Key Pro, when she reads with her old token, then she gets no row of Key Pro
- [x] Given Dani left Key Pro, when the owner lists the team or turns Dani on, then Dani is not listed and the turn on answers not found
- [x] Given Dani left Key Pro, when the audit log is read, then it has the membership change by Dani
- [x] Given an open invite for Dani's phone in Key Pro, when Dani leaves, then the invite stops working
- [x] Given Dani left Key Pro, when the owner invites her again and she joins, then she has a new active membership as a tech

## Jobs and offers (as B256 and B261)

- [x] Given Dani holds an accepted job and a scheduled accepted job, when Dani leaves, then both are new with no tech and no accepted time
- [x] Given Dani holds an on the way job and an arrived job, when Dani leaves, then both stay with Dani at their status
- [x] Given Dani holds a done job, when Dani leaves, then it stays with Dani
- [x] Given Dani's accepted offer on a job that goes back, when Dani leaves, then that offer reads taken
- [x] Given Dani has an offer waiting for an answer, when Dani leaves, then it reads taken with an answered time
- [x] Given a job goes back, when Dani leaves, then its history gains accepted to new by Dani
- [x] Given a job goes back, when Dani leaves, then no one gets a notification and no outbox row is written
- [x] Given a job goes back, when Dani leaves, then the business's board signal moves
- [x] Given Dani also holds an accepted job and a waiting offer in Lock Co, when Dani leaves Key Pro, then both stay as they were

## Balance (as B17, B18)

- [x] Given Dani has unsettled ledger lines in Key Pro, when Dani leaves, then the owner's balances still list Dani by name with the same cents and her lines are unchanged
- [x] Given Dani left with a balance, when the owner closes Dani's week, then the settlement takes all her lines and her balance reads zero

## Sessions (B117 rule)

- [x] Given Dani is also active in Lock Co, when Dani leaves Key Pro, then every session and refresh token of Dani stays and she still reads Lock Co's rows
- [x] Given Key Pro is Dani's only active business, when Dani leaves, then every session and refresh token of Dani is gone
- [x] Given Dani is also active in Lock Co, when the owner turns Dani off in Key Pro, then every session of Dani stays (turn off keeps the B117 rule through the moved door; the B29, B117, B256 and B261 tests keep passing)

## Last manager

- [x] Given Olivia is the only member of Key Pro who can manage it, when Olivia leaves, then the answer is last_manager and nothing changes
- [x] Given Olivia and a co-owner can both manage Key Pro, when Olivia leaves, then the answer is left
- [x] Given the co-owner is turned off or removed, when Olivia leaves, then the answer is last_manager

## Retry and refusals

- [x] Given Dani already left Key Pro, when she leaves again, then the answer is the same and no other row changes
- [x] Given Dani was turned off in Key Pro, when she leaves, then the answer is not_found and nothing changes
- [x] Given Dani was never in Lock Co, when she leaves Lock Co, then the answer is not_found

## Route (`POST /v1/members/leave`)

- [x] Given a tech of the business, when they post leave, then the answer is 200 with their member not active
- [x] Given the database answers last_manager, when the owner posts leave, then the answer is 409 last_manager
- [x] Given the caller's token does not list the business, when they post leave, then the answer is 404 not_found and the database is not called
- [x] Given the database answers not_found, when they post leave, then the answer is 404 not_found
- [x] Given no sign in, when someone posts leave, then the answer is 401
- [x] Given a body with no business id, when they post leave, then the answer is 400 validation_failed

## Permissions

- [x] Given a tech of Key Pro, when they leave, then only their own membership changes (the body names no other person)
- [x] Given the owner of Lock Co, when they leave Key Pro where they are no member, then the answer is not_found and nothing in Key Pro changes
- [x] Given the API role or a signed in person, when they call identity.end_sessions_if_no_business, then they may not
- [x] Given a signed in person, when they call identity.leave_business directly, then they may not; only the API role can run it

## Out of scope

- **Phone "Leave business" screen** and the web: no approved design in `design/` yet
- **Telling the owner** that a tech left (notification or push): a new product call; the board
  moves through its signal and the audit log keeps the change (needs Edan)
- **Started jobs** (on the way, arrived): they stay with the person, as B256; the owner takes
  them back by hand (#333)
- **Paying out on leave**: the balance waits for the owner's next close week (B18)
- **Removing the whole person** (B46) and the hosted check that the function owner may delete
  `auth.sessions` (B57)
