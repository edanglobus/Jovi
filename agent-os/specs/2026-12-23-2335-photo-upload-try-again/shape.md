# Shape: photo Try again after a lost answer (B500)

## Problem

A photo's PUT lands but its answer is lost. Try again then fails for good, in two places. Hosted Storage
says "already exists" as HTTP 400 with the 409 only in the body:
`{"statusCode":"409","error":"Duplicate","message":"The resource already exists"}`.

1. **The fresh link (the usual case, not in the backlog row).** Try again starts with
   `startAttachmentUpload`. Storage tries the insert before it signs, so it refuses a link for a file it
   has. Our adapter reads that as "refused" and the API answers 404
2. **The PUT.** Two sends overlap: the link was signed before the first PUT landed. Phone and web read the
   400 as a link that ran out, or a failure

Checked 2026-12-23 in the source of `supabase/storage` (master): `errors/codes.ts` (`KeyAlreadyExists`,
`ResourceAlreadyExists`), `error-handler.ts` (400 unless 500), `object.ts` `signUploadObjectUrl`, and its
test "signing upload url of an existent key" (400, body `409`). Not run against our hosted project.

## Solution

- `packages/shared/src/storage-answer.ts`: `isAlreadyStored(status, body)`, the one rule. True for HTTP 409,
  or HTTP 400 whose JSON body has `statusCode` 409 (text or number) and `error` "Duplicate". Storage uses
  409 for other things too, so 409 in the body alone is not enough
- API: `signUpload` uses it, and the failure's `reason` gains `already_there`. `startUpload` answers it as
  `taken`, so the route answers the existing 409 `attachment_id_taken`. Phone and web already go on to
  finish on that code, so apps installed today are fixed too. Read links use `signedRead`, which never says `already_there`
- Phone `putAnswerFor(status, body)` and web `put()` in `finished-photo.ts` use it. The body is read only
  when the PUT was not ok, and never logged

## Why it is safe

`files.start_upload` answers `started` only for the same id, business, job, kind and person, still pending.
The path holds that id, and nobody can overwrite a file (no update policy, no upsert). `finish_upload` checks
again that the file is in Storage. So "already there" never finishes someone else's file.

## Contract

`POST /v1/attachments`: same path, access, body, answer and codes. Only the `when` of
`attachment_id_taken` gains "or its file is already in Storage: finish it" (`pnpm contract`).

## Our defaults

- The business logo is left alone: each try makes a new id, so it never meets its own earlier file. Its
  start keeps answering 404 when Storage refuses, also for `already_there`
- A bare HTTP 409 on the link step was 503. Now it is 409 for photos and 404 for the logo

## Out of scope

- The logo, other Storage refusals, the words on the screens, any table
