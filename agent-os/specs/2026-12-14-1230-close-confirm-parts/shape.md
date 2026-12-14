# Shape: Parts above the amount need a confirm (B35)

From B32 (Edan, issue #6, 2026-12-12): parts that cost more than the job are allowed, but only
after an "Are you sure? The parts cost more than the job." confirm. The screen is B19; this
slice makes the API refuse such a close unless the caller says it confirmed, so no app or
script can skip the question.

## Route change

| Method | Path                     | Access      | New error                              |
| ------ | ------------------------ | ----------- | -------------------------------------- |
| POST   | `/v1/jobs/{jobId}/close` | `job.close` | 409 `parts_above_amount_not_confirmed` |

- The `done` body gains `confirmPartsAboveAmount: boolean`, default `false`
- Parts above the amount = the sum of every part line's cost (whoever paid) is more than
  `amountCents`. Equal is fine (the split is zero, no loss)
- The check runs in the use case before the repo, so a refused close writes nothing and does not
  spend the Idempotency-Key: the same key with the flag set then closes once

## Decisions (autopilot, reversible)

- 409, not 400: the body is well formed; the close needs one more answer from the person. The
  app shows the confirm on this code and sends again with the flag
- Only the close route. The owner's amount correction (B17) is a deliberate owner action on a
  closed job; it keeps working without a flag (a later row if Edan wants it there too)
- Rule lives in `jobs/domain/close-rules.ts` (pure)
- Error order: the confirm check reads only the body, so it runs first. A job that isn't the
  caller's or can't close yet may ask for the confirm before its 404 or 409. Nothing leaks; it
  saves a read on every close
- Nothing new is stored: a done close whose parts cost more than its amount was confirmed by
  definition, and the close already keeps who closed it and the audit row

## Out of scope

- The confirm popup (B19)
- A confirm on the owner's amount correction (B17) when the new amount is below the parts: row
  B78, for Edan to decide
