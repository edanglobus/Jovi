# Shape: Receipt photos keep a larger size (B237)

## Scope

Backlog row B237, Edan's answer in issue #288 (2026-12-18): "receipts larger. Add a row for a
bigger size on receipt photos only, so small print stays readable. Other photos keep the 1600 px
shrink." B171 (`specs/2026-12-15-1510-photo-shrink`) shrinks every phone photo to a 1600 px long
edge, JPEG 0.7, metadata removed. This slice gives the B171 pipeline a size rule **per attachment
kind** (`AttachmentKind` in `@jovi/shared`: `photo` -> `job-media`, `receipt` -> `receipts`).

Pipeline only, like B171: no Expenses screen exists on the phone yet, so no screen calls it with
`receipt`. The later Expenses > Add receipt item passes `kind: "receipt"` and gets the larger size.

## The size choice (small, reversible)

| Kind      | Long edge | JPEG quality | Expected size | Bucket limit (`storageBuckets`) |
| --------- | --------- | ------------ | ------------- | ------------------------------- |
| `photo`   | 1600 px   | 0.7          | ~200-250 KB   | `job-media` 5 MB (unchanged)    |
| `receipt` | 2400 px   | 0.8          | ~0.6-1 MB     | `receipts` 10 MB                |

- 2400 px: a 12 MP phone photo (4032 x 3024) of a long receipt comes out 1800 x 2400, 1.5x the
  pixels per side of B171, so thermal-printer small print stays readable. 0.8 keeps letter edges
  sharp (JPEG artefacts hurt text more than photos)
- Limit check: `receipts` allows 10 MB (`packages/shared/src/contract/files.ts`, the same number
  in `supabase/migrations/20261215103200_files_attachments.sql` and the API's
  `startAttachmentUpload` check, B170). A 2400 x 1800 JPEG
  at 0.8 is far under it, even for a noisy photo (~2 MB worst case). No API, contract or
  migration change
- Cost (`scale-1000.md`, rows B170-B171 and B174): receipts are a few per tech per week, far
  fewer than job photos. Even 1,000 techs x 5 receipts a week x 1 MB is ~260 GB a year over 7
  years, so receipts may need B174's quota watch later; at pilot scale it is a few GB, well
  inside the plan's 100 GB Storage. The ~200 KB target in product spec 8 is for `job-media` only
- Named constants next to B171's in `apps/mobile/src/features/photos/photo-size.ts`:
  `RECEIPT_LONG_EDGE = 2400`, `RECEIPT_QUALITY = 0.8`. To change the size, change these two

## Changes in `apps/mobile/src/features/photos`

- `photo-size.ts`: `photoRuleFor(kind: AttachmentKind)` -> `{ longEdge, quality }`: `photo` uses
  `PHOTO_LONG_EDGE`/`PHOTO_QUALITY`, `receipt` uses `RECEIPT_LONG_EDGE`/`RECEIPT_QUALITY`.
  `fitLongEdge` as it is (a small photo keeps its size)
- `prepare-photo.ts`: `PhotoInput` gets `kind: AttachmentKind` (required, so no caller forgets
  it). Size and quality come from `photoRuleFor(kind)`; the too-big check uses the kind's bucket
  (`storageBuckets[attachmentBucket[kind]].maxBytes`). Metadata removal (`cleanJpeg`) runs for
  every kind, unchanged
- `send-photo.ts`: `PhotoToSend` gets `kind: AttachmentKind`; start is asked with the photo's own
  kind (it was always `"photo"`), so a receipt lands in `receipts`
- Door `index.ts`: export `photoRuleFor`, `RECEIPT_LONG_EDGE`, `RECEIPT_QUALITY`

## Changes in `apps/mobile/src/features/tech-job`

- `save-photo.ts`: passes `kind: "photo"` to `preparePhoto` (job photos keep B171's rule). The
  action list's photo body already holds `kind: "photo"`, so it reads the same

## Routes

None new or changed. B170's `startAttachmentUpload` already takes `kind: "receipt"`.

## Decisions

- Product rule from Edan (#288): receipts larger, other photos 1600 px. The exact size is an
  autopilot choice, recorded above and kept in two constants
- Output stays JPEG with metadata removed for receipts too (B171 rule, `security/input-and-data.md`)
