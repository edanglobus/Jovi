# Acceptance: "Who should take it?" on the phone (B377)

Each line becomes one test with the same words. (P) = from the parent spec
`../2026-12-22-0900-ux-review/acceptance.md`, "Assign a tech on the phone".

## Opening it

- [x] Given a job with no tech, when Assign is tapped on Today or Jobs, then "Who should take it?" opens (P)
- [x] Given an accepted, on the way, arrived, done or canceled job, then it has no Assign button
- [x] Given an open job in Jobs, when the row is tapped beside Assign, then Owner job still opens
- [x] Given the feature's door, then a plain test loads it without React Native

## The list

- [x] Given the techs, then free ones come first and busy ones show the clash time (P)
- [x] Given a free tech, then the line says "Free at 3:00 · 1 job today"; for a "now" job "Free now"; for
      another day "1 job that day"
- [x] Given a tech with two clashes, then the busy time runs from the first start to the last end
- [x] Given a clash from 11:30 AM to 12:30 PM, then both AM and PM show
- [x] Given the subtitle, then it says customer, job type, time and length on the business clock;
      without a customer name it starts at the job type
- [x] Given a tech who takes no offers, then the row says so and still has Assign
- [x] Given a tech who has the offer or declined it, then the row says so

## Assign

- [x] Given a free tech, when Assign is tapped, then `assignJob` is sent once with `allowOverlap` false,
      and the sheet closes
- [x] Given a busy tech is picked, then the overlap question shows before the job is assigned (P)
- [x] Given the overlap question, when "Assign to Dani anyway" is tapped, then the same call goes with
      `allowOverlap` true; when "Pick another tech" is tapped, then nothing is sent
- [x] Given a tech who became busy after the list was read, then the overlap question still shows
      and the list reads again, so that tech no longer shows as free
- [x] Given the picked tech can't take jobs now, then the sheet says so and the list reads again

## Offer to all free techs

- [x] Given Offer to all free techs, then only free techs get the offer (P)
- [x] Given free techs who are the person themselves, declined, were refused or take no offers, then
      they are not in `techIds` and not in the button's count
- [x] Given one, two or three techs to ask, then the button says "Offer to the free tech", "Offer to
      both free techs" or "Offer to all 3 free techs"
- [x] Given a 400 for one tech, then that tech is marked and the next tap leaves them out

## States

- [x] Given the first read, then "Loading techs…" shows
- [x] Given no tech in the business, then "No tech can take jobs yet." shows and no offer button
- [x] Given every tech is busy, then the list shows, with no offer button and a line that says why
- [x] Given the read failed, then the error and Try again show; offline, "You're offline" shows
- [x] Given only the takes no offers list failed, then the techs still show
- [x] Given someone took the job before the sheet opened, or while it was open (409 `job_not_open`), then
      it says who has it now, with no Assign and no offer button
- [x] Given the job was closed or canceled, then it says the job is closed
- [x] Given no answer to an assign or an offer, then the list stays and Try again sends the same call
- [x] Given two quick taps, then one call is sent
- [x] Given it worked, then every button stays off until the sheet is closed
- [x] Given the sheet's screen closes and opens again with the same flow, then results still show on it
- [x] Given the sheet was swiped away while sending, then a success reads the screens again and a
      failure shows one alert that names the job and no tech
- [x] Given it worked, then every read on screen runs again

## Permissions

- [x] Given a person without `job.assign`, then the sheet can't be opened: no button, and the route by
      itself shows "This job is no longer there." and calls nothing (P)
- [x] Given `job.assign` in business A only, then a job of business B has no Assign button
- [x] Given a 403 or 404, then no tech name stays on the sheet

## Screen reader and motion

- [x] Given `SheetPage`, then its title is a heading and comes first
- [x] Given a row, then its button is read "Assign to Carlos Mendez"
- [x] Given two open jobs of one type on Today, then their Assign buttons are read with the job number
- [x] Given a result or a failure, then it is read aloud
- [x] Given a call on its way, then the pressed button is read as busy and the others as off
- [x] Given Reduce Motion, then buttons don't shrink and `SheetPage` moves nothing by itself

## Shared rules

- [x] Given the web's job panel, then it uses the shared rules and every one of its tests passes unchanged

## Out of scope

- Moving a taken job to another tech (`takeBackJob`), an Assign button on Owner job
- Today and Jobs in the v4 look (B352, B505), the calendar (B506)
- Undo after an offer, live updates while the sheet is open (the API refuses a taken job)
- New job's own Pick techs step
