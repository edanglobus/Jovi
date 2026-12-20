# Shape: Owner correction below the parts cost asks to confirm (B78)

Edan #286 (2026-12-18): when the owner corrects a done job's amount to below the parts cost, ask
for the same confirm as at close, same wording. B35 (`2026-12-14-1230-close-confirm-parts`) made
the close route refuse such a close without `confirmPartsAboveAmount`; this slice does the same
on the owner's correction (B17), so no app or script can skip the question.

## Route change (contract `packages/shared/src/contract/jobs.ts`, tag `jobs`)

| Method | Path                              | Access                          | New error                              |
| ------ | --------------------------------- | ------------------------------- | -------------------------------------- |
| POST   | `/v1/jobs/{jobId}/correct-amount` | `job.change_amount_after_close` | 409 `parts_above_amount_not_confirmed` |

- Body gains `confirmPartsAboveAmount: boolean`, default `false`, same name and describe text
  as the close body
- 409 `parts_above_amount_not_confirmed`, `when` and message the same words as close: "The parts
  cost more than the job. Ask the person to confirm, then send again"
- Parts above the amount: the rule B35 already has, `partsAboveAmount` in
  `jobs/domain/close-rules.ts` (sum of every part line, whoever paid, more than the amount;
  equal is fine). Reused, not copied
- `previewJobCorrection` is unchanged: it already gives `partsCents` and `after.amountCents`

## API

- The parts are read inside the correction's transaction (`jobs.correct_view`, row lock), so the
  check runs in `decide`: `decide(view)` answers the money or a refusal
  `parts_above_amount_not_confirmed`. `JobCorrectRepo.correct` throws its `Refused` with that
  outcome, which rolls back the whole transaction, the key claim too: nothing is written and the
  Idempotency-Key is not spent. The same key with the flag set then corrects once (the body,
  so the request hash, differs, and no claim was kept)
- `CorrectOutcome` and `CorrectAmountError` gain `parts_above_amount_not_confirmed`; the route maps
  it to the 409
- Error order: unlike close, the check needs the saved parts, so 404 and 409
  `illegal_status_change` come first (they are found before `decide` runs)

## Database

None. No migration, no table change (`jobs.correct_view` already returns the parts)

## Decisions (autopilot, reversible)

- Same code and flag as close (Edan: "same confirm, same wording"), so one client handler serves
  both
- The rule looks at the new amount only, like close: a job already below its parts asks again
  on each correction below them (no hidden state)
- Nothing new is stored: a saved correction below the parts was confirmed by definition; the
  correction entry and audit row already keep who did it

## Out of scope

- Web drawer confirm prompt (B240 `CorrectionCards`): today a below-parts Save will show the 409
  as an error. Needs a confirm popup on the web; no web design for it. New row
- Phone owner correction screen: none exists yet, nothing to change
- Correction reason (B259) and changing a tech share from the web (B260)
