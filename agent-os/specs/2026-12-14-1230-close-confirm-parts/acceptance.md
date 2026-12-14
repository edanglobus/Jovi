# Acceptance: Parts above the amount need a confirm (B35)

Source: `../2026-12-13-0400-parts-above-amount/` (B32, Edan's decision in issue #6) and backlog
B35. Lines become vitest in `apps/api/src/modules/jobs/domain/close-rules.test.ts`,
`application/close-job.test.ts` and `adapters/http/job-close.routes.test.ts`.

- [x] Given parts that cost more than the amount and no confirm, when the job is closed done, then it is refused with 409 `parts_above_amount_not_confirmed` and nothing is written
- [x] Given parts that cost more than the amount and `confirmPartsAboveAmount: true`, when the job is closed done, then it closes and the loss is shared by percent
- [x] Given parts that cost exactly the amount, when the job is closed done without a confirm, then it closes
- [x] Given a refused close for missing confirm, when the same Idempotency-Key is sent again with the confirm, then the job closes once
- [x] Given parts from both the tech and the business, when they are added up, then every line counts, whoever paid
- [x] Given the close route, when the OpenAPI is built, then it lists the confirm flag and 409 `parts_above_amount_not_confirmed`
