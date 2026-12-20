# Acceptance: Tech share row with Change in the web open job drawer (B296)

Each line becomes one test with the same words. Tests are written before code. Web only
(vitest in `apps/web/src/features/jobs`, `features/ui`; team is not touched, PR #516).
Traces: Edan on issue #444, design `web/new-job-edit-money-fixes-erase-and-setup-web`
(`jobs-job-drawer-tech-share-row`, `jobs-job-drawer-tech-share-change`), product-spec F4 and 8.6,
V0 acceptance F4, B65, B187, B245, B298.

## Tech share row

- [ ] Given an open job and an owner with `team.manage`, when the drawer opens, then it shows a Money card "Set when the job is closed" with a Tech share row and a "Change" link
- [ ] Given a job at 40%, when the preview answers, then the Tech share row reads `40%` with no source label
- [ ] Given a job with no percent and a follow percent of 35, when the preview answers, then the row reads `35%` with no source label
- [ ] Given a job quoted $180, when the Money card shows, then the Price row reads `$180`; with no quoted price there is no Price row
- [ ] Given the preview is loading, when the card shows, then the row has no number and no Change
- [ ] Given the preview failed, when the card shows, then it says the tech share couldn't load and Try again asks it again
- [ ] Given a person with `job.view_all` but not `team.manage`, when the drawer of an open job opens, then there is no Money card and no preview is asked
- [ ] Given a done job, when the drawer opens, then it shows the B240 Money card as before and no preview is asked; a canceled job has no Money card
- [ ] Given every `["jobs"]` query reads again, when the drawer is open, then the preview is asked again

## Change

- [ ] Given the row, when the owner presses Change, then the card "Tech share for this job" shows with "Changes this job only. Closed jobs keep the split they closed with." and the footer reads Cancel and Save share
- [ ] Given a job with no percent and a follow percent of 35, when Change opens, then Business default is picked and reads `35%`
- [ ] Given a job at 40%, when Change opens, then Custom for this job is picked at 40%
- [ ] Given Business default picked and a follow percent of 35, when the owner picks Custom for this job, then the stepper starts at 35
- [ ] Given Custom at 40%, when the owner presses + or −, then it moves by one and stops at 0 and 100
- [ ] Given Business default picked, when the card shows, then the stepper does nothing
- [ ] Given the pick equals the saved value, when the card shows, then Save share is off
- [ ] Given Custom at 40%, when the owner presses Save share, then `setJobPercent` is sent once with the job's `businessId` and `jobPercent` 40
- [ ] Given a job at 40%, when the owner picks Business default and saves, then `setJobPercent` is sent with `jobPercent` null
- [ ] Given a save that worked, when it answers, then the change card closes, every `["jobs"]` query reads again and the row shows the new percent
- [ ] Given Save share sending, when the owner presses it again, then nothing more is sent
- [ ] Given the job closed meanwhile, when Save share answers 409 `illegal_status_change`, then the change card closes, it says the job is closed and keeps its split, and every `["jobs"]` query reads again
- [ ] Given the job is gone, when Save share answers 404 `not_found`, then it says the job is no longer available and every `["jobs"]` query reads again
- [ ] Given no connection or another failure, when Save share answers, then the pick stays, a short reason shows and Save share can be pressed again
- [ ] Given a pick, when the owner presses Cancel, X or opens another row, then the change card closes and the next Change starts from the saved value

## Share choice in features/ui

- [ ] Given the share choice from `features/ui`, when Save share builds its body, then Custom sends its whole percent and Business default sends null (team keeps its own copy until PR #516 lands)

## Permissions

- [ ] Given the owner of business A, when they open a job of business A, then the preview and the save send business A's id and the job's id only
- [ ] Given a page business without `team.manage`, when an open job's drawer shows, then no Change and no `setJobPercent` can be sent (display only; the API answers 403 `permission_denied` anyway, B65)
- [ ] Given the preview answers 403 `permission_denied` or 404 `not_found`, when the card shows, then it shows the couldn't-load line and no Change (the API decides; B65 and B187 test business A vs B)

## Out of scope

- **Price as the job type's range** ("$180 to $420" in the design): the job detail has no job
  type id or range, so the row shows the quoted price as phone S.4. Showing the range needs an
  API field. Product question for Edan
- **Job card layout** of the design (Accepted by · not started, When, Customer, Technician in one
  card) and the **Edit job** footer button: B273, not this item
- **Split lines** (Job less parts, Tech gets, Business keeps) in the change card: the phone sheet
  has them, the web design does not
- **Source label** (job type, tech or business) after the percent or in the first choice (Edan
  #444: no). The choice keeps the design's words "Business default"
- **Setting the percent at create** (Edan #444: no)
- Changing a done job's percent: B260, unchanged
