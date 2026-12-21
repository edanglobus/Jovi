# Acceptance: Close photo (B67)

Each line becomes one test with the same words (vitest, pure TS, fake `PhotoPicker`, fake
`PhotoDevice`, fake senders). Tests are written before code. Sources: product spec F4, F15, 8;
design 251:8834, 251:8904, 251:8965.

## Pick

- [ ] Given Check and close with no photo, when the tech opens Add a photo, then the sheet offers Take a photo and Choose from photos, and no Remove photo
- [ ] Given the tech takes a photo, when it is picked, then it is shrunk and kept on the phone and the step shows Photo added with its size in KB
- [ ] Given the tech chooses a photo from photos, when it is picked, then it is shrunk and kept on the phone and the step shows Photo added
- [ ] Given a photo is picked, when it is kept, then nothing is added to the action list yet
- [ ] Given the tech cancels the camera or the photo list, when it closes, then the step stays as it was
- [ ] Given camera or photo access is refused, when the tech picks, then the step shows `photo_no_permission` and the job can still close without a photo
- [ ] Given a build without the photo picker, when the tech picks, then the step shows `photo_needs_update`
- [ ] Given the picked photo is too big or can't be read, when it is prepared, then the step shows `photo_too_big` or `photo_unreadable` and nothing is kept
- [ ] Given a photo is picked, when it is kept or can't be kept, then the picker's copy is deleted (it may hold the place it was taken)
- [ ] Given the camera or the photo list fails, when the tech picks, then the step shows `photo_unreadable` and the old kept file is deleted
- [ ] Given a kept photo of 194,560 bytes, when its line is shown, then it reads "Tap to see it · 190 KB"

## One photo per close

- [ ] Given a photo was added, when the tech opens Change, then the sheet also offers Remove photo
- [ ] Given a photo was added, when the tech picks another, then the new photo replaces it and the old kept file is deleted
- [ ] Given a photo was added, when the tech removes it, then the step shows Add a photo again and the kept file is deleted
- [ ] Given a photo was added, when the tech leaves the close screen without closing, then the kept file is deleted
- [ ] Given the mode is Customer canceled, when the close screen shows, then there is no Add a photo row

## Close with a photo

- [ ] Given a photo was added and the phone is online, when the tech closes the job, then the photo is sent before the close and the Closed summary shows
- [ ] Given a photo was added, when the tech closes the job, then exactly one photo is in the action list for that job, under `business_id/job_id/` by B170
- [ ] Given a photo was added and its upload can't reach Storage, when the tech closes the job, then the close is saved behind the photo and the Saved card shows
- [ ] Given a photo of this job still waits in the action list, when a close is sent, then the close is saved behind it, not sent first
- [ ] Given the photo is set aside as not sent, when the round ends, then the close is sent and the photo shows in OutboxBar as not sent
- [ ] Given no photo was added, when the tech closes the job, then the close is sent exactly as before

## Photo lost at close

- [ ] Given a build without the shrinker, when the tech closes with a photo, then the answer is `photo_needs_update` with a plain message and the step shows that code
- [ ] Given the close answer is not a photo error, or no photo was sent, when the step is told, then no photo code shows

## Offline

- [ ] Given a photo was added and the split preview is offline, when Check and close shows, then the card reads "Waits to upload · 190 KB" and the offline note shows
- [ ] Given no photo and the split preview is offline, when Check and close shows, then the photo offline note does not show
- [ ] Given a close and its photo were saved offline, when the phone is back online, then a round sends the photo, then the close, each once

## Permissions

- [ ] Given a photo was saved for business A, when the signed-in person switches to business B, then the photo is not sent under business B (`sameBusiness`, B171)
- [ ] Given the job was handed to another tech before the photo was sent, when the round sends it, then B170 answers 404 and the photo shows as not sent while the close follows its own answer

## Out of scope

- Owner or tech viewing a close photo later on the job detail or history (uses B170's read link):
  no approved design yet; a later row once the screen is drawn
- More than one photo, before/after photos, photos on a canceled close (roadmap: later)
- A server cap of one photo per job
- Cleanup of kept files left by an app killed mid-close
- Uploading while the app is closed (F15 is met by rounds, as in B171)
