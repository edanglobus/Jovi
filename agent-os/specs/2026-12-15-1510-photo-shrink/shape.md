# Shape: Photo shrink before upload (B171)

## Scope

Backlog row B171 (`product/scale-1000.md`, rows B170-B171): before a job photo leaves the phone
it is shrunk (long edge 1600 px, JPEG quality 0.7, about 200-250 KB) and its EXIF, GPS included,
is removed. The upload waits in the offline action list (F15) and is retried until it lands.
It uses B170's routes (`startAttachmentUpload`, signed PUT to Storage, `finishAttachmentUpload`).

This slice builds the **reusable pipeline only**. No screen and no camera: the close photo has no
approved phone design yet (B67), so no screen calls it. The `tech-job` door exports `savePhoto`
and `useSavePhoto` for a later screen item to call with a picked photo.

## Library

`expo-image-manipulator` (Expo SDK 58 module, in Expo Go; docs
`https://docs.expo.dev/versions/v58.0.0/sdk/imagemanipulator/`): `ImageManipulator.manipulate(uri)`
`.resize({ width, height })`, `renderAsync()`, then `saveAsync({ format: SaveFormat.JPEG,
compress: 0.7 })` answers `{ uri, width, height }` in the cache folder. It decodes HEIC and PNG
and always re-encodes. Its docs say nothing about metadata (a forum report says re-encoding drops
EXIF), so **we do not trust it**: our own pure step removes metadata segments from the JPEG bytes,
and the tests check it. Added in the build phase with `npx expo install expo-image-manipulator`
(the lockfile changes with it). Loaded lazily (`requireOptionalNativeModule`, like
`tech-job/hooks/phone-location.ts`): an app built before it has no native module and must not crash.

Also used, already installed: `expo-crypto` (`digest(SHA256, bytes)` for `sha256`,
`randomUUID` for the attachment id) and `expo-file-system` (`File`, `Paths.document`).

## Feature `apps/mobile/src/features/photos` (new, door `index.ts`)

- `photo-size.ts` (pure): `fitLongEdge(width, height, PHOTO_LONG_EDGE)` -> whole pixel size, long
  edge exactly 1600, never larger than the source (a small photo keeps its size). Constants
  `PHOTO_LONG_EDGE = 1600`, `PHOTO_QUALITY = 0.7`
- `jpeg-clean.ts` (pure): `cleanJpeg(bytes)` walks every JPEG segment with a **keep-list**: APP0
  only as JFIF, APP2 only as `ICC_PROFILE\0` (MPF dropped), APP14 only as Adobe, the tables (DQT,
  DHT, DAC, DRI, DNL), SOFn and each SOS with its scan data byte for byte. Everything else
  (APP1 EXIF/XMP, APP3-13, APP15, COM) is dropped, also between the scans of a progressive JPEG.
  It stops at EOI and drops bytes after it. Not a JPEG (no SOI), a broken segment length, no scan
  or no EOI: `photo_unreadable`
- `photo-device.ts`: port `PhotoDevice`, so tests pass a fake: `shrink(uri, size, quality)`,
  `readBytes(uri)`, `writeKept(name, bytes)` (into `Paths.document/photos/<userId>/`),
  `remove(uri)`, `isKept(uri)` (in this person's kept-photos folder, named `<id>.jpg`),
  `exists(uri)`, `sha256(bytes)` (hex), `put(url, uri, mimeType)` -> `ok` | `already_there` (Storage 409) | `refused` (other 4xx, with status) | `unreachable` (network
  error, 5xx, or 400/403: the signed link ran out, the next round asks a fresh one). The status
  mapping is the pure `putAnswerFor(status)` in `put-answer.ts`
- `expo-photo-device.ts`: the adapter (manipulator, file system, crypto, `fetch` PUT of the raw
  bytes with `Content-Type: image/jpeg`). Not unit tested (vitest is pure TS only), like
  `phone-location.ts`
- `prepare-photo.ts` (pure, uses the port): `preparePhoto({ attachmentId, sourceUri, width,
  height }, device)` -> shrink -> read -> `cleanJpeg` -> write the kept file named by the
  attachment id -> remove the cache file -> `{ uri, mimeType: "image/jpeg", sizeBytes, sha256,
  width, height }`. Over the `job-media` limit (`storageBuckets` in `@jovi/shared`, 5 MB):
  `photo_too_big`, nothing kept
- `send-photo.ts` (pure, uses the port and senders for the two routes): one send, see below

## Queue: the one action list in `tech-job` (B28, offline-moves)

A photo is a third kind in the same list (`close-outbox.ts`), so a job's actions keep their order:
moves, photos and the close, as saved.

- `SavedPhoto = SavedBase & { kind: "photo"; body: PhotoBody }`, `key` = the attachment id (made
  on the phone when the photo is saved; B170 lets the same id ask a fresh link after the 2 h link
  ran out). `PhotoBody`: `businessId`, `jobId`, `attachmentId`, `kind: "photo"`, `fileUri`,
  `mimeType`, `sizeBytes`, `sha256`. No signed url is ever saved in the list, a `NotSentReason`
  or a thrown error
- The list schema takes `photo` entries next to `move` and `close`; lists saved before read the
  same. `sameBusiness` applies to photos too
- `savePhoto({ businessId, jobId, sourceUri, width, height })` (on the `tech-job` door, with the
  hook `useSavePhoto`): new id, prepare, add to the list, start a round
- One send (`send-photo.ts`): `startAttachmentUpload` with the saved fields -> `put` ->
  `finishAttachmentUpload`. Each send asks a fresh link (the old one may have run out)
  - start `attachment_id_taken` (an earlier finish answer was lost): ask finish; finished = sent
  - `put` `already_there`: ask finish
  - finish `file_missing`: kept, the next round uploads again
  - start `storage_unavailable` (503) or `put` `unreachable`: kept for the next round (like
    `rate_limited`); `service_unavailable` and `unauthorized` stop the round as today
  - other refusals (404, 403, 400, `put` `refused`): marked not sent with the reason
  - the saved `fileUri` is not in the person's kept-photos folder: marked not sent,
    `photo_not_kept`, no call made, the file never PUT or deleted (dismiss leaves it too)
  - the kept file is gone: marked not sent, `photo_missing`, no call made
  - sent: removed from the list, then the kept file deleted
- **A photo still waiting holds its job's later actions** (like a waiting move): B170 takes files
  only while the job is active, so a close sent first would make the photo 404. A photo marked
  not sent holds nothing. Other jobs go on
- Dismissing a not-sent photo (OutboxBar) removes it and deletes its kept file. OutboxBar text
  `outbox.photoNotSent` ("A saved photo was not sent: {reason}")
- Retries: the existing rounds (tabs open, app back to front, every 30 s while something waits,
  `OUTBOX_RETRY_MS`). No age limit; the waiting count includes photos

## Local error codes

- `photo_too_big`: the cleaned JPEG is over the `job-media` limit; nothing kept
- `photo_unreadable`: the shrinker failed, or the bytes are not a whole JPEG
- `photo_not_saved`: the phone could not write the kept file or save the list entry (kept file
  removed), or `useSavePhoto` has no device (signed out, or a build without the shrinker)
- `photo_not_kept`, `photo_missing`, `upload_refused`: a round's not-sent reasons (see above)

## Routes

None new. B170's `startAttachmentUpload` and `finishAttachmentUpload` as they are.

## Decisions

- No new product rule. Sources: product spec F4 (close has a photo), F15 (photos work offline,
  local action queue with an idempotency key per action, photos upload in the background), 8
  (`job-media` photos shrunk on device ~200 KB; ids made on the device), `v0-acceptance.md` F15
  (sent exactly once, even when retried), `scale-1000.md` and backlog row B171 (1600 px, JPEG
  ~70%, ~250 KB, EXIF and GPS removed, outbox and retries)
- 1600 px and 0.7 are named constants; 200-250 KB is the expected result, not checked (it depends
  on the photo)
- Output is always JPEG, so only JPEG metadata needs cleaning. Removing EXIF also removes its
  orientation tag; the manipulator draws the pixels upright first. Checked on a device (task 7)
- The photo is kept in `Paths.document`: the OS may empty the cache folder while it waits
- Holding a job's close behind its waiting photo follows from B170's "files only on an active
  job" rule, not a new product rule. If B25 lets a tech add files after close, the hold can go
- No upload while the app is closed: F15's "in the background" is met by rounds that never block
  a screen
