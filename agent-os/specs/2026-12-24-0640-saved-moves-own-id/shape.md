# Shape: saved moves and photos are only for the caller's own job, the saved list stays tidy (B577, B578)

- **B577**: an owner who works as a tech has `job.view_all`, so a status move or photo saved offline still
  lands after the job went to Mike: his customer gets an "on the way" email, his job a wrong photo.
  Closes are safe since B572; the other two routes take no `techId`
- **B578**: a picture can stay on the phone with no entry that names it (app killed while the close form was
  open, a broken entry dismissed). And a broken close that a newer build reads again is older than the close the
  tech made since, so it goes first, with the older amount

Source: `../2026-12-24-0040-phone-close-own-id` (its "Out of scope" and review of #874), F3, F15.

## Contract

No new route. Both take one more optional body field and have one more error, the same as `closeJob` (B535).

| Route                   | Method and path             | Access              | New in the body | New error              |
| ----------------------- | --------------------------- | ------------------- | --------------- | ---------------------- |
| `moveJobStatus`         | `POST /v1/jobs/{id}/status` | `job.update_status` | `techId?: uuid` | 409 `job_tech_changed` |
| `startAttachmentUpload` | `POST /v1/attachments`      | `job.update_status` | `techId?: uuid` | 409 `job_tech_changed` |

- Left out: as today, unchecked (older apps, the web). The answer never says who the new tech is
- A job nobody has now is also not the caller's: the same 409
- `finishAttachmentUpload` takes none: each send of a photo starts first, so it was just checked

## API

- **Move** (no migration): `jobs.move_status` locks the row and answers the job with its `tech_id`.
  `job-status.repo.ts` compares it with `techId` on `moved` and throws `Refused`, as `job-close.repo.ts` does:
  the transaction rolls back, so no status, no event, no email. Also when the job already has that status
- Order of the move: 404, `illegal_status_change`, `job_tech_changed`
- **Photo** (one migration, `20261224170000`): `files.start_upload` also answers `tech_id` on `started`. The files
  module never reads the jobs table, so a small `jobs.file_tech(business, job)` beside `jobs.file_access`
  answers it (no grants, called only from there). Same signature: `create or replace`, the running API ignores the
  new key. The repo compares and rolls back the new row. Nothing is signed
- Order of the photo: 404, `too_many_pending_files`, `attachment_id_taken`, `job_tech_changed`. `taken` first, so
  a photo that had landed without its answer is still finished, not told as "not sent"
- No lock on the job for a photo: a job given away in the same instant is the same as a moment later

## Phone

- **One place adds the id**: the saved list belongs to one person, so the list puts that person's id in every
  entry with no `techId`, when it reads (older builds) and when it saves. That replaces B572's line for
  closes. A `techId` already there stays; a refused entry stays refused
- The direct move puts it in too: `moveBody` gets the `userId`, required (`string | null`), so a caller that
  forgets it fails typecheck. `sendPhoto` passes the entry's `techId` to `start`
- Direct move refused with `job_tech_changed`: as `not_found` today, the job is read again and shows "gone"
- Saved one refused: not sent, with its reason on Today, never sent again by itself. A refused move
  holds the later actions of its job until dismissed, a refused photo holds nothing, both as today
- The words become "This job is no longer yours.": the old ones ("is with another tech now") are wrong for a
  job nobody has

### Picture files (B578)

- New `keptNames()` on the `PhotoDevice` port: the names of the kept photos in the person's folder
- `tidyPhotos` deletes each one that no entry names. Waiting, refused **and broken** entries count: a
  later build may read a broken one, so its text is searched for the name
- **At start**: once when the person's list is made, files listed first and entries read after, so a photo
  picked meanwhile is not on the list of files
- **At sign out**: on both ways out (nothing waiting, and after "Sign out and drop them"), before the sign out.
  `UnsentSource` gets `tidy()`. A failure never stops the sign out
- A list that can't be read (locked keychain) deletes nothing. Nothing is logged

### Two closes of one job (B578)

- Two waiting closes of one job only happen with one that was broken (a waiting close hides Close). So no mark is
  needed: the list sorts closes of one job **newest first, at the newest one's place**
- While the newest is still in the list, waiting or refused, the older ones are held. Only closes: a refused older
  close must not hold the photo or move that belongs to the newer one
- When the newest landed, the older one is sent, the API refuses it (`illegal_status_change`) and Today shows it with
  its amount. It is not dropped silently: it is money the person typed

## Autopilot defaults

- Dismissing a refused newest close lets the older one go: the person still sees it as waiting
- Files of a broken entry the person dismissed on Today go at the next start or sign out, not at once
- Nine cases of `close-outbox.test.ts` ("closes saved offline by an older build") put all closes on one job and
  expected oldest first, which is now wrong for one job. Each close there has its own job now; the case of a refused
  close with a newer one keeps one job and finds its close by key. No check was dropped
- `asCallerOrRefused` in `platform/idempotency.ts`: the part of `onceAsCaller` that turns a `Refused` into its code, for
  the two routes that take no key
- The phone bundle is near its cap: replace code, don't add beside it. Measured: 5,529,854 bytes of 5,600,000 (Android, the bigger one)
- **Not here**: the web's photo at an owner close (`finished-photo.ts`) can send the `techId` of the form
  later. Left for a `Web` row
