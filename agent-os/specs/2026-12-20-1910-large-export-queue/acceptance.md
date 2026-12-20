# Acceptance: large Excel exports on the queue (B173)

Each line becomes one test with the same words. Tests are written before code. IDs `LE<n>`.

## Contract

- [ ] LE1. Given the queue export body, when it has an id, filters and a businessId, then it
      passes as `POST /v1/exports/jobs/queue` with `export.run` access and a 202 answer
- [ ] LE2. Given the queue export body, when businessId is missing, or minAmountCents is above
      maxAmountCents, then it fails
- [ ] LE3. Given the two routes, when their errors are read, then queue lists 400, 403, 404,
      409 `export_id_taken`, 422 `export_too_large`, 429 `too_many_exports`, and get lists 400,
      403, 404, 503 `storage_unavailable`
- [ ] LE4. Given `EXPORT_INSTANT_MAX_JOBS`, when read, then it is 2,000 and below
      `EXPORT_MAX_JOBS`

## Small exports stay instant

- [ ] LE5. Given 1,500 matching jobs, when the owner calls `exportJobs`, then the answer is the
      200 file as before and nothing is queued
- [ ] LE6. Given 3,000 matching jobs, when the owner calls `exportJobs`, then the answer is
      still the 200 file (today's clients keep working)

## Queue a large export

- [ ] LE7. Given 3,000 matching jobs in business A, when the owner queues an export, then the
      answer is 202 with state `building` and jobs 3,000, one `analytics.exports` row and one
      `analytics.export_jobs` queue item whose payload is only the exportId
- [ ] LE8. Given an export id already queued with the same body, when the owner sends it again,
      then the answer is the same 202 and no second row or queue item is made
- [ ] LE9. Given an export id already queued, when it is sent with other filters or by another
      person, then the answer is 409 `export_id_taken`
- [ ] LE10. Given more than `EXPORT_MAX_JOBS` matching jobs, when the owner queues an export,
      then the answer is 422 `export_too_large` and nothing is saved or queued
- [ ] LE11. Given the owner has 3 exports `building` in business A, when they queue a fourth,
      then the answer is 429 `too_many_exports`
- [ ] LE12. Given a search text filter with a phone number, when an export is queued, then the
      queue item's payload holds no filter value

## Build the file (queue handler)

- [ ] LE13. Given a queued export, when the worker runs it, then one .xlsx with the same Jobs,
      Summary and Per tech sheets as `exportJobs` for those filters is put in the `exports`
      bucket at `<business_id>/<export_id>.xlsx`, and the row is `ready` with its size
- [ ] LE14. Given a queued export, when the worker runs it, then one `export.run` audit row with
      the jobs count is written for the requester before the file is saved
- [ ] LE15. Given a queued export, when it becomes ready, then its stored filters are cleared
- [ ] LE16. Given a ready export, when the same queue item runs again, then no second file,
      audit row or notification is made
- [ ] LE17. Given storage is down, when the worker runs the item, then the handler throws (the
      queue retries) and the row stays `building`
- [ ] LE18. Given the list grew past `EXPORT_MAX_JOBS` after queueing, when the worker runs it,
      then the row is `failed`, its filters are cleared and no file is saved
- [ ] LE19. Given a run, when its logs are read, then they hold the exportId, businessId, count
      and outcome, and never a filter value, name, storage path or url

## Notify the requester

- [ ] LE20. Given an export becomes ready, when the transaction commits, then the requester (and
      no one else) gets one `export_ready` center row with its exportId and one push
- [ ] LE21. Given the requester is in quiet hours, when the export becomes ready, then the
      center row is saved and no push goes out
- [ ] LE22. Given an `export_ready` push, when it is sent, then its words are the fixed "Your
      Excel file is ready" text and it carries no link, number or name
- [ ] LE23. Given the requester lists notifications, when an `export_ready` row is there, then
      it has `exportId` set, and every other row has `exportId` null
- [ ] LE24. Given the settings list, when it is read, then `export_ready` has no switch

## Read the export and its link

- [ ] LE25. Given a ready export, when the requester gets it, then the answer has state
      `ready`, `expiresAt` 7 days after `readyAt`, and a read link of 300 seconds signed with
      the caller's token
- [ ] LE26. Given a building export, when the requester gets it, then state is `building` and
      link is null
- [ ] LE27. Given an export still `building` 60 minutes after it was queued, when the requester
      gets it, then state is `failed` and link is null
- [ ] LE28. Given an export ready more than 7 days ago, when the requester gets it, then state
      is `expired` and link is null
- [ ] LE29. Given storage refuses the sign, when the requester gets a ready export, then the
      answer is 404; given storage is down, then 503 `storage_unavailable`

## Permissions

- [ ] LE30. Given a tech (no `export.run`), when they queue or get an export, then they get 403
- [ ] LE31. Given the owner of business A, when they queue with businessId B, then they get 404
      (not a member)
- [ ] LE32. Given owner A's export, when another export.run holder of A gets it, then they get
      404 (only the requester)
- [ ] LE33. Given owner A's export, when an owner of business B gets it with businessId B or A,
      then they get 404
- [ ] LE34. Given the requester lost `export.run` after queueing, when the worker claims the
      item, then it is dropped (B225) and no file or notification is made
- [ ] LE35. Given the requester lost `export.run`, when they get the export, then the database
      answers `not_found` and the route answers 403 (the route checks `export.run` first); and
      Storage RLS refuses their read of the file
- [ ] LE36. Given Storage RLS on `exports`, when a member reads another person's export file,
      or a file of another business, then `analytics.may_read_export` answers false
- [ ] LE37. Given `jovi_api`, `authenticated` and `anon`, when they read `analytics.exports`
      directly, then they are refused (RLS on, no grant)

## Retries (review of PR #510)

- [ ] LE38. Given an export still `building` past `EXPORT_GIVE_UP_MINUTES`, when a late retry
      calls `analytics.finish_export`, then it becomes `failed` with no notice or push
- [ ] LE39. Given Storage was down on the first try, when the queue item runs again, then there
      is still one `export.run` audit row for the export

- [ ] LE40. Given an export still `building` past `EXPORT_GIVE_UP_MINUTES` (its queue item
      parked, was dropped or never ran), when `analytics.give_up_exports` runs, then it becomes
      `failed` with its filters cleared and no notice; a fresh or deleted export is left alone
- [ ] LE41. Given the migrations ran, when `cron.job` is read, then `give-up-exports` runs
      `analytics.give_up_exports()` every 10 minutes from minute 7 (granted to no one)

## Out of scope

- **Phone and web screens** for the queued state ("we'll notify you"), opening an export from
  the notification and sharing or downloading it: no approved design in `design/` (Export to
  Excel has Sheet, Empty, Loading, Error, Offline, Long content only). **Design missing
  (Edan).** UI rows to add: (1) phone Export to Excel: queued state and the open-export screen
  from an `export_ready` notification (share sheet); (2) web: same queued state and a download
  from the notification; (3) after both: `exportJobs` limit lowered to `EXPORT_INSTANT_MAX_JOBS`
- Queueing the settlement, tech pay and compare exports (bounded by one settlement or month)
- Large exports across several businesses (one business per queued export)
- Raising the 10,000 jobs cap for queued exports (needs a load number, B180)
- Deleting old `analytics.exports` rows (no personal data stays on them after LE40)
- A list of past exports (no design, no source line)
