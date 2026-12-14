# Shape: Owner cancels a job before it is taken (B66)

| Method | Path                      | Access       | Errors                                                                     |
| ------ | ------------------------- | ------------ | -------------------------------------------------------------------------- |
| POST   | `/v1/jobs/{jobId}/cancel` | `job.cancel` | 400 `validation_failed`, 403, 404 `not_found`, 409 `illegal_status_change` |

- **Body**: `businessId`, `reason` (trimmed, 1 to 300 characters, same as close's cancel reason).
  Answer 200 `{ job }`
- **DB**: `jobs.cancel_job(business, job, reason)` (definer, granted to `jovi_api`): needs
  `job.cancel`, locks the job row, answers `canceled {job}` | `illegal` | `not_found`. Sending it
  again on a canceled job answers the job with no new event
- **Offers**: jobs calls a dispatch door `dispatch.cancel_open_offers(job)` (granted to no one),
  which answers open offers `canceled`. The offer answer check gains `canceled`. Lock order stays
  job first, offers after
- **Accept on a canceled offer** answers `not_found` (was: `taken`): `dispatch.accept_offer` is
  re-created with that one change
- Migration `20261214142000_cancel_job.sql`
- **Contract**: `offerStates` gains `canceled` (the tech's offer view and the owner's offer list
  show it), so `openapi.yaml` changes for the dispatch routes too
- Security definer list in `supabase/tests/business_isolation.sql` gains `jobs.cancel_job`
