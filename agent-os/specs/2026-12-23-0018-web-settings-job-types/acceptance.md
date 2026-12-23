# Acceptance: web Settings, Job types (B475)

Each line becomes one test with the same words. Tests are written before code.

## Table

- [ ] Given Settings, then the tabs are Business, Job types, My account, Help, and Job types opens `/settings/job-types` with Settings marked in the sidebar
- [ ] Given job types, then the table shows them in the API's order with name, usual price and tech share
- [ ] Given prices of $120 and $250, then "$120 to $250"; only a lowest, "From $120"; only a highest, "Up to $250"; both $120, "$120"; none, Add price
- [ ] Given a default of 35%, a type with 25% and one with none, then the first says "25%" and "Own share", the other "35%" and "Business default"
- [ ] Given a type with 0%, then it says "0%" and "Own share", not the default
- [ ] Given the table, then a line says techs with a set share keep it where a row says Business default
- [ ] Given the list is loading, then a loading state shows; given it fails, then Try again reads it again
- [ ] Given the percents fail or have no line for a type, then its share says it couldn't load, never "Business default"; name and prices still work
- [ ] Given only the business default fails, then own shares show and the others say "Business default" with no number
- [ ] Given no job types, then "No job types yet" shows with Add job type
- [ ] Given a window under 900 px, then each job type is a card and nothing scrolls sideways

## One job type

- [ ] Given a row is pressed, then the panel opens dimmed, titled with the name, with the saved name, prices and share; closing gives the focus back to the row
- [ ] Given Add price is pressed, then the same panel opens with the focus in the first price
- [ ] Given a changed name, when Save is pressed, then one `editJobType` sends only `{ businessId, name }`, the panel closes and the row shows it
- [ ] Given a price is emptied, when Save is pressed, then it is sent as null
- [ ] Given nothing changed, when Save is pressed, then nothing is sent and the panel closes
- [ ] Given typed text, when the dimmed page is pressed, then the panel and the text stay; Cancel, X or Escape closes it and sends nothing
- [ ] Given an empty name, one over 60 characters, a wrong or too high price, or from above to, when Save is pressed, then the line shows under its field and nothing is sent
- [ ] Given the API answers `job_type_name_taken`, then the line shows under the name and the text stays
- [ ] Given a save on its way, then a second press sends nothing, the fields are read-only and the panel stays open
- [ ] Given a save fails or there is no connection, then the panel stays open with the text and says so
- [ ] Given a lost answer to an edit, when Save is pressed again and the API answers 404, then the list is read again: the same `key` with the typed values counts as saved, else the panel says it changed or is no longer offered
- [ ] Given a background read brings new values, then the typed text does not change

## Tech share

- [ ] Given a type with no own share, then Business default is picked and says "35% now", and techs with a set share keep theirs
- [ ] Given Own share is picked, then the percent starts at the default, and it says it also counts for techs with a set share
- [ ] Given either choice, then it says it counts for jobs closed from now on and a job with its own share keeps it
- [ ] Given 25% is typed, when Save is pressed, then one `setJobTypePercent` sends 25 and no `editJobType` is sent
- [ ] Given an own share of 25%, when Business default is picked and saved, then null is sent and the row says "Business default"
- [ ] Given an own share equal to the default is saved, then the number is sent and the row says "Own share"
- [ ] Given blank, "37.5", "-1" or "101", when Save is pressed, then the line asks for a whole percent from 0 to 100 and nothing is sent
- [ ] Given a new name and a new share, when the edit answers a new id, then the share is sent to the new id
- [ ] Given the edit is saved and the share fails, then the panel says which was saved, and Save again sends only the share
- [ ] Given the type's percent couldn't be read, then the panel says so with Try again in place of the choices, and Save never sends a share

## Add

- [ ] Given Add job type is pressed, then the same panel opens empty on Business default, with no Stop offering
- [ ] Given a name and prices, when Save is pressed, then `addJobType` sends them with icon `wrench` and 60 minutes, no share is sent, and the new row is last
- [ ] Given an own share, then it is sent by `setJobTypePercent` to the added id
- [ ] Given a try with no answer, when Save is pressed again with the same text, then the same Idempotency-Key is sent
- [ ] Given a refused name, when another name is saved, then the same key is sent and it is added
- [ ] Given the API answers `idempotency_key_reused`, then the panel says the first try was saved, the list is read again and Save is off
- [ ] Given the add is saved and the share fails, when Save is pressed again, then no second add is sent, only the share
- [ ] Given the panel is closed and Add job type is pressed again, then it is empty and has a new key
- [ ] Given `job_types_full`, then the panel says the business has the most job types it can have

## Stop offering

- [ ] Given Stop offering this job type, then a dialog asks first and nothing is sent; Keep it or Escape closes only the dialog
- [ ] Given the dialog, then it says new jobs can't use it, open and past jobs keep it, and to offer it again it must be added again
- [ ] Given a type with custom fields, then it also says they don't come back; given none, then not
- [ ] Given Stop offering, when pressed twice, then one `archiveJobType` is sent, the dialog and the panel close, the row is gone and the focus is on Add job type
- [ ] Given it fails, then the dialog stays and says so
- [ ] Given a 404, then the list is read again: a type that is gone closes the panel, one that is still there says it changed

## Get started

- [ ] Given Get started's first step, then it opens `/settings/job-types`, not setup
- [ ] Given Settings would show another business than the card's, then the step has no button
- [ ] Given a saved name, price, share, add or stop here, when Today opens, then Get started is read again from the API
- [ ] Given Save with nothing changed, then no write is sent, so the step stays as the API says

## Setup keeps its own

- [ ] Given `/setup/job-types`, then every test of B285 and B300 passes unchanged, but for the import and word keys of the moved checks

## Permissions

- [ ] Given a person without `business.manage`, then the Job types tab is not shown, `/settings/job-types` shows My account, and no job type is read
- [ ] Given `business.manage` but not `team.manage` in this business, then no share column, line or choice shows, and `listJobTypePercents`, `getBusinessSplit` and `setJobTypePercent` are never called
- [ ] Given two businesses, then every read and save names the one shown, never the other

## Out of scope

- Icon, length, custom fields and order of a job type; turning one back on; a list of stopped ones (no route)
- The example money of a share, and naming the techs with a set share (Business tab, B474)
- Setup's new steps (B322, B472), its Continue counting with no change (B471), phone (B476)
- New job, the job panel, the Notifications tab, the header's v4 look (B348)
- Choosing between two businesses on the web
