# Shape: web owner correction from the job drawer (B240)

## Scope

Edan #237 (2026-12-18): the owner corrects a done job's amount from the job drawer on the web
Jobs page, with the same rules as the phone (the API's `correctJobAmount`, B17, B70). The
"Next settle-up" card is dropped for V0 (nothing to build). Design (approved 2026-12-18):
`design/web/new-team-actions-job-money-insights-and-log-in-web/jobs-job-drawer-correct-amount.png`
(Figma `212:10152`): a Money card (Closed date by tech · method, Customer paid, Parts, Tech share,
"<tech> gets"), a "Correct the amount" card (New amount, the new split "before → after" for the
tech and the business, an info line), and Cancel / Save correction in the drawer footer.

## Route (contract in `packages/shared/src/contract/jobs.ts`, tag `jobs`)

| id                     | method, path                              | access                          |
| ---------------------- | ----------------------------------------- | ------------------------------- |
| `previewJobCorrection` | GET `/v1/jobs/{jobId}/correction-preview` | `job.change_amount_after_close` |

- Query `businessId`, `amountCents?` (0 to `MAX_CLOSE_CENTS`, whole cents). Reads only
- Answer 200 `{ preview }`: `techPercent`, `partsCents`, `paidTo`, `now` (`amountCents`,
  `techShareCents`, `businessShareCents`, `businessKeepsCents`, as saved) and `after` (the same
  four for `amountCents`, split like the correction would; null without `amountCents`).
  `businessKeepsCents` is the business share less the parts it paid (the design's "Business
  keeps"), given by the API so the app does no money math
- Errors: 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` (not in the business,
  no such job, deleted), 409 `illegal_status_change` (not done)
- Saving stays `correctJobAmount` (POST, `Idempotency-Key`), unchanged

## Database

- New function `jobs.correction_peek(business, job)`: `stable security definer`, checks
  `job.change_amount_after_close` live (42501), same business, not deleted, done; answers
  `{outcome}`: `ready {amount_cents, tech_share_cents, business_share_cents, tech_percent,
  paid_to, parts[{cost_cents, paid_by}]}` | `not_found` | `illegal`. **No row lock** (unlike
  `jobs.correct_view`), so a preview never queues behind a close, a correction or a settle-up.
  Granted to `jovi_api` only, listed in `business_isolation.sql`. No table change

## API

- Use case `previewCorrection` in `modules/jobs/application/correct-amount.ts`: the split for
  `after` is the same `decide` the correction runs (`splitPartLines`, `balanceChange`), so a
  rule change moves both. The app never splits (B90 rule "the API splits, never the app")

## Web (`apps/web/src/features/jobs`)

- The drawer shows the Money card and the correction only for a `done` job, in a business where
  the owner holds `job.change_amount_after_close` (`useBusinesses`). Without it the drawer is as
  in B157
- `hooks/use-correction.ts`: the preview query (`gcTime` 0), the typed amount, a debounced
  preview of it (250 ms, the search's debounce), Save with one `Idempotency-Key` per typed amount
  (a retry of the same amount reuses it), then the jobs search and the detail read again
- Logic and words in `correction.ts` (pure, tested): amount text to cents (shared with the New
  job price), the lines "before → after", Save on only when the amount is valid and differs,
  error text per code
- States: preview loading, preview failed with Try again, saving (button off), save failed
  (amount kept, Try again sends the same key), 409 `illegal_status_change` ("This job can't be
  corrected now"), 403/404 (the job is gone or access changed: same text, drawer stays)

## Decisions (autopilot, small and reversible)

- One read route for the card and the preview: the card's numbers and the split come from the
  same answer, so they never disagree
- "Closed <date> by <tech> · <method>" uses the search row (`closedAt`, `techName`,
  `paymentMethod`); no new field
- Tech share reads "<percent>%"; the design's "· business default" needs to know where the
  percent came from, which the job does not keep (Out of scope)
- The info line says what really happens: "Adds a correction line to <tech>'s balance." The
  tech is told only when the correction answers their open ask (B197), so the design's "and
  tells Dani" is not promised (Out of scope)
