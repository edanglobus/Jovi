# Acceptance: Phone owner sets tech share per job type (B299)

Each line becomes one test with the same words. Tests are written before code. Numbers: business
default 35%; types "AC service call" $150-$250 not set, "Water heater repair" $180-$1,100 at 40%;
techs Dani 35%, Mike 35%, Carlos 40%, unless the line says otherwise.
Traces: design `252:9257`, `252:9341` and README (B299 notes); B298 spec (routes, order, null
clears, 404 for archived or replaced types); V0 acceptance F4 (whole percents 0-100);
product-spec 8.6 (owner only); the B300 web spec (rules); the B187 Owner job sheet (save errors).

## Entry

- [ ] Given a token with `team.manage` for a business, when the Me tab shows, then it has a "Job types" row that opens `/job-types/{businessId}`
- [ ] Given a token with `team.manage` for two businesses, when the row is pressed, then it opens the one with the smaller id
- [ ] Given a token without `team.manage` (a tech), when the Me tab shows, then there is no "Job types" row

## Job types screen

- [ ] Given the screen opens, then `GET /v1/job-types/percents` and `GET /v1/job-types` are asked with the screen's business id
- [ ] Given the reads answer, when the screen shows, then the title is "Job types" and the rows are the percents list's types in its order
- [ ] Given "AC service call" with no percent, when its row shows, then it reads "AC service call" over `$150–$250 · tech's own share`
- [ ] Given "Water heater repair" at 40%, when its row shows, then it reads `$180–$1,100 · tech share 40%`
- [ ] Given a type at 0%, when its row shows, then it reads `tech share 0%` (0 is a percent, only null is each tech's own)
- [ ] Given a type with no price range, or not in the job types answer, when its row shows, then the line under the name has only the share part
- [ ] Given the reads are loading, fail, or the phone is offline, when the screen shows, then the loading, error with retry, or offline state card shows, and retry asks both reads again
- [ ] Given no live job types, when the screen shows, then the empty state "No job types yet" shows

## Tech share sheet

- [ ] Given a row, when it is pressed, then the sheet opens with "Tech share for this job type" and "New jobs of this type use it, unless a job has its own. Closed jobs keep their split."
- [ ] Given the sheet opens, then `GET /v1/members` and `GET /v1/businesses/{businessId}/split` are asked with the business id
- [ ] Given "AC service call" (no percent), when the sheet opens, then "Each tech's own share" is picked and reads `Dani 35% · Mike 35% · Carlos 40%`
- [ ] Given members that are disabled or don't take jobs, when the detail shows, then they are left out
- [ ] Given 5 active techs, when the detail shows, then it names the first 3 and ends with `+2 more`
- [ ] Given no active techs, when the detail shows, then it reads "No techs yet"
- [ ] Given the members read fails, when the sheet shows, then "Each tech's own share" has no detail and the sheet still works
- [ ] Given "Water heater repair" (40%), when the sheet opens, then "Custom for this job type" is picked with `40%` and the hint "Whole percents, 0 to 100"
- [ ] Given a type with no percent and a business default of 35, when Custom is picked, then the stepper starts at 35; the split read failed: at `DEFAULT_TECH_PERCENT`
- [ ] Given Custom at 40, when + is pressed, then 41; when − is pressed, then 39; at 100 + stays 100; at 0 − stays 0
- [ ] Given the pick equals the saved value, when the sheet shows, then Save share is off; a different pick turns it on

## Save

- [ ] Given "AC service call" with Custom 40, when Save share is pressed, then `PUT /v1/job-types/{jobTypeId}/percent` is sent once with the business id and `techPercent` 40
- [ ] Given "Water heater repair" with "Each tech's own share" picked, when Save share is pressed, then `techPercent` null is sent
- [ ] Given the save answers 200, when it ends, then both list reads are asked again, the sheet closes and the row shows the new share
- [ ] Given the save answers 404, when it ends, then the list reads are asked again, the sheet closes and the screen shows "This job type changed. Pick it again."
- [ ] Given the save answers 503 or the network fails, when it ends, then the sheet stays open with the pick and shows "You're offline. Your pick is kept: try again."
- [ ] Given the save answers 403 or another failure, when it ends, then the sheet stays open with the pick and shows "The share wasn't saved. Try again."

## Reuse and text

- [ ] Given Owner job's Tech share sheet (B187), when it uses `ShareChoices` from `@jovi/ui`, then its B187 tests pass unchanged
- [ ] Given the new screen and sheet, then every word comes from `t()` (keys in `src/i18n/en.ts`) and every color and space from `@jovi/ui` tokens

## Permissions

- `listJobTypePercents`, `setJobTypePercent`, `listMembers` and `getBusinessSplit` need
  `team.manage` (owner), checked by the API (B298, B110, B114 and B254 API tests: a tech gets
  403, another business 404). The Me row shows only when the token gives `team.manage`: display
  only
- Business A vs B: the screen sends only its route's business id and the job type ids the API
  answered for it

## Out of scope

- Job type detail page, "usually N h", "Used on N jobs" (needs a job count API)
- Adding, renaming or archiving job types or prices on the phone
- Show to techs per job type (Edan #485)
- Any API, contract or DB change
