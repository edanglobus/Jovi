# Shape: Close photo (B67)

## Scope

Backlog row B67: one photo when a tech closes a job. Sources: product spec F4 "Close (amount,
parts, payment, photo)" (lines 132, 307), F15 "photos work offline ... upload in the background"
(266-269), section 8 `job-media` "job photos, shrunk on device (~200 KB)". Approved phone design:
`design/mobile/new-close-photo-big-exports-invite-and-job-edits/` (Figma 251:8834 Choose,
251:8904 Added, 251:8965 Offline).

**The plumbing already exists**, so this slice is the phone screen plus the order of sends:

| Need from the row                                                   | Already built by                                          |
| ------------------------------------------------------------------- | --------------------------------------------------------- |
| Private bucket `job-media`, path `business_id/job_id/attachment_id` | B170 (`specs/2026-12-15-1030-storage-base`)               |
| Signed upload link, finish, signed read link                        | B170 routes in `apps/api/src/modules/files`               |
| Shrink to 1600 px, JPEG 0.7, EXIF and GPS removed                   | B171 (`features/photos`, `preparePhoto`)                  |
| Waits offline in the one action list, sent once                     | B171 (`close-outbox.ts`, `SavedPhoto`, `MAX_PHOTO_WAITS`) |

No API route, contract, migration or table change. No `defineRoute`.

## What the tech sees (design)

Close job, step 3 "Check and close", mode `done` only ("Customer canceled" has no photo):

- Below "What you entered": an **Add a photo** row (optional). Tap opens the **Add a photo**
  sheet: title, "One photo of the finished work. It's kept with the job.", rows "Take a photo"
  (camera icon) and "Choose from photos", then "Cancel"
- Picked: the photo is shrunk and kept on the phone at once (B171 `preparePhoto`), then the
  **Photo added** card: thumbnail, "Photo added", "Tap to see it · 190 KB", "Change"
- Tap the thumbnail: the kept photo full size (plain full-screen view; tap or Close leaves)
- **Change** opens the same sheet with one more row, "Remove photo" (`colors.danger`). A new pick
  replaces the photo; Remove goes back to the Add a photo row. The old kept file is deleted
- Offline: the card line is "Waits to upload · 190 KB" and a warning `Notice` above the button:
  "You're offline. The job closes now and the photo uploads when you're back online."
- Button "Close job and send receipt" as today

## Send order (why the close waits on the photo)

B170 takes files only while the job is `accepted`, `on_the_way` or `arrived`. A close sent before
its photo would make the photo 404. So:

1. A pick only **prepares and keeps** the photo; nothing is queued, so Change and Remove never
   leave a second photo on the server ("one photo per close")
2. On "Close job and send receipt" with a photo: the photo goes into the action list first
   (`queuePhoto`), then one send round runs and is awaited
3. After the round: photo sent, or set aside as not sent -> the close is sent as today (Closed
   summary). Photo still waiting (network, `storage_unavailable`) -> the close is saved behind it
   (the Saved card, as offline today); later rounds send both in order
4. No photo: exactly as today

`useCloseJob` today checks only `pendingMove`; it also checks a waiting photo of the job (new pure
`pendingPhoto(items, jobId)` next to `pendingMove` in `close-outbox.ts`).

## Code (all in `apps/mobile`)

- `features/photos`: port `PhotoPicker` (`take()`, `choose()` -> `picked { uri, width, height }` |
  `canceled` | `no_permission`), adapter `expo-photo-picker.ts` (`expo-image-picker`, loaded
  lazily like the shrinker: a build without it answers `photo_needs_update`), a fake for tests.
  The door exports the port and `photoPickerFor`
- `features/tech-job/close-photo.ts` (pure): photo step state (`none` | `working` |
  `added { uri, attachmentId, sizeBytes }` | `failed { code }`), `sheetRows(state)` (Remove only
  when added), `photoLine(sizeBytes, offline)`, `showOfflineNote(state, previewView)`
- `features/tech-job/save-photo.ts`: split into `keepPhoto` (new id, prepare, keep) and
  `queuePhoto` (the list entry; a failed save removes the kept file, `photo_not_saved`).
  `savePhoto` stays as the two in a row
- `hooks/use-close-photo.ts`: pick, keep, change, remove; deletes the kept file when the screen
  leaves without closing
- `hooks/use-close-job.ts`: queue the photo, await one round, then the order above
- `components/ClosePhoto.tsx`, `PhotoSheet.tsx`, `PhotoFull.tsx`: thin, `@jovi/ui` and tokens,
  text through `t()` (`close.photo.*`)
- `app.json`: `expo-image-picker` plugin with camera and photo library permission text. Added in
  build with `npx expo install expo-image-picker` (the lockfile changes with it)

## Local error codes

- `photo_no_permission` (new): camera or photo access refused. "Allow camera or photo access in
  Settings to add a photo." The close still works without a photo
- Existing: `photo_too_big`, `photo_unreadable`, `photo_not_saved`, `photo_needs_update`, shown
  under the photo row; the tech can try again or close without a photo

## Decisions (small, reversible)

- Pick prepares and keeps; queue only at close. "One photo per close" is kept on the phone with
  no server rule (a server cap per job would block the later before/after photos, roadmap)
- With a photo, the close waits for one awaited round, so an online tech still sees the Closed
  summary; the button shows loading during the ~200 KB upload
- Offline signal = the split preview's `offline` view (the app has no NetInfo yet)
- Size shown in KB of 1024 bytes, rounded, at least 1
- Remove photo is a row in the Change sheet (design note: "take again, pick another or remove")
- Leaving the close screen without closing deletes the kept file. An app killed mid-close can
  leave one ~200 KB kept file: accepted; orphan cleanup is out of scope

## Routes

None new. B170's `startAttachmentUpload` and `finishAttachmentUpload` as they are.
