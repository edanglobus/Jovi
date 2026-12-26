# Acceptance: phone job types, edit, add, stop (B582)

Each line becomes one test with the same words. Tests are written before code.

## Shared rules

- [x] Given the web's Settings and setup, then every job type test of B475, B322 and B552 passes unchanged, but for imports and codes in place of text keys
- [x] Given an empty name, one over 60 characters, a price that is not money, one over the limit, or from above to, then the check answers its code; blank prices are fine
- [x] Given an edit the client never sent (`isUnsent`), then it says it didn't save, not to check the connection, and nothing is unsure
- [x] Given a share the client never sent (`isUnsent`), then it says the share didn't save, never that it may have been saved
- [x] Given the client's own `validation_failed`, then nothing is unsure
- [x] Given no answer or a 2xx that can't be read, then it is unsure and says to check the connection
- [x] Given a 5xx, then it is unsure and says it didn't save; given a 4xx, then nothing is unsure

## The list

- [x] Given prices of $150 and $250, then "$150–$250"; only a lowest, "From $120"; only a highest, "Up to $250"; both $120, "$120"; none, only the share part
- [x] Given job types, or none yet, then Add job type shows under them; while loading, failed or offline it does not

## Change

- [x] Given a row is pressed, then the sheet opens titled with the name, with the saved name, prices and share
- [x] Given a changed name, when Save is pressed, then one `editJobType` sends only `{ businessId, name }`, the sheet closes and the list is read again
- [x] Given a price is emptied, when Save is pressed, then it is sent as null
- [x] Given nothing changed, when Save is pressed, then nothing is sent and the sheet closes
- [x] Given a wrong name or price, when Save is pressed, then the line shows under its field and nothing is sent
- [x] Given `job_type_name_taken`, then the line shows under the name and the text stays
- [x] Given a new name and a new share, when the edit answers a new id, then the share is sent to the new id
- [x] Given the edit is saved and the share fails, then the sheet says which was saved, and Save again sends only the share
- [x] Given only the share is changed, then one `setJobTypePercent` is sent and no `editJobType`; "Each tech's own share" sends null
- [x] Given a save fails or gets no answer, then the sheet stays open with the text and says so
- [x] Given a lost answer to an edit, when Save is pressed again and the API answers 404, then the list is read again: the same `key` with the typed values counts as saved, else the sheet says it changed or is no longer offered, and Save is off
- [x] Given a save on its way, then a second press sends nothing, the fields are locked and the sheet stays open
- [x] Given a save on its way (`disabled`), then the choices, − and + look and are off, and a press does nothing
- [x] Given a background read brings new values, then the typed text does not change

## Add

- [x] Given Add job type is pressed, then the sheet opens empty on "Each tech's own share", with no Stop offering
- [x] Given a name and prices, when Save is pressed, then `addJobType` sends them with icon `wrench` and 60 minutes, and no share is sent
- [x] Given a custom share, then it is sent to the added id; when that fails, Save again sends only the share
- [x] Given a try with no answer, when Save is pressed again, then the same Idempotency-Key is sent; a sheet opened again has a new key
- [x] Given `idempotency_key_reused`, then the sheet says the first try was saved, the list is read again and Save is off
- [x] Given `job_types_full`, then the sheet says the business has the most job types it can have

## Stop offering

- [x] Given Stop offering this job type, then a dialog asks first and nothing is sent; Keep it or Android back closes only the dialog
- [x] Given the dialog, then it says new jobs can't use it, open and past jobs keep it, and it must be added again to offer it; with custom fields, also that they don't come back
- [x] Given Stop offering, when pressed twice, then one `archiveJobType` is sent, the dialog and the sheet close and the list is read again
- [x] Given it fails, then the dialog stays and says so
- [x] Given a 404, then the list is read again: a type that is gone closes the sheet, one that is still there says it changed

## Around it

- [x] Given an edit, add, share or stop that worked or may have worked, then the job type list, New job's job types and Get started of that business are read again
- [x] Given the sheet was closed or the person signed out before a slow answer, then nothing of the business is written to the cache
- [x] Given someone else signed in while the name was saved, or no one is signed in any more, then the share is not sent and the end says so
- [x] Given someone else signed in while the list was read again, then the edit is not sent a second time
- [x] Given `team.manage` but not `business.manage`, then the sheet has only the share and Save, there is no Add job type, and `addJobType`, `editJobType` and `archiveJobType` are never called
- [x] Given two businesses, then every read and write names the one that is open
- [ ] Given the sheet's new parts, then every field and button has a label for the screen reader, and the fields stay above the keyboard (checked on the device or web build)
- [x] Given the PR's phone bundle, then the phone stays under its size limit of 5,930,000 bytes on iOS and Android (the first guess of 12 KB was wrong, measured +19.9 KB on iOS, +20.3 KB on Android); CI checks it too
