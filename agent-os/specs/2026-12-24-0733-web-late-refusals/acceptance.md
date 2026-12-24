# Acceptance: late web refusals

Each line becomes one test with the same words. Words, tables and "late": `shape.md`.

## A cancel refused late (B587)

- [x] Given a cancel on its way and its panel closed, when it is refused, then a line on the page names the job and says why, until Close is pressed
- [x] Given a late cancel answer of `not_found`, `illegal_status_change`, `permission_denied`, `no_business`, no answer, `internal_error` or anything else, then the line has the words of `shape.md` for it
- [x] Given Keep job was pressed while it was sent, when the cancel is refused, then the job's panel says so, and the page does not
- [x] Given Cancel this job? is open again on that job when the old refusal comes, then the check stays as it is, and the line is on the job behind it
- [x] Given Cancel this job? is open on another job with a typed reason, when the first job's cancel is refused or works, then that check and its reason stay
- [x] Given a cancel on its way and its panel closed, when it works, then no line shows and the jobs are read again
- [x] Given Cancel this job? is open again on that job when the old cancel works, then the check closes and the panel says "Job canceled."
- [x] Given Keep job was pressed while it was sent, when the cancel works, then the job's panel says "Job canceled."
- [x] Given another job's panel says "Job canceled.", when the first job's cancel works, then it still says so

## A Resend refused late (B587)

- [x] Given a Resend on its way and its panel closed, when it is refused, then a line on the page names the job and says why, until Close is pressed
- [x] Given a late Resend answer of `no_techs`, `job_not_open`, `validation_failed` that names a tech, `not_found`, `permission_denied`, `no_business`, no answer, `internal_error` or anything else, then the line has the words of `shape.md` for it, and no tech's name
- [x] Given Cancel went back to the job while it was sent, when the Resend is refused, then the job's panel says so, and the page does not
- [x] Given Resend to is open again on that job when the old refusal comes, then the list and its picks stay as they are, and the line shows on the job after Cancel
- [x] Given Resend to is open again on that job when the old one ends with no answer or `internal_error`, then the list says it may have been sent, its picks stay, and so does the job after Cancel
- [x] Given a Resend on its way and its panel closed, when it works, then no line shows and the jobs are read again
- [x] Given Resend to is open again on that job when the old Resend works, then the list closes and the panel says it was sent
- [x] Given Cancel went back to the job while it was sent, when the Resend works, then the panel says it was sent, until Resend is pressed
- [x] Given Resend to is open on another job when the first job's Resend works, then that list and its picks stay

## Both (B587)

- [x] Given another job is open when the refusal comes, then the page names the first job and the open panel shows nothing of it
- [x] Given the panel closed straight from its check or list, when the refusal comes, then the page names the job and says why
- [x] Given one on its way with no answer, when it is sent for another job, then that one is sent and lands too, and the first one's refusal still names its job
- [x] Given one on its way and its check or list open again on that job, then it can't be sent twice
- [x] Given a late refusal on the page, when that job is opened, then the line is gone
- [x] Given a job opened from Calendar, Customers or Team, when its cancel or its Resend is refused after the panel closed, then that page shows the line
- [x] Given a refusal while its own check or list is open, then it shows there as before, and no line shows on the page

## The Mark paid line (B598, web)

- [x] Given the line that says it is paid, when the × of the chip from Insights is pressed, then the line goes
- [x] Given the line that says it is paid, when a search is typed, then the line goes at the first key
- [x] Given the line that says why it was refused, when that × is pressed or a search is typed, then the line goes too

## The slow tests (B516)

- [x] Given the three close job tests `shape.md` names, then each case is a test of its own with every check it had, and no timeout is raised

## Permissions

- [x] Given a late cancel or Resend refusal of business A's job, when the page shows business B, then the line is gone
- [x] Given a refusal of A's job that comes while the page shows business B, then nothing of it shows

Who sees Cancel job and Resend stays as it is, and the API decides on each call.

## Out of scope

- The phone's part of B598 (the tech page and a bad link)
- A tech share change (B296) that fails after its panel closed
- Files of Calendar, Customers, Team, Money, Notifications, Insights and `features/ui`
