# Acceptance: Owner job notices open the job (B584)

Each line becomes one test with the same words (vitest). The source is in brackets: `VA`
v0-acceptance, `901` its reviews, `default` an autopilot default in `shape.md`.

## What a notice opens

Each line holds for the inbox row and for the push.

- [ ] Given an owner, when a `job_taken`, `job_not_taken`, `job_handed_back`, `job_stuck` or `job_added` notice is tapped, then Owner job opens for that job and business [VA F17]
- [ ] Given an owner, when a `job_closed` or `fix_requested` notice is tapped, then Past job opens for that job and business [VA F17]
- [ ] Given an `evening_summary` or a notice of an unknown kind with a job, when it is tapped, then Today opens, as before [B511]
- [ ] Given a tech notice, a failed email or an estimate answer, when it is tapped, then it opens the same screen as before [B389]
- [ ] Given Past job of that job is on top, when a `job_closed` push is tapped, then it replaces that screen [B389]

## Owner job when the notice is old

- [ ] Given a job that is done, when Owner job opens, then Past job of the same job and business takes its place, also when the tech share read is refused [VA F17]
- [ ] Given a job that is canceled, when Owner job opens, then it says "This job was canceled" and has no Try again [default]
- [ ] Given an owner on Owner job who closes the job, when they come back from the close page, then Past job of that job is there [B522]
- [ ] Given the Tech share sheet is open on a job that is done by now, when Save share is refused, then it goes back with its words and Past job does not open [B187]
- [ ] Given an open job that waits for a tech, when Owner job shows, then Assign opens "Who should take it?" for that job and business [default]
- [ ] Given a job a tech has, when Owner job shows, then there is no Assign [default]

## Refused reads

- [ ] Given the inbox shows rows, when a re-read answers 403 or 404, then the rows are gone and the failed words show with Try again [901]
- [ ] Given a refused inbox, when the next read gets no answer, then the old rows do not come back [901]
- [ ] Given two pages of rows, when the second page answers 403 or 404, then no row shows and no further page is asked [901]
- [ ] Given the settings show switches, when a re-read answers 403 or 404, then the switches are gone and the failed words show with Try again [901]
- [ ] Given a switch is being saved, when a re-read is refused before the save answers, then the switches do not come back [901]
- [ ] Given rows or switches, when a re-read fails with 500 or no connection, then they stay [as today]
- [ ] Given a refused settings read, when My schedule shows, then it opens and has no reminder line for that business [shared key]

## You hear from us when

- [ ] Given someone with `job.assign` but not `job.view_all`, when nothing is in the inbox, then "A tech takes a job" and "A tech gives a job back" show, and not "A job is closed" [901]
- [ ] Given someone with `job.view_all` but not `job.assign`, when nothing is in the inbox, then of the owner rows only "A job is closed" shows [901]
- [ ] Given `job.view_all` in one business and `balance.view_all` only in another, when nothing is in the inbox, then "A job is closed" says nothing about an amount; with both in one business it does [901]
- [ ] Given an owner, when nothing is in the inbox, then all five rows show in the order of before [B354]

## Permissions

- [ ] Given someone without `job.view_all` in the notice's business, when an owner notice is tapped, then Today opens, also when they hold it in another business [VA Security]
- [ ] Given someone with `job.view_all` but not `team.manage` there, when a `job_taken` notice is tapped, then Today opens; a `job_closed` one opens Past job [as the Jobs tab]
- [ ] Given someone without `job.assign`, when Owner job shows a job that waits for a tech, then there is no Assign [display only: the API checks]

## Out of scope

- Which switches the settings show per permission (they go by audience)
- Web notices, new push fields, a status in the push, real phones (B326)
- Owner job in the v4 look, and other dispatch buttons on it
