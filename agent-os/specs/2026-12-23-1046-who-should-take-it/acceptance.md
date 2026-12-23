# Acceptance: "Who should take it?" on the phone (B377)

Each line becomes one test with the same words. (P) = from the parent spec
`../2026-12-22-0900-ux-review/acceptance.md`, "Assign a tech on the phone".

## Opening it

- [ ] Given a job with no tech, when Assign is tapped on Today or Jobs, then "Who should take it?" opens (P)
- [ ] Given an accepted, on the way, arrived, done or canceled job, then it has no Assign button
- [ ] Given an open job in Jobs, when the row is tapped beside Assign, then Owner job still opens
- [ ] Given the feature's door, then a plain test loads it without React Native

## The list

- [ ] Given the techs, then free ones come first and busy ones show the clash time (P)
- [ ] Given a free tech, then the line says "Free at 3:00 · 1 job today"; for a "now" job "Free now"; for
      another day "1 job that day"
- [ ] Given a tech with two clashes, then the busy time runs from the first start to the last end
- [ ] Given a clash from 11:30 AM to 12:30 PM, then both AM and PM show
- [ ] Given the subtitle, then it says customer, job type, time and length on the business clock;
      without a customer name it starts at the job type
- [ ] Given a tech who takes no offers, then the row says so and still has Assign
- [ ] Given a tech who has the offer or declined it, then the row says so

## Assign

- [ ] Given a free tech, when Assign is tapped, then `assignJob` is sent once with `allowOverlap` false,
      and the sheet closes
- [ ] Given a busy tech is picked, then the overlap question shows before the job is assigned (P)
- [ ] Given the overlap question, when "Assign to Dani anyway" is tapped, then the same call goes with
      `allowOverlap` true; when "Pick another tech" is tapped, then nothing is sent
- [ ] Given a tech who became busy after the list was read, then the overlap question still shows
- [ ] Given the picked tech can't take jobs now, then the sheet says so and the list reads again

## Offer to all free techs

- [ ] Given Offer to all free techs, then only free techs get the offer (P)
- [ ] Given free techs who are the person themselves, declined, were refused or take no offers, then
      they are not in `techIds` and not in the button's count
- [ ] Given one, two or three techs to ask, then the button says "Offer to the free tech", "Offer to
      both free techs" or "Offer to all 3 free techs"
- [ ] Given a 400 for one tech, then that tech is marked and the next tap leaves them out

## States

- [ ] Given the first read, then "Loading techs…" shows
- [ ] Given no tech in the business, then "No tech can take jobs yet." shows and no offer button
- [ ] Given every tech is busy, then the list shows, with no offer button and a line that says why
- [ ] Given the read failed, then the error and Try again show; offline, "You're offline" shows
- [ ] Given only the takes no offers list failed, then the techs still show
- [ ] Given someone took the job before the sheet opened, or while it was open (409 `job_not_open`), then
      it says who has it now, with no Assign and no offer button
- [ ] Given the job was closed or canceled, then it says the job is closed
- [ ] Given no answer to an assign or an offer, then the list stays and Try again sends the same call
- [ ] Given two quick taps, then one call is sent
- [ ] Given the sheet was swiped away while sending, then a success reads the screens again and a
      failure shows one alert that names the job and no tech
- [ ] Given it worked, then every read on screen runs again

## Permissions

- [ ] Given a person without `job.assign`, then the sheet can't be opened: no button, and the route by
      itself shows "This job is no longer there." and calls nothing (P)
- [ ] Given `job.assign` in business A only, then a job of business B has no Assign button
- [ ] Given a 403 or 404, then no tech name stays on the sheet

## Screen reader and motion

- [ ] Given `SheetPage`, then its title is a heading and comes first
- [ ] Given a row, then its button is read "Assign to Carlos Mendez"
- [ ] Given a result or a failure, then it is read aloud
- [ ] Given a call on its way, then the pressed button is read as busy and the others as off
- [ ] Given Reduce Motion, then buttons don't shrink and `SheetPage` moves nothing by itself

## Shared rules

- [ ] Given the web's job panel, then it uses the shared rules and every one of its tests passes unchanged

## Out of scope

- Moving a taken job to another tech (`takeBackJob`), an Assign button on Owner job
- Today and Jobs in the v4 look (B352, B505), the calendar (B506)
- Undo after an offer, live updates while the sheet is open (the API refuses a taken job)
- New job's own Pick techs step
