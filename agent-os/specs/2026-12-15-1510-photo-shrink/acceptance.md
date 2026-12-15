# Acceptance: Photo shrink before upload (B171)

Each line becomes one test with the same words (vitest, pure TS, fake `PhotoDevice` and fake
senders). Tests are written before code.

## Shrink

- [ ] Given a 4032 x 3024 photo, when it is prepared, then it is shrunk to 1600 x 1200 as JPEG with quality 0.7
- [ ] Given a 3024 x 4032 photo, when it is prepared, then it is shrunk to 1200 x 1600
- [ ] Given a 4000 x 3001 photo, when its size is worked out, then the long edge is exactly 1600 and both sides are whole pixels
- [ ] Given a 1200 x 900 photo, when it is prepared, then it keeps 1200 x 900 and is still saved again as JPEG
- [ ] Given a HEIC or PNG photo, when it is prepared, then the kept file is `image/jpeg`
- [ ] Given a prepared photo, when it is kept, then its `sha256` is the hex hash of the kept bytes and `sizeBytes` is their length
- [ ] Given a prepared photo, when it is kept, then it is in the person's photo folder named by its attachment id and the shrinker's cache file is removed
- [x] Given a cache uri other than the exact one the shrinker returned (another file, a `..` step), when it is removed, then it is not deleted
- [ ] Given a prepared photo over the `job-media` limit, when it is saved, then the answer is `photo_too_big` and nothing is kept or queued
- [ ] Given the action list can't be saved (locked keychain), when a photo is saved, then the answer is `photo_not_saved` and no kept file is left
- [x] Given a build without the shrinker, when a photo is saved, then the answer is `photo_needs_update` with the app's words for it

## Metadata removed

- [ ] Given a JPEG with an EXIF segment holding GPS, when it is cleaned, then no APP1 (EXIF or XMP), APP13 or comment segment is left and the image data is byte for byte the same
- [ ] Given a JPEG with APP0, APP2 and APP14 segments, when it is cleaned, then those segments are kept
- [ ] Given a JPEG with no metadata, when it is cleaned, then the bytes are unchanged
- [ ] Given a JPEG with APP3 to APP12 and APP15 segments, when it is cleaned, then only APP0, ICC APP2 and APP14 are left
- [ ] Given a JPEG with an MPF APP2 segment, when it is cleaned, then the MPF segment is removed and the ICC one kept
- [ ] Given a progressive JPEG with metadata between its scans, when it is cleaned, then every scan and table is kept byte for byte and the metadata is removed
- [ ] Given a JPEG with bytes after its end marker, when it is cleaned, then it ends at the end marker
- [ ] Given the shrinker hands back a JPEG that still has EXIF, when the photo is prepared, then the kept file has no EXIF
- [ ] Given bytes that are not a JPEG, or a broken segment length, when they are cleaned, then the answer is `photo_unreadable` and nothing is queued

## Waits in the action list

- [ ] Given a prepared photo, when it is saved, then it waits in the person's action list behind the actions saved before it, with its attachment id as key
- [ ] Given a list saved before photos existed, when it is read, then its moves and closes read the same
- [ ] Given a saved photo whose body names another business than its entry, when the list is read, then it is dropped
- [ ] Given a waiting photo, when the waiting count is shown, then the photo is counted
- [ ] Given a saved photo, when the list or a not-sent reason is read, then no signed url is in it
- [x] Given a saved photo, when the list is saved, then only its file name `<id>.jpg` is in it, no whole uri
- [x] Given an entry an older build saved with a whole file uri, when the list is read, then only an own `<id>.jpg` name is kept from it

## Upload and retry

- [ ] Given a waiting photo and network, when a round runs, then start is asked with its id, kind, type, size and hash, the file is PUT to the link as `image/jpeg`, finish is asked, the photo leaves the list and its kept file is deleted
- [ ] Given no network, when a round sends a photo, then the round stops and the photo waits
- [ ] Given start answers 503 `storage_unavailable`, when a round sends a photo, then it waits for the next round and is not marked not sent
- [ ] Given the PUT can't reach Storage or Storage answers 5xx, when a round sends a photo, then it waits, and the next round asks a fresh link with the same id
- [ ] Given Storage answers 400 or 403 to the PUT (an expired signed link), when its answer is read, then it is `unreachable` and the next round asks a fresh link; 409 is `already_there`, 5xx `unreachable`, any other 4xx `refused`
- [ ] Given Storage refuses the PUT (a 4xx other than 400, 403 or 409), when a round sends a photo, then it is marked not sent with `upload_refused`, finish is not asked and its kept file stays
- [ ] Given Storage answers 409 to the PUT, when a round sends a photo, then finish is asked and a finished answer removes the photo
- [ ] Given start answers 409 `attachment_id_taken`, when a round sends a photo, then finish is asked and a finished answer removes the photo
- [ ] Given finish answers 409 `file_missing`, when a round sends a photo, then it waits and the next round uploads it again
- [x] Given the documents folder moved after the photo was saved (app update or restore), when a round runs, then the photo is sent from the new folder
- [x] Given a photo answers wait `MAX_PHOTO_WAITS` rounds (counted in the list, across restarts), when the last one ends, then it is marked not sent with `photo_stuck`, its file stays and its job's close is sent
- [ ] Given a saved photo whose file is outside the person's kept-photos folder, when a round sends it, then it is marked not sent with `photo_not_kept`, no call is made and the file is not touched
- [ ] Given a kept photo in the person's folder, when it is checked, then it is kept; another person's folder, a sub folder, a step up or another file is not
- [ ] Given the kept file is gone, when a round sends a photo, then it is marked not sent with `photo_missing` and no call is made
- [ ] Given a photo was sent and its answer was lost, when it is sent again, then exactly one finished file is left (same id) and it leaves the list once
- [ ] Given a photo saved before a close of the same job, when a round runs, then the photo is sent before the close
- [ ] Given a photo of a job still waits after a round's send, when the round goes on, then that job's later close waits too and another job's close is sent
- [ ] Given a photo marked not sent, when the round goes on, then its job's later close is sent
- [ ] Given a photo marked not sent, when the person dismisses it, then it leaves the list and its kept file is deleted

## Permissions

- [ ] Given start answers 404 (another tech's job, a job no longer active, or another business), when a round sends a photo, then it is marked not sent with the reason and not tried again
- [ ] Given start answers 403 `permission_denied`, when a round sends a photo, then it is marked not sent with the reason
- [ ] Given person A saved a photo, when person B signs in on the same phone, then B's list does not hold it and a round started for A stops before sending it

## Out of scope

- The camera or picker and any screen that takes a photo: B67's phone part has no approved design
- Receipt photos (`receipts` bucket): whether 1600 px keeps a receipt readable needs a product
  decision (needs-edan)
- Showing job photos (read links) on any screen
- Deleting an attachment, cleanup of pending rows (B174)
- A tech adding a photo after the job is done (B25's 24-hour rule); until then a waiting photo
  holds its job's close
- Uploading while the app is closed (OS background tasks)
- Storage set up in the cloud (`STORAGE_PROVIDER=supabase` on Cloud Run, B170 follow-up row):
  until then staging answers 503 and photos wait
