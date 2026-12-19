# Acceptance: Owner correction below the parts cost asks to confirm (B78)

Source: Edan #286 (2026-12-18), backlog B78, `reference/v0-acceptance.md` F4 ("Are you sure? The
parts cost more than the job."; "An owner change creates a new correction move and an audit log
row") and B35's acceptance. Lines become vitest in `application/correct-amount.test.ts`,
`adapters/http/job-correct.routes.test.ts`, `adapters/http/job-correct.routes.db.test.ts` and (the
contract lines) `packages/shared/src/contract/jobs.test.ts`.

## Behavior

- [ ] Given a done job whose parts cost more than the new amount and no confirm, when the owner corrects the amount, then it is refused with 409 `parts_above_amount_not_confirmed` and nothing is written (no correction entry, no audit row, amount unchanged)
- [ ] Given a done job whose parts cost more than the new amount and `confirmPartsAboveAmount: true`, when the owner corrects the amount, then it is saved, the loss is shared by percent and a correction entry is written
- [ ] Given parts that cost exactly the new amount, when the owner corrects without a confirm, then it is saved
- [ ] Given parts that cost less than the new amount, when the owner corrects without a confirm, then it is saved as before
- [ ] Given a done job with no parts, when the owner corrects to 0 without a confirm, then it is saved
- [ ] Given parts from both the tech and the business, when they are added up, then every line counts, whoever paid
- [ ] Given a refused correction for missing confirm, when the same Idempotency-Key is sent again with the confirm, then the job is corrected once (one correction entry)
- [ ] Given a refusal, when its message is read, then it has the close's words: "The parts cost more than the job. Ask the person to confirm, then send again"

## Errors and order

- [ ] Given a job that is not done, when the owner corrects below the parts without a confirm, then it is 409 `illegal_status_change` (status first)
- [ ] Given a job in another business, when the owner corrects below its parts without a confirm, then it is 404 `not_found` and nothing leaks

## Permissions

- [ ] Given a tech (no `job.change_amount_after_close`), when they send a correction with the confirm, then it is 403 `permission_denied`
- [ ] Given an owner of business A, when they correct business B's job with the confirm, then it is 404 `not_found`

## Contract

- [ ] Given the correct-amount body, when `confirmPartsAboveAmount` is left out, then it parses as `false`
- [ ] Given the correct-amount route, when the OpenAPI is built, then it lists the confirm flag and 409 `parts_above_amount_not_confirmed`
