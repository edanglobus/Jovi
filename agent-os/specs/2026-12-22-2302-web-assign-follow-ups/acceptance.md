# Acceptance: web assign follow-ups (B443)

Each line becomes one test with the same words. Tests: `features/jobs/jobs-assign.dom.test.tsx`
(the whole page with a fake API). The B345 tests there stay as they are.

## A late failed answer

- [x] Given an assign on job A is waiting and the drawer is closed, Back is pressed or the list is open for job B, when A's answer is `job_not_open`, then the page shows "Couldn't assign Car key · #1042" with "The job just changed. Check the calendar and pick a tech again." and the jobs are read again
- [x] Given the same, when A's answer is `tech_busy`, then the body is "The tech has another job then.", no Tech busy check opens and the jobs are read again
- [x] Given the same, when no answer comes (`service_unavailable`), then the body is "Check your connection and try again." and nothing is sent again by itself
- [x] Given job A left the table while its assign is waiting, when it fails, then the banner still names job A
- [x] Given late failures of job A and job B, then each has its own banner; when Close is pressed on one, then only that one goes
- [x] Given job A's banner, when its Choose a tech list is opened again, then the banner goes
- [x] Given A's list is open, when its answer fails, then the list shows the banner or the Tech busy check as before, and the page shows none
- [x] Given an assign on job A is waiting and the drawer is closed, when A's answer is done, then no banner shows and the jobs are read again

## Two waiting jobs

- [x] Given assigns on job A and then job B are waiting, when either list is opened and a tech is picked, then its Assign button is off
- [x] Given both are waiting, when B's answer fails, then B's Assign button works again and A's is still off

## An erased tech

- [x] Given a free tech whose name the API answers as "", then the Choose a tech row reads "Removed person", the button "Assign to Removed person" and the check "Removed person is busy then"
- [x] Given the same tech, then the Resend to list reads "Removed person"

## Permissions

- [x] Given an assign of business A is waiting, when the business changes to B and the answer fails, then no banner shows under B; given a banner of A, when the business changes, then it goes

`job.assign` is not changed: display only here, the API checks each call (existing tests).

## Out of scope

- The calendar's and Today's Assign drawer (`features/calendar`): the same empty name shows there
- A failed answer after the owner left the Jobs page
- Late answers of Resend, Cancel and Edit
