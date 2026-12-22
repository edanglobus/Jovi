# Shape: a repeated write answers through today's rights (B407)

A write with an `Idempotency-Key` may be sent again for 24 hours. For estimates, close and correct
the repeat gives back the stored first answer, and checks only that the caller is still a member.
A tech whose job was pulled back can so still read an estimate's note. Invoices (B335) already read
the thing again as the caller. This item does the same for the other six routes and puts the shared
code in `platform/idempotency.ts`.

Rule: `agent-os/standards/api/http-contract.md` ("Money and once-only actions"), review of #655.

## Every route with a key

"Re-checks" is about a repeat. On every route the token gate runs first and
`platform.claim_idempotency_key` checks live that the caller is a member.

| Route                  | Stores                         | Re-checks the record or action live | In scope                                        |
| ---------------------- | ------------------------------ | ----------------------------------- | ----------------------------------------------- |
| `createEstimate`       | whole estimate, note           | no                                  | yes                                             |
| `sendEstimate`         | whole estimate, note           | no                                  | yes                                             |
| `reviseEstimate`       | whole estimate, note           | no                                  | yes                                             |
| `decideEstimateByHand` | whole estimate, note (B385)    | no                                  | yes                                             |
| `closeJob`             | job (address, notes) and money | no                                  | yes                                             |
| `correctJobAmount`     | job, money, `correctionCents`  | no                                  | yes                                             |
| `createInvoice`        | whole invoice, billTo, note    | yes, reads it again                 | code moves, same behavior                       |
| `sendInvoice`          | same                           | yes                                 | same                                            |
| `reviseInvoice`        | same                           | yes                                 | same                                            |
| `payInvoice`           | same                           | yes                                 | same                                            |
| `addJobType`           | the job type                   | no                                  | no: every member reads the catalog              |
| `closeSettlement`      | ids, cents, count, times       | no                                  | no: no customer details, the caller made it     |
| `createFixRequest`     | job number, type, own note     | no                                  | no: the caller's own words, no customer details |
| `handBackJob`          | `{}`                           | nothing to show (204)               | no                                              |
| `sendFeedback`         | id and time                    | membership, live                    | no                                              |

`createJob` has no key: it is once-only by the job id.

## How

**Platform.** `onceOnly` is there already. Added next to it, in the same file (its one door):

- `onceAsCaller(db, userId, scope, { work, readAgain })`: opens `asCaller`, claims the key, and
  - first time: runs `work(query)`, stores its answer, returns it
  - repeat: runs `readAgain(query, stored)` in the same transaction, returns what that read
  - same key, other request: `idempotency_key_reused`
  - not a member any more (42501 from the claim itself, no other statement): `not_found`
  - says if it was the first time or a repeat (close wakes the outbox only the first time)
- `Refused`: the one error thrown to roll back with a refusal, the key too. `onceAsCaller` turns it
  into an error `Result`

`estimates.repo.ts`, `job-close.repo.ts`, `job-correct.repo.ts` and `invoices.repo.ts` use these and
drop their own copies. The five routes out of scope keep `onceOnly` as it is.

**Fresh read per route**

- Estimates: `jobs.estimate(business, id)`, the function behind `getEstimate`
- Invoices: `documents.invoice(business, id)`, as now
- Close: new `jobs.closed_job(business, job)`: needs `job.close` live (else 42501), the caller's own
  job or `job.view_all`, a done or canceled job. Answers `found {job, close}` or `not_found`
- Correct: new `jobs.corrected_job(business, job)`: needs `job.change_amount_after_close` live (else
  42501) and a done job, no own-job rule: the same rule as `jobs.correct_amount`. `correctionCents`
  comes from the stored answer: it is what this request wrote, and no table row names the request

Nothing that reads a closed job for its tech exists today (`jobs.work_view` stops at arrived,
`jobs.job_detail` needs `job.view_all`), so the two functions are needed. Both are
`stable security definer`, take no lock, use `jobs.job_answer` and `jobs.close_answer`, and are
granted to `jovi_api` only. Migration `20261223050000_repeat_write_rights.sql`: no table change.

`stored-job-number.ts` (B185) goes: the fresh read always has the number. The SQL function
`jobs.stored_job_number` stays for the version still running.

No contract change: same paths, inputs, answers and codes. All six routes list 404 `not_found`.

## What a repeat answers

- **Still has the right, nothing changed**: 200 (201 for create and revise), equal to the first answer
- **The thing changed since**: the thing as it is now, still 200. A sent estimate now approved comes
  back approved; a closed job corrected since comes back with today's money. The status of a job or
  estimate never turns a repeat into a 409
- **Lost the right**: what an unknown job or estimate answers to this person. Moved off the job, or
  not a member now: 404 `not_found`. The action itself taken away: 403 `permission_denied`, as for
  any id
- **The database is busy**: 503 as now, the phone waits and sends again

## Offline phone

The phone keeps a close and sends it again with the same body and key. After the close landed and
the answer was lost, the tech still holds the right: a closed job's `tech_id` never changes
(`jobs.lock_closed_money`). `closed_job` accepts done and canceled jobs, so the repeat is 200 and the
close leaves the phone's list. It never reaches the "job must be arrived" check. No app change.

A person who lost the right sees "not sent" for a close that did land. The money is saved once and
nothing runs again; the API can't tell them more without showing a job they may not see.

## Deploy with both versions running

- The migration only adds two functions, so the old version is not touched
- The stored answer keeps its full shape, so the old version can answer a key the new one saved
- The new version reads only the id (and `correctionCents`) from a stored answer, so it can answer
  every key the old one saved, any shape from the last 24 hours
- `requestHash` does not change, so a retry over the deploy is still the same request
- Until the old version is gone it still gives stored answers. Fine for those minutes

## Customer erase

`platform.forget_answers` sets a stored answer to null when it holds an id of the customer or their
jobs. All six answers hold the job id, so they are cleared as today and a repeat is 409
`idempotency_key_reused`. A repeat that got its claim just before the erase reads the row: erased
values or the values before, never a mix kept in the key.

## Decisions

- Read again, not "check rights, then give the stored answer": the stored one can be older than a
  correction or an erase
- Keep storing the whole answer for now, for the old version. Storing only ids is a later step
- `decideEstimateByHand` repeats through `jobs.estimate`: who lost `job.view_all` but works on the job
  gets the estimate, which `getEstimate` shows them too
- A removed member gets 404 on a close or correct (first send too), as on estimates and invoices.
  It was 403 (learning of 2026-12-22). Routes out of scope keep 403
- Two small read functions, not one with a flag: close and correct have different rights

## Touches

`apps/api/src/platform`, `apps/api/src/modules/jobs`, `apps/api/src/modules/documents`,
`supabase/migrations`, `supabase/tests`, `supabase/AGENTS.md`, `agent-os/standards/api`. No tables.
Not `modules/messaging`, not the `EstimateSent` or `EstimateDecided` listeners, no app, no contract.
