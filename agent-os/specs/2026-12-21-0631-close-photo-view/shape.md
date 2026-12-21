# Shape: Close photo on past job (B314)

## Scope

Backlog row B314: show the close photo (B67) on job detail and history with a signed link. It is
B67's first "Out of scope" line. Sources: product spec 1 "every job saved with photos" (line 33),
F4 close has a photo (132, 307), F12 history "all closed jobs" and "owner sees all" (210-213),
8 `job-media` private bucket and 8.6 files only through short signed links. Approved designs
(2026-12-21): phone `design/mobile/new-business-logo-settle-up-day-and-close-photo/` 268:9504
(card), 268:9584 (did not load), 268:9666 (full size); web
`design/web/new-business-logo-settle-up-day-and-close-photo-web/` 269:13625 (drawer card),
269:13899 (full size). Base screen: phone Past job read-only 73:4165.

**What exists**: B170 `files` module (bucket, `files.attachments`, `jobs.file_access`,
`getAttachmentLink`, `listJobAttachments`), B67 (one `photo` per close, uploaded before the
close). **What is missing**: one call that finds the close photo and signs it, and any phone
screen for a done job (the Jobs list and Month detail open nothing for done jobs today).

## Route (contract first)

`getJobClosePhoto` in `packages/shared/src/contract/files.ts` (written, exported, not yet in
`fileRoutes`; `test-writer` adds it and runs `pnpm contract`):

- `GET /v1/jobs/{jobId}/close-photo?businessId=`, tag `files`, access `signed_in` plus
  `assertMember` (http-contract.md third exception: "see jobs" is all or own; the definer
  function asks `jobs.file_access` live)
- Answer 200 `{ photo: { attachmentId, url, expiresAt, takenAt, takenBy } | null }`. The close
  photo is the job's **newest ready `photo`** attachment (B67 queues one per close; newest wins if
  a reopen ever adds another). `takenAt` = the row's `created_at`; `takenBy` =
  `identity.member_name` of the uploader, null when not a member now. `url` lives
  `ATTACHMENT_LINK_SECONDS` (300 s), made fresh on every call
- Errors: 404 `not_found` (not in the business, no such job, or `jobs.file_access` is null), 503
  `storage_unavailable` (nothing signed; retry). Storage `refused` answers 404 and is logged, as
  `getAttachmentLink` does

## API (`apps/api/src/modules/files`)

- Migration (new file, function only, no table change): `files.close_photo(business, job)`,
  security definer, granted to `jovi_api` only. Answers `{outcome}`: `not_found` | `none` |
  `found` with id, bucket, path, created_at, taker name
- `FilesRepo.closePhoto`, `application/close-photo.ts` (find, then `signer.read`), route in
  `files.routes.ts`, wired in `index.ts`. Reuses `storageError`, `tokenOf`, `noFile`
- No rate limit (a read, like `getAttachmentLink`). The url is never logged

## Phone (owner, `apps/mobile`)

There is no past job screen yet. B314 adds a **thin owner Past job screen** (73:4165 layout) that
holds only what this row needs:

- New feature `features/past-job` (door `index.ts`, `routes.ts` with `pastJobRoute`), opened
  from a **done** row of History's Month detail when the person has `job.view_all`. Canceled rows
  and techs open nothing, as before
- Header from `getJobDetail`: "Nov 30 · closed by Dani" (close time in the business zone, tech
  name), "{job type} #{number}", "Read-only. Closed jobs can't be edited; ask the owner to
  reopen." Loading, error and retry through `StateCard`, as Owner job does
- **Close photo** card (268:9504): "Close photo", "Taken by Dani at close · 3:18 PM", the photo,
  "Tap to see it full size". `photo: null`: no card
- **Did not load** (268:9584): the image fails (link expired, no signal) or the call fails (503,
  network): gray box (`colors` token), "Photo didn't load", "Try again" asks the API for a new link
- **Full size** (268:9666): black screen, "Close" left, "{job type} #{number}" right, the photo
  fitted, caption "Close photo · Dani · Nov 30, 3:18 PM", "Pinch to zoom". Same link as the
  card. Pinch zoom 1x to 4x (pure `clampZoom`); the gesture lib is chosen in build (prefer RN
  `ScrollView` zoom on iOS plus `react-native-gesture-handler` pinch, added with `npx expo
install` if needed)
- Logic in plain `.ts` (`past-job.ts`: header, photo lines, card state), hooks `use-past-job.ts`
  and `use-close-photo-link.ts` (React Query, `staleTime: 0`, `gcTime: 0`: a new link each time
  the screen opens, never kept). Text through `t()` (`pastJob.*`)

## Web (owner, `apps/web/src/features/jobs`)

- Job drawer, **done** job only: a **Close photo** card under Money (269:13625): "Close photo",
  "Taken by Dani at close · 3:18 PM", the photo, "Click to open full size". `null`: no card. The
  link is asked for when the drawer opens (React Query, `staleTime: 0`, `gcTime: 0`)
- Did not load (image `onError` or a failed call): the same gray box with "Photo didn't load"
  and "Try again" (phone 268:9584; web has no own drawing of it)
- **Full size** (269:13899): click opens an overlay over the page, title "{job type} · #{number}",
  "Close" with an x, the photo, caption "Close photo · Dani · Nov 30, 3:18 PM · Esc to close".
  Esc or Close goes back to the drawer (focus returns to the photo)
- Pure parts in `close-photo.ts` (card lines, state), hook `use-close-photo.ts`, components
  `ClosePhotoCard.tsx` and `PhotoOverlay.tsx`; text through `t()` (`jobs.closePhoto.*`)

## Decisions (small, reversible)

- One new route rather than list + link (two calls per screen open); it also brings the taker's
  name, which `attachmentSchema` lacks
- The close photo is the newest ready `photo` of the job; there is no "close" mark on a file
  (B67 sends one per close). Clients ask only for done jobs, so open jobs cost nothing
- The phone entry is Month detail only (the row says "history"); the owner Jobs list keeps
  opening nothing for done jobs
- Times in the business time zone, as the drawer and Owner job show them

## Out of scope

See `acceptance.md`.

## Touches

`apps/api/src/modules/files`, `packages/shared/src/contract/files.ts`, `supabase/migrations` (new
function `files.close_photo`, no table change), `apps/mobile/src/features/past-job` (new),
`apps/mobile/src/features/history`, `apps/mobile/src/app`, `apps/web/src/features/jobs`. Tables
read: `files.attachments`, `jobs.jobs` (through `jobs.file_access`), members (through
`identity.member_name`). Tables changed: none.
