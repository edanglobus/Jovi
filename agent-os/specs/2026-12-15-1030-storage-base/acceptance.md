# Acceptance: Storage base (B170)

Each line becomes one test with the same words. Tests are written before code.

## Buckets and table

- [ ] (pgTAP) Given the migrations ran, when the buckets are read, then `job-media`, `receipts`, `exports` and `imports` exist and none is public
- [ ] (Vitest db) Given the migrations ran, when the bucket limits are read, then each bucket's size limit and MIME list equal `storageBuckets` in the shared contract
- [ ] (pgTAP) Given the migration, when it ran, then files.attachments has a plain (business_id, job_id) index
- [ ] (pgTAP) Given the migration, when it ran, then files.attachments has an uploaded_by index
- [ ] (Vitest db) Given the bucket migration ran once, when it runs again, then it still succeeds and the buckets are unchanged

## Start an upload

- [ ] Given a tech on their own accepted job, when they start a photo, then a pending attachment is saved at `business_id/job_id/attachment_id` in `job-media` and the answer is 201 with a Storage PUT link
- [ ] Given an owner and any job of their business, when they start a receipt, then it is saved in `receipts` and the answer is 201 with a Storage PUT link
- [ ] Given a pending attachment, when the same person starts the same id again, then no second row is made and a fresh link is answered
- [ ] Given an attachment id used for another job, kind or person, when it is started, then the answer is 409 `attachment_id_taken`
- [ ] Given a finished attachment, when its id is started again, then the answer is 409 `attachment_id_taken`
- [ ] Given a photo of type `application/pdf`, when it is started, then the answer is 400 `validation_failed` and nothing is saved
- [ ] Given a photo over 5 MB, when it is started, then the answer is 400 `validation_failed` and nothing is saved
- [ ] Given Storage can't be reached, when a start is sent, then the answer is 503 `storage_unavailable` and the same id can be started again
- [ ] Given a start, when the answer is read, then the link points at Storage and no API route takes file bytes

## Finish an upload

- [ ] Given a pending attachment whose file is in Storage, when the uploader finishes it, then it is ready with the size and type Storage saved
- [ ] Given a finished attachment, when it is finished again, then the answer is the same attachment
- [ ] Given a pending attachment with no file in Storage, when it is finished, then the answer is 409 `file_missing`
- [ ] Given someone else's pending attachment, when a person finishes it, then the answer is 404

## Read

- [ ] Given a finished photo on a job the owner sees, when the owner asks for its link, then a signed read link that ends in 300 seconds is answered
- [ ] Given a finished photo on the tech's own active job, when the tech asks for its link, then a signed read link is answered
- [ ] Given a pending or deleted attachment, when anyone asks for its link, then the answer is 404
- [ ] Given Storage refuses to sign, when a link is asked for, then the answer is 404
- [ ] Given Storage is down, when a link is asked for, then the answer is 503 `storage_unavailable` and the error log names the step and status
- [ ] Given Storage refuses at start, when a file is started, then the answer is 404 and a warning names the step and status only
- [ ] Given APP_ENV staging with no Storage set up, when a file is started, then the answer is 503 `storage_unavailable` and no fake link is handed out
- [ ] Given the caller has no access token, when a file is started, then the answer is a generic 500 and the reason is only in the log
- [ ] Given a job with finished, pending and deleted files, when its files are listed, then only the finished ones come, oldest first, paged with a cursor

## Storage RLS (pgTAP, on `storage.objects`)

- [ ] Given a pending attachment, when its uploader inserts the object at its path, then it is allowed
- [ ] Given no pending attachment for a path, when a member inserts an object there, then it is refused
- [ ] Given a pending attachment, when another member of the business inserts at its path, then it is refused
- [ ] Given a finished attachment, when a person who may read its job selects the object, then they see it; anyone else sees nothing
- [ ] Given any object, when an authenticated person updates or deletes it, then nothing changes
- [ ] Given the `exports` and `imports` buckets, when an authenticated person inserts or selects there, then it is refused

## Permissions

- [ ] Given a tech, when they start, finish, list or link files of another tech's job, then they get 404
- [ ] Given a tech, when their job is no longer active (done or canceled), then starting, listing and links answer 404
- [ ] Given a person in business A, when they use a job or attachment of business B, then they get 404
- [ ] Given a person without `job.update_status`, when they start or finish, then they get 403 `permission_denied`
- [ ] Given a tech disabled after their token was issued, when they start or ask for a link, then they get 404 and Storage is never called
- [ ] Given `files.attachments`, when `authenticated` or `anon` reads it directly, then they get nothing
- [ ] Given any files route, when the call is logged, then no signed url, token or access token is in the log

## Out of scope

- Shrinking photos and the offline upload queue on the phone (B171)
- Deleting an attachment (route and soft delete), and cleanup of pending rows, deleted files and files with no row (B174)
- Files in `exports` and `imports`: their rows and policies come with B173 and the import item
- A tech's files after the job is done: follow B25's 24-hour rule when it lands
- Signature images, catalog item photos (V1)
- Checking `sha256` against the stored file
- Links inside the list answer (one link per file shown, for now)
- Cloud Run env (`STORAGE_PROVIDER=supabase`, publishable key) in `infra/`: follow-up row
