# Shape: tech asks for an amount fix (B69)

## Scope

Product spec 8.6: "Edit amount after close": owner yes, tech "no (asks for a fix)". B17 gave the
owner the fix (`POST /v1/jobs/{jobId}/correct-amount`, a new correction entry plus an audit row);
B70 allowed it for settled jobs. This item gives the tech the ask: from one of their own money
lines on the phone, "Question a line" with a reason and a note, sent to the owner. The ask
changes no money. It is answered when the owner corrects that job's amount after it.

Design (approved 2026-12-13): `design/mobile/new-technician-life-and-notifications/`
`earnings-settle-up-dispute-a-line.png` (Figma `150:8240`): line card (job number and type,
"35% of $210.00", the line amount), three chips (Wrong price, Parts missing, Not my job), "What's
wrong" field, "Send to <owner>" button. Owner side: `design/web/new-money-and-payroll-web/`
`payroll-dispute-drawer.png` (web lane, see Out of scope in `acceptance.md`).

## Routes (contract in `packages/shared/src/contract/ledger.ts`, tag `ledger`)

| id                 | method, path                         | access             | answer                   |
| ------------------ | ------------------------------------ | ------------------ | ------------------------ |
| `getJobLine`       | GET `/v1/jobs/{jobId}/line`          | `balance.view_own` | 200 `{ line: JobLine }`  |
| `createFixRequest` | POST `/v1/jobs/{jobId}/fix-requests` | `balance.view_own` | 201 `{ fixRequest }`     |
| `listFixRequests`  | GET `/v1/fix-requests`               | `balance.view_own` | 200 page of `FixRequest` |

- `getJobLine` query `businessId`. Only the job's own tech; the job must be done. Errors: 404
  `not_found` (not in the business, no such job, or not your job), 409 `illegal_status_change`
  (not done). `businessName` feeds the header (a tech can't read `getBusinessDetails`). `lineCents` is the sum of the tech's ledger moves for the job (close plus
  corrections). `ownerName`: name of a member holding `job.change_amount_after_close` (first by
  join date), null if none. `openFixRequest`: your open ask on the job, or null
- `createFixRequest` body `{ businessId, reason: wrong_price | parts_missing | not_my_job, note?:
string ≤ 500 }`, `Idempotency-Key` like `closeSettlement`. An empty note after trim is null.
  Errors: 400 `validation_failed`, 404 `not_found`, 409 `illegal_status_change`, 409
  `fix_already_asked` (one open ask per tech per job)
- `listFixRequests` query `businessId`, `state` (`open` default, or `all`), `cursor`, `limit`.
  `balance.view_all` sees every tech's asks, else only your own. Newest first. Errors: 400, 404.
  The web drawer (next web item) reads it; the phone does not list asks in this item

## Database

- New table `ledger.fix_requests`: `id`, `business_id`, `job_id`, `tech_id`, `reason` (check in
  the three values), `note` (≤ 500 chars, null), `created_at`, `answered_at` (null),
  `answered_entry_id` (null, the correction that answered it). RLS on, `business_id` on every
  row, no direct grants: the API role goes through functions, like `ledger.entries`
- Partial unique index: one open ask per `(business_id, job_id, tech_id)`
- Answered: an `after insert` trigger on `ledger.entries` for `kind = 'correction'` sets
  `answered_at` and `answered_entry_id` on that job's open asks. `jobs.correct_amount` is not
  changed. A correction to the same amount writes no entry, so the ask stays open
- Functions `ledger.job_line(...)`, `ledger.ask_fix(...)` (own job, done, one open ask) and
  `ledger.fix_requests_page(...)`, granted to `jovi_api` and added to
  `supabase/tests/business_isolation.sql`

## Phone (`apps/mobile/src/features/money`)

- `LedgerLines` gets an optional `onAskFix(jobId)`; the tech's own balance card passes it, so a
  row with a job opens `app/question-line/[jobId].tsx?businessId=`. The owner's by-tech screen
  does not pass it (the owner corrects instead)
- `QuestionLineScreen`: thin. Words and state in `question-line.ts` (pure, tested) and
  `hooks/use-question-line.ts` (`getJobLine` + `createFixRequest`, typed from the contract).
  `ChoiceChips`, `TextField`, `Button`, `IconButton` from `@jovi/ui`, text through `t()`, money
  with `formatMoney`. Header line "Settle-up · <business name>"
- Sent: back to the balance. A line with an open ask opens the same screen filled in, read-only,
  with the button disabled and labeled "Sent to <owner>" (no new layout)
- States: loading, offline, load failed with retry, sending, send failed (keeps the input), 409
  `fix_already_asked` shows the sent state

## Decisions (autopilot, small and reversible)

- Access `balance.view_own`: the ask is about the tech's own money line, the key every tech
  holds (8.6 "Balances and settlements: own only, view"). No new permission key
- Answered = corrected after the ask (8.6: the owner's answer is the fix). Reply without a change
  is web-lane work
- The reason chip is required, the note optional (the chip is the ask; the field may stay empty)
- Owner with no name: button reads "Send to the owner"
