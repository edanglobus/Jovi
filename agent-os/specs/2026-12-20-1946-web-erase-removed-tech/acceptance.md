# Acceptance: Web erase a removed tech (B282)

Each line becomes one test with the same words. Tests are written before code.
Sources: B232 spec and its Out of scope line, the `eraseMember` contract, approved design
`design/web/new-job-edit-money-fixes-erase-and-setup-web/` (`team-member-drawer-erase.png`,
`team-erase-confirm.png`). Drawer and confirm lines are `MemberDrawer.dom.test.tsx`; words and
rules `member.test.ts`; the call `api.test.ts`. People: the owner of Key Pro, Dani a tech.

## Erase card

- [ ] Given Dani is turned off and the owner's actions for Key Pro hold team.erase, when the owner opens Dani's drawer, then an Erase personal data card shows under Access with "For a removed tech who asked to be deleted", "Erases Dani's data in your business" (Edan #517, B306) and an "Erase Dani's data" button
- [ ] Given Dani is turned on, when the owner opens her drawer, then no Erase card shows
- [ ] Given a member with no name, when the drawer shows the Erase card, then the words and button name the phone

## Confirm

- [ ] Given the Erase card, when the owner presses Erase Dani's data, then the "Erase Dani's data?" confirm shows the can't be undone words, "Erases Dani's data in your business", Keep data and Erase for good, and nothing is sent
- [ ] Given the confirm, when the owner presses Keep data, then it closes and nothing is sent
- [ ] Given the confirm, when the owner presses Erase for good, then one POST /v1/members/erase is sent with Key Pro's id and Dani's user id
- [ ] Given Erase for good was pressed, when it is pressed again before the answer, then no second call is sent
- [ ] Given the erase answers 200, when the team reads again without Dani, then the confirm and drawer close and Dani's row is gone

## Errors

- [ ] Given the erase answers 409 member_has_started_job, when the confirm shows it, then it stays open with "Dani has a job on the way or arrived. Take it back first, then erase."
- [ ] Given the erase answers 409 protected_member, when the confirm shows it, then it says "This person's data can't be erased."
- [ ] Given the erase answers service_unavailable, when the confirm shows it, then it says "Check your connection and try again."
- [ ] Given the erase answers any other error, when the confirm shows it, then it says "The data wasn't erased. Try again."
- [ ] Given the erase answers 403 or 404, when it lands, then the drawer closes and the team is hidden until Try again
- [ ] Given the owner closed the drawer before the erase answered, when it answers with an error, then no error shows

## Permissions

- [ ] Given Dani is turned off and the owner's actions for Key Pro hold team.manage but not team.erase, when the drawer opens, then no Erase card shows
- [ ] Given the caller holds team.erase in Lock Co but not in Key Pro, the business the Team page shows, when Dani's drawer opens, then no Erase card shows
- [ ] Given rows of those who manage the business, when the owner clicks them, then no drawer and no Erase card open (unchanged from B245)

## Out of scope

- **People who already left** (removed memberships) are not in `GET /v1/members`, so the web
  can't erase them; Edan #517 made that B305 (past members list), a separate row
- **Phone app Erase button**: no phone design yet
- **Design parts with no API**, as B245: "Technician since", email, last active, "Turned off
  Dec 18 by Avi"
- **Exact erase words** (done here, B306): the design says name, phone, email and GPS points "on
  every job"; the API erases points in this business only, and identity fields only when it is
  the person's last business (B232). Edan #517: use "Erases Dani's data in your business"
