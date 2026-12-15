# Acceptance: Upload limits on attachments (B202)

Sources: backlog B202 (B170 security review), `specs/2026-12-15-1030-storage-base`. Limits are
the constants in `shape.md`. Each line becomes one test with the same words.

## Start rate (route, Vitest)

- [ ] Given a person who started 60 files in the window, when they start one more, then the answer is 429 `rate_limited` and the database is not called
- [ ] Given one person refused by the start rate, when another person of the business starts a file, then it works
- [ ] Given a refused person, when the window has passed, then they can start again
- [ ] Given a person without `job.update_status`, when they start files, then they get 403 `permission_denied` and no tries are spent

## Pending cap (pgTAP on `files.start_upload`)

- [ ] Given a person with 20 pending files on a job, when they start a new id on that job, then the answer is `too_many_pending` with limit `job` and no row is added
- [ ] Given a person with 20 pending files on job A, when they start a new id on job B, then it is started
- [ ] Given a person with 50 pending files in a business across jobs, when they start a new id on any job, then the answer is `too_many_pending` with limit `user`
- [ ] Given a person at the cap, when they start one of their own pending ids again, then it answers `started` with the same path
- [ ] Given a person at the cap, when one of their files is finished, then a new id can be started
- [ ] Given a person whose pending files are ready or deleted, when they start a new id, then those files do not count
- [ ] Given pending files started more than 24 hours ago, when the person starts a new id, then those files do not count
- [ ] Given tech A at the cap on a job, when tech B or the owner starts a file on that job, then it is started
- [ ] Given a person at the cap in business A, when they start a file in business B, then it is started
- [ ] Given a null or zero cap, when `files.start_upload` is called, then it raises an error
- [ ] Given the migration ran, when the indexes are read, then files.attachments has the pending by uploader partial index
- [ ] Given the migration ran, when `files.start_upload` privileges are read, then only `jovi_api` may run it and the old 7-argument function is gone

## Pending cap (route)

- [ ] (Vitest db) Given a tech with 20 pending files on their job, when they start one more, then the answer is 429 `too_many_pending_files` and the error names no file
- [ ] (Vitest) Given the start route, when it calls the database, then it sends the caps from the files limits constants
- [ ] (Vitest) Given a refused call, when it is logged, then the log has the limit name and no file id, path, link or token

## Contract

- [ ] Given the contract, when `startAttachmentUpload`'s errors are read, then 429 `rate_limited` and 429 `too_many_pending_files` are listed and the other files routes are unchanged

## Permissions

- [ ] Given a tech, when they start a file on another tech's job, then they still get 404 and no pending file is counted for them
- [ ] Given a person in business A, when they start a file on a job of business B, then they get 404

## Out of scope

- See `shape.md`: cleanup of old pending rows (B174), limits on other files routes, Storage quota per business, shared limiter store, `Retry-After`
