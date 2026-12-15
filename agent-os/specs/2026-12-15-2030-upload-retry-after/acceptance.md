# Acceptance: Upload start retries and Retry-After (B223)

Sources: backlog B223 (B202 review), `specs/2026-12-15-1600-upload-limits`,
`specs/2026-12-15-1948-shared-rate-limits`. Numbers: `shape.md`. Each line becomes one test with
the same words.

## Start route (Vitest, memory store)

- [ ] Given a person who started 60 new files in the window, when they start one of those ids again, then it is started and the database is called
- [ ] Given a person who started 60 new files in the window, when they start a new id, then the answer is 429 `rate_limited` with a `Retry-After` header and the database is not called
- [ ] Given a refused new id, when the person sends that id again in the window, then it is still refused (it was not counted as started)
- [ ] Given one id started and then sent again 10 times in the window, when it is sent once more, then the answer is 429 `rate_limited` with `Retry-After` and the database is not called
- [ ] Given a person who retried one id 10 times, when they start a new id, then it works (retries spent no start budget)
- [ ] Given a person refused at minute 5 of a 15-minute window, when the 429 is read, then `Retry-After` is 600 (the seconds left, rounded up)
- [ ] Given an id sent again after the window has passed, when it is started, then it counts as a new id and spends one start
- [ ] Given two API instances on one store, when a person starts an id on one and sends it again on the other, then the second is a retry and spends no start
- [ ] Given a 429 `too_many_pending_files`, when it is read, then it has no `Retry-After` header
- [ ] Given a refused call, when it is logged, then the log has the limit name and no file id, user id or key

## Store (Vitest, memory and Postgres suites)

- [ ] Given a full check, when it is taken, then the answer names it with the ms left in its window
- [ ] Given two checks where the first is full, when they are taken, then the answer names the first and the second check's hits are not spent

## Error handler (Vitest)

- [ ] Given an `AppError` with `retryAfterSeconds`, when it is answered, then the response has `Retry-After` with that number; without it, no `Retry-After`

## Data (pgTAP)

- [ ] Given a full check, when `platform.take_rate_limits_wait` is called, then it answers its index and the ms left in its window, and counts nothing
- [ ] Given checks with room, when `platform.take_rate_limits_wait` is called, then it answers 0 and 0 and counts one hit on each
- [ ] Given bad arrays, names, keys, caps or windows, when `platform.take_rate_limits_wait` is called, then it raises 22023 and counts nothing
- [ ] Given `platform.take_rate_limits`, when it is called after the migration, then it answers as before (0 or the full index)
- [ ] Given `platform.take_rate_limits_wait`, when `jovi_api` calls it, then it works; `anon` and `authenticated` cannot call it

## Contract

- [ ] Given the contract, when `startAttachmentUpload`'s 429 `rate_limited` is read, then its text names retries of one id and `Retry-After`, and the other files routes are unchanged

## Permissions

- [ ] Given a person without `job.update_status`, when they start or retry a file, then they get 403 `permission_denied` and no start or retry is counted
- [ ] Given tech A who started an id, when tech B sends the same id, then B's call is a new id for B (spends B's start) and the database answers as before (409 or 404)
- [ ] Given a person in business A at the start limit, when they start a file in business B, then they are still refused (the limit is per person across businesses, as B202)

## Out of scope

- See `shape.md`: `Retry-After` on other 429s, the phone reading it, dropping the old function, new numbers
