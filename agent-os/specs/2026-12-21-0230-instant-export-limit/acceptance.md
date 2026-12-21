# Acceptance: instant export limit down to 2,000 jobs (B304)

Each line becomes one test with the same words. Tests are written before code. IDs `IL<n>`.

## Instant export (`exportJobs`)

- [ ] IL1. Given 2,001 matching jobs (`EXPORT_INSTANT_MAX_JOBS` + 1), when the owner posts
      `/v1/exports/jobs`, then the answer is 422 `export_too_large`, no file is built and the
      audit door is not called
- [ ] IL2. Given exactly 2,000 matching jobs, when exported, then the file is built and the
      answer's `jobs` is 2,000
- [ ] IL3. Given more than 2,000 matching jobs, when exported, then `searchJobs` is read once
      (the first page's totals) and no further page is read
- [ ] IL4. Given 1,500 jobs in business A and 1,500 in business B, when a person active in both
      exports with no `businessId`, then 422 `export_too_large` (the limit counts every
      business in the file, as before)

## Queued and compare exports keep 10,000

- [ ] IL5. Given 2,480 matching jobs in one business, when the owner queues the export, then
      the answer is 202 `building` (queue limit stays `EXPORT_MAX_JOBS`)
- [ ] IL6. Given a queued export whose list holds 2,480 jobs, when the worker runs it, then the
      file is saved with 2,480 jobs and the export is `ready`
- [ ] IL7. Given two months holding 2,480 jobs together, when the compare export is asked, then
      the file is built (compare keeps `EXPORT_MAX_JOBS`)

## Contract

- [ ] IL8. Given the `exportJobs` contract, when its 422 `export_too_large` is read, then its
      text names `EXPORT_INSTANT_MAX_JOBS` and `queueJobsExport`, and `openapi.yaml` matches
      (drift test)

## Permissions

- [ ] IL9. Given a tech with 2,001 jobs of their own matching, when they export, then 422
      `export_too_large` and no audit row (one limit for everyone on the instant export)
- [ ] IL10. Given a tech with 2,000 jobs of their own, when they export, then they get the
      file with only their own jobs (B27 rule unchanged)
- [ ] IL11. Given a user of business A, when they export with `businessId` of business B, then
      404 `not_found` and no file (unchanged)

## Out of scope

See `shape.md` "Out of scope": web banner wording and re-routing a count race to the queue,
changing `EXPORT_MAX_JOBS`, queueing compare, settlement and tech pay exports.
