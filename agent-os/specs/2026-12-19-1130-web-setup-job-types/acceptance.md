# Acceptance: Web Setup step 2, job types and typical price ranges (B285)

Source: backlog row B285, product-spec F18, 6 Flows (owner setup: job types) and 8.5 (pack
"loaded at signup, fully editable", price ranges per business), V0 acceptance F18 ("sees ready
job types from the trade pack"), edit job types spec `2026-12-15-2100-edit-job-types` (B112),
design Setup / Job types & prices / Step 2 (154:9180).

## From step 1

- [x] Given setup step 1 with good fields, when "Continue" saves the business and its phone, then `/setup/job-types` shows, not the web home
- [x] Given setup step 1, when it shows, then its subtitle is "Step 1 of 2 · Used on emails and receipts your customers get."

## Page

- [x] Given an owner on `/setup/job-types`, when the page shows, then it has "Job types & prices", "Step 2 of 2 · Ready from your trade pack. Edit any line.", the columns "Job type" and "Typical price", "+ Add a job type" and "Continue", inside the workspace sidebar
- [x] Given the business's live job types, when the page shows, then `GET /v1/job-types` is asked with the business id and there is one row per job type in the answered order, each with its name and its min and max price as dollars (blank when null)
- [x] Given job types are being read, when the page shows, then a loading state shows; given the read fails, then an error state with a retry shows
- [x] Given a signed-in person whose token holds no business with `business.manage`, when `/setup/job-types` opens, then the web home shows and no job type call is made

## Edit and add

- [x] Given a row, when its name or prices are typed, then only that row changes on screen and no API call is made before "Continue"
- [x] Given "+ Add a job type" is pressed, when the table shows, then a new empty row is under the last one with the name box focused
- [x] Given an empty name, a name over 60 characters, a price that is not money, a price over `MAX_QUOTED_PRICE_CENTS`, or a min above the max, when "Continue" is pressed, then each such row shows its line at once and no API call is made
- [x] Given a new row with no name and no prices, when "Continue" is pressed, then it is skipped and no line shows

## Continue

- [x] Given nothing was changed, when "Continue" is pressed, then the web home shows and no write call is made
- [x] Given a renamed row and a changed price on another row, when "Continue" is pressed, then `PATCH /v1/job-types/{jobTypeId}` is sent once per changed row, in table order, with the business id and only the changed fields (prices in cents, blank as null), then the web home shows
- [x] Given a new row named "Rekey" priced "$80" to "$120", when "Continue" is pressed, then `POST /v1/job-types` gets the business id, the name, icon `wrench`, 60 minutes, 8000 and 12000 cents and an Idempotency-Key, after the edits, then the web home shows
- [x] Given `PATCH` answers 409 `job_type_name_taken` for a row, when it shows, then that row says "Another job type has this name.", the page stays and every typed value is kept
- [x] Given `PATCH` answers 400 with path `priceMinCents`, when it shows, then that row shows the min above max line
- [x] Given a write answers 400 with path `name` or `priceMaxCents`, when it shows, then that row shows the name too long or price too high line, not the retry line
- [x] Given a name of 60 UTF-16 units (as the API counts, emoji count 2), when "Continue" is pressed, then it passes; 61 shows the too long line
- [x] Given `POST` answers 409 `job_types_full`, when it shows, then a page line says the business has the most job types it can have
- [x] Given a write answers 403, 404, 503 or the network fails, when "Continue" is pressed, then the retry line shows and the page stays with every typed value
- [x] Given the first row saved and the second failed, when "Continue" is pressed again, then only the second row (and later ones) is sent, a new row again with the same Idempotency-Key
- [x] Given `PATCH` answers a job type with a new id (jobs use the old one), when that row is changed again and saved, then the new id is used
- [x] Given a save is running, when "Continue" is pressed again, then no second call is made

## Text and styles

- [x] Given the step 2 page, then every word comes from `t()`, no trade name is written in the code, and every color from a `tokens.css` variable

## Permissions

- `listJobTypes` is open to any member; `addJobType` and `editJobType` need `business.manage`,
  which the new owner holds. The web picks the business and the redirect from the token for
  display only; the API checks every call (existing API tests: a tech gets 403, another
  business's job type answers 404)
- Business A vs B: the page sends only the business id from the token and the job type ids
  `listJobTypes` answered for it

## Out of scope

- Tech share per job type (no API; product-spec 10 open question "percent per tech or per job
  type?"): product question for Edan, [#485](https://github.com/edanglobus/jovi/issues/485)
- Show to techs per job type (no API; no rule for what hiding means): product question for Edan,
  [#485](https://github.com/edanglobus/jovi/issues/485)
- The design's breadcrumb "Workspace / Job types & prices": the web shell has no breadcrumbs yet
- Step 3, invite first technician; archive, icon, length or custom fields of a job type here
- Any API, contract or DB change; the sidebar marking Settings for this path
