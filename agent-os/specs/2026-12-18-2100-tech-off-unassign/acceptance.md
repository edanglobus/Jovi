# Acceptance: Turning a tech off unassigns open jobs (B256)

Each line becomes one test with the same words. Tests are written before code.
Sources: Edan's decision 2026-12-18 (backlog B256), the approved B245 design (Team / Turn off
tech / Confirm: "2 open jobs go back to Unassigned"), product spec 8.6 (disabling keeps
history), v0-acceptance Security, the B29, B117 and B234 specs. Database lines are pgTAP in
`supabase/tests/tech_off_unassign.sql`; web lines render the Team page in happy-dom.

## Turn off

- [x] Given Dani holds an accepted job and a scheduled accepted job, when the owner turns Dani off, then both are new with no tech and no accepted time
- [x] Given Dani holds an on the way job and an arrived job, when the owner turns Dani off, then both stay with Dani at their status
- [x] Given Dani holds a done job, when the owner turns Dani off, then it stays with Dani
- [x] Given Dani's accepted offer on a job that goes back, when the owner turns Dani off, then that offer reads taken
- [x] Given a job goes back, when the owner turns Dani off, then its history gains accepted to new by the owner
- [x] Given a job goes back, when the owner turns Dani off, then Dani gets no notification and no push
- [x] Given a job goes back, when the owner turns Dani off, then the business's board signal moves
- [x] Given Dani also holds an accepted job in another business, when the owner of A turns Dani off, then that job stays with Dani
- [x] Given Dani is already off, when the owner turns Dani off again, then the answer is disabled and no other job changes

## Confirm (web)

- [x] Given Dani holds an accepted job and an on the way job, when the confirm's jobs load, then the box reads "1 open job goes back to Unassigned" over the accepted job's line and "1 started job stays with Dani" over the on the way job's line

## Permissions

- [x] Given a tech of the business, when they try to turn Dani off, then the database rejects it and Dani's jobs stay
- [x] Given the owner of B, when they try to turn off Dani of A, then the database rejects it and Dani's jobs stay
- [x] Given the owner turns off another owner, when the answer is protected_member, then that owner's jobs stay
- [x] Given the API role or a signed in person, when they call dispatch.unassign_not_started, then they may not

## Out of scope

- **Open offers to the tech** (status offered, no answer): a turned off tech already can't accept
  (`identity.accepter_ids`, B29); closing those offers is B261 (`../2026-12-18-2312-tech-off-closes-offers/`)
- **Telling the tech**: they are off; nobody is told (owner decision)
- **Jobs of techs turned off before this change**: not moved by the migration; a second turn off
  of the same tech moves them (the door runs on every `disabled` answer)
- **Showing how many jobs moved** in the turn off answer: no contract change; the web reads the
  team and board again
