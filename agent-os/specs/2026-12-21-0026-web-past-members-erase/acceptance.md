# Acceptance: Past members and Erase on the web Team page (B305)

Each line becomes one test with the same words. Tests are written before code.
Sources: Edan #517 (techs who left on their own can be erased, V0; B306 words), B232 / B284
(`eraseMember`, `erased_members`), B116 (leave), the `listPastMembers` contract and the approved
design `design/web/new-job-type-share-big-exports-and-past-members-web/` (`254:13008`,
`254:13358`). Database lines are pgTAP `supabase/tests/past_members.sql`; route lines
`members.routes.test.ts`; web words `past-members.test.ts`, the call `api.test.ts`, the section
and confirm `PastMembers.dom.test.tsx`. People: the owner of Key Pro, Jordan and Sam techs who
left, Dani a tech turned off, Mike a co-owner.

## API: who is listed

- [x] Given Jordan left Key Pro, when the owner lists past members, then Jordan shows with name, phone, leftAt the time he left, jobs the count of Key Pro jobs he still holds and erasedAt null
- [x] Given Jordan left on Dec 3 and Sam on Nov 18, when the owner lists past members, then Jordan comes first
- [x] Given Jordan left and the owner erased him after, when the owner lists past members, then Jordan shows with name null, phone null and erasedAt the erase time
- [x] Given Jordan left, was erased, joined again and left again, when the owner lists past members, then he shows with his name and erasedAt null
- [x] Given Jordan left and joined again, when the owner lists past members, then he is not listed
- [x] Given Dani is turned off, when the owner lists past members, then she is not listed
- [x] Given Dani was turned off and then erased from the drawer, when the owner lists past members, then she is not listed
- [x] Given Mike, whose role holds business.manage, left Key Pro, when the owner lists past members, then he is not listed
- [x] Given Jordan left Key Pro and works for Lock Co, when the owner erases him in Key Pro and lists past members, then his name and phone are null in Key Pro's list
- [x] Given Jordan's jobs include a deleted job, when the owner lists past members, then jobs leaves it out
- [x] Given no one left Key Pro, when the owner lists past members, then the list is empty

## API: permissions

- [x] Given a caller whose actions for Key Pro hold team.manage but not team.erase, when they list past members, then they get 403
- [x] Given a tech of Key Pro, when they list past members, then they get 403
- [x] Given the owner of Lock Co, when they list Key Pro's past members, then they get 404
- [x] Given the caller holds team.erase in Lock Co only, when the definer runs for Key Pro, then it raises insufficient_privilege and lists no one of Key Pro
- [x] Given a past members answer, when it is sent, then it is no-store

## Web: Past members section

- [x] Given the owner's actions for Key Pro hold team.erase and Jordan left, when the Team page shows, then a "Past members" section shows under the team with "People who left the business on their own. Their past jobs and money stay."
- [x] Given Jordan left on Dec 3 holding 38 jobs, when his row shows, then it reads "Jordan Hayes", his phone, "Left on their own, Dec 3", "38 jobs" and an "Erase data" button
- [x] Given a past member with 1 job, when the row shows, then it reads "1 job"
- [x] Given a past member with no name, when the row shows, then the phone shows once in the name's place
- [x] Given a past member erased on Nov 1 holding 9 jobs, when the row shows, then it reads "Removed person", no phone, "9 jobs · erased Nov 1", "Erased" and no button
- [x] Given the past members list is empty, when the Team page shows, then no Past members section shows
- [x] Given the owner's actions for Key Pro hold team.manage but not team.erase, when the Team page shows, then no past members read is sent and no section shows
- [x] Given the past members read fails, when the Team page shows, then the page's error shows with Try again, as a team read failure
- [x] Given the past members read answers 403 or 404, when it lands, then the team is hidden until Try again

## Web: Erase confirm

- [x] Given Jordan's row, when the owner presses Erase data, then the "Erase Jordan's data?" confirm shows "Erases Jordan's data in your business", Keep data and Erase for good, and nothing is sent
- [x] Given a nameless past member, when the owner presses Erase data, then the confirm names the phone
- [x] Given the confirm, when the owner presses Keep data, then it closes and nothing is sent
- [x] Given the confirm, when the owner presses Erase for good, then one POST /v1/members/erase is sent with Key Pro's id and Jordan's user id
- [x] Given Erase for good was pressed, when it is pressed again before the answer, then no second call is sent
- [x] Given the erase answers 200, when the team reads again, then the confirm closes and Jordan's row shows "Removed person" and "Erased"
- [x] Given the erase answers 409 member_has_started_job, when the confirm shows it, then it stays open with "Jordan has a job on the way or arrived. Take it back first, then erase."
- [x] Given the erase answers service_unavailable, when the confirm shows it, then it says "Check your connection and try again."
- [x] Given the erase answers any other error, when the confirm shows it, then it says "The data wasn't erased. Try again."
- [x] Given the erase answers 403 or 404, when it lands, then the confirm closes and the team is hidden until Try again
- [x] Given the owner closed the confirm before the erase answered, when it answers with an error, then no error shows
- [x] Given the drawer's Erase card of a turned off tech (B282), when the owner erases from it, then the B282 confirm and its tests still pass with the shared EraseDialog

## Out of scope

- **"settled" in What stays**: the design shows "38 jobs · settled" but no state for a past
  member the business still owes or who owes the business, and the words for it need Edan
  (`needs-edan`, issue #552). This spec shows the job count only; the balance is a follow-up
- **The drawn confirm's button "Erase <name>'s data"** and body order: the design note says
  "Same confirm as B282", so the B282 confirm is reused as is
- **Managers who left** (role holds `business.manage`): the erase refuses them (B232), so they
  are not listed
- **Phone app** Past members: no phone design
- **Paging**: unpaged as the team list (B114)
