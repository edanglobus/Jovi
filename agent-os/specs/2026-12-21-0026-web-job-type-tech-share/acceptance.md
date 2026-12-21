# Acceptance: Web Setup job types "Tech share" column (B300)

Each line becomes one test with the same words. Tests are written before code. Numbers: business
default 35%, "Rekey" 40%, other types not set, unless the line says otherwise.

## Column and read

- [x] Given an owner (`team.manage`) on `/setup/job-types`, when the page shows, then the table has a "Tech share (optional)" column and the line "Tech share is optional. Empty means each tech's own share, or the business default (35%). Clear empties it. A single job can still get its own share." is under it
- [x] Given `listJobTypePercents` answers 40 for "Rekey" and null for the others, when the page shows, then the "Rekey" box holds `40%` with a Clear link, and the other boxes are empty with the placeholder "Tech's own" and no Clear
- [x] Given the page shows, then `GET /v1/job-types/percents` and `GET /v1/businesses/{businessId}/split` are asked with the page's business id
- [x] Given the percents read fails, when the page shows, then the error state with a retry shows, and retry asks job types and percents again
- [x] Given the split read fails, when the page shows, then the info line shows without the default percent and the table still shows
- [x] Given a business in the token without `team.manage` (but with `business.manage`), when the page shows, then there is no Tech share column, no info line, and no percents or split call

## Edit and check

- [x] Given the "Rekey" box, when Clear is pressed, then the box is empty, Clear hides, and no API call is made
- [x] Given a box, when `45` or `45%` is typed, then it counts as 45
- [x] Given a box with `37.5`, `140`, `-1` or `abc`, when Continue is pressed, then the row shows "Whole percent, 0 to 100" under the box, with any other row lines at once, and no API call is made
- [x] Given a new row with only a percent typed, when Continue is pressed, then it shows the name missing line and no API call is made

## Continue

- [x] Given no percent changed, when Continue is pressed, then no `setJobTypePercent` call is made
- [x] Given "Rekey" cleared and another type set to 45, when Continue is pressed, then `PUT /v1/job-types/{jobTypeId}/percent` is sent once per changed row, in table order, with the business id and `techPercent` null and 45, then setup step 3 shows
- [x] Given a renamed row whose edit answers a new id, and its percent changed, when Continue is pressed, then the percent is sent after the edit, on the new id
- [x] Given a renamed row whose edit answers a new id and its percent unchanged, when Continue is pressed, then no percent call is made for it
- [x] Given a new row "Rekey 2" with 30, when Continue is pressed, then its percent is sent after `addJobType`, on the id `addJobType` answered; a new row with an empty box sends no percent
- [x] Given `setJobTypePercent` answers 400 with path `techPercent`, when it shows, then that row shows "Whole percent, 0 to 100" and the page stays
- [x] Given `setJobTypePercent` answers 403, 404, 503 or the network fails, when Continue is pressed, then the retry line shows and the page stays with every typed value
- [x] Given the first percent saved and the second failed, when Continue is pressed again, then only the second (and later ones) is sent

## Text and styles

- [x] Given the page, then every new word comes from `t()` and every color from a `tokens.css` variable

## Permissions

- `listJobTypePercents`, `setJobTypePercent` and `getBusinessSplit` need `team.manage` (owner),
  checked by the API (B298 and B110 API tests: a tech gets 403, another business 404). The
  column shows only when the token gives `team.manage` for the page's business: display only
- Business A vs B: the page sends only its business id and the job type ids the API answered for it

## Out of scope

- "Usual length" column, breadcrumbs, pack name in the subtitle (B285 decisions)
- Show to techs per job type (Edan #485); phone owner percent per job type (B299)
- Any API, contract or DB change
