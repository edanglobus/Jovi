# Acceptance: Web member actions (B245)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec 8.6 and F18, v0-acceptance F4 and Security, issue #351 (Edan 2026-12-18),
the approved design `design/web/new-team-actions-job-money-insights-and-log-in-web/` (Member
drawer Turned on and Turned off, Turn off tech Confirm), and the B29, B110, B111, B114 specs.
Logic lines are node tests of `member.ts`; page lines render the Team page in happy-dom with a
fake `getApi`.

## Drawer

- [x] Given a tech row, when the owner clicks it, then the drawer opens titled with the tech's name and shows Person with the role and phone
- [x] Given an owner row or an invite row, when it shows, then it opens nothing
- [x] Given a tech at 40% and a member who follows a 35% default, when the drawer opens, then "Custom for Dani" is picked at "40%" and "Business default" reads "35%"
- [x] Given a tech who follows the default, when the drawer opens, then "Business default" is picked
- [x] Given the custom percent, when the owner presses plus at 100 or minus at 0, then it stays at 100 or 0, and each other press moves it by 1
- [x] Given the owner picks Custom from the default, when it shows, then it starts at the percent in use

## Save share

- [x] Given nothing changed, when the drawer shows, then Save is off
- [x] Given the owner sets 41% and presses Save, then `POST /v1/members/percent` is sent once with the business id, the tech's id and `techPercent` 41, the team is read again and the drawer closes
- [x] Given the owner picks Business default and presses Save, then `techPercent` null is sent
- [x] Given Save was pressed, when the answer has not come, then a second press sends nothing

## Turn off

- [x] Given a turned on tech, when the drawer shows, then Access reads "Turned on" with "Turn off Dani"
- [x] Given the owner presses "Turn off Dani", when the confirm opens, then it reads "Turn off Dani?", the keep choice "Keep Dani on" comes before "Turn off", and nothing is sent yet
- [x] Given Dani holds 2 open jobs, when the confirm opens, then `POST /v1/jobs/search` asks the business's accepted, on the way and arrived jobs of Dani, and the box lists each as "#10047 · AC service call · Dec 18, 4:30 PM" in the business time zone
- [x] Given Dani holds no open job, when the confirm opens, then no job search is sent and no box shows
- [x] Given the owner presses "Keep Dani on", then the confirm closes and nothing is sent
- [x] Given the owner presses "Turn off", then `POST /v1/members/disable` is sent once with the business id and Dani's id, the confirm closes and the team is read again

## Turned off

- [x] Given a turned off tech, when the drawer shows, then Access reads "Turned off", "Dani can't log in here or get offers. Past jobs and money stay." and "Turn Dani back on", and the share choices and Save are off
- [x] Given the owner presses "Turn Dani back on", then `POST /v1/members/enable` is sent once with the business id and Dani's id and the team is read again

## Errors

- [x] Given turn off answers 409 `protected_member`, when it lands, then the confirm stays and reads "This person can't be turned off."
- [x] Given an action gets no answer, when it lands, then it reads "Check your connection and try again." and the button works again
- [x] Given any member action answers 403 or 404, when it lands, then the drawer closes and no member names or phones stay on screen

## Permissions

- [x] Given the owner of A, when a member action is sent, then it carries A's id

## Out of scope

- **Open jobs back to Unassigned on turn off.** The design's confirm says the open jobs "go back
  to Unassigned", but turning off keeps them with the tech (B29 keeps history). The confirm
  lists them and says the tech still holds them. Changing the API is a product question for Edan. Edan
  decided 2026-12-18: built in B256 (`../2026-12-18-2100-tech-off-unassign`)
- **"Technician since", email and "Last active"** in the Person card: no API gives them
- **"Turned off Dec 18 by Avi"**: the team list has no when or who of a turn off (audit log only)
- **Invite row actions** (New link, Cancel invite): the design shows none
- **Business name** in "can log in to <business>": the web has no business name read yet;
  "this business" stands in
- **Default split edit** (Settings on web): its own row
- **Invite link format**: stays `jovi://join?token=...` (issue #351, Edan 2026-12-18); B38
