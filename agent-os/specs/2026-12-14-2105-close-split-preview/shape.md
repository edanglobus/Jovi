# Shape: Close split preview (B90)

## Scope

F4 on the tech's phone, before close. While the tech fills in the close (B19), the API answers
the split it would make for the amount, parts, method and who was paid, with the job's real
percent, and writes nothing. The app shows it live on **Parts used** ("Split preview": Collected,
Parts back to you, Your share (P%)) and as **"You keep"** on **Check and close**, with what goes
to the business and the "How it's split" line. Design: `design/mobile/payment/`
(`payment-parts-used-close-job.png`, `payment-job-summary-before-receipt.png`), states in
`design/mobile/states-payment/`; job flow in `job-flow/` and `states-job-flow/` is unchanged.

## Routes

| Method | Path                             | Access      | Errors                                                                                         |
| ------ | -------------------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| POST   | `/v1/jobs/{jobId}/close-preview` | `job.close` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `illegal_status_change` |

- Contract: `previewJobClose` in `packages/shared/src/contract/ledger.ts` (tag `ledger`). Written
  in the spec phase but kept out of `ledgerRoutes` until the handler exists (build phase adds it,
  runs `pnpm contract`, commits `openapi.yaml`)
- Body: `businessId`, `amountCents` (0 to `MAX_CLOSE_CENTS`), `parts` (0-50 `partLineSchema`
  lines, default none), `paymentMethod`, `paidTo?` (default `defaultPaidTo(method)`). The same
  fields and limits as `closeJob` done, without `result` and `confirmPartsAboveAmount`
- Answer 200: `preview`: `amountCents`, `partsCents`, `techPartsCents`, `paidTo`, `techPercent`,
  `techCutCents`, `techShareCents`, `businessShareCents`, `balanceChangeCents`
- Not idempotent: it writes nothing, so a repeat is harmless and needs no key

## Decisions (autopilot, small and reversible)

- **The API splits, never the app** (rule "the app shows, the API decides"). The preview runs the
  same domain as close: `pickSplitPercent`, `splitPartLines`, `balanceChange`, `defaultPaidTo`
  (B01, B32). One use case `previewClose` in `modules/ledger/application`, so a later rule change
  moves preview and close together. Same input gives the same numbers as the close answer
- **Where the percent comes from**: the job's tech's percent, else the business default, else
  `DEFAULT_TECH_PERCENT`, exactly as close. Read through a new definer function
  `ledger.close_preview_view(business, job)` (new migration, no table, no write) that calls a new
  jobs door `jobs.close_peek(business, job)`: the same checks as `jobs.close_check` for a done
  close (live `job.close`, own job or `job.view_all`, same business, not deleted, arrived) but
  **with no row lock**, so a preview asked every 300 ms never queues behind or blocks a real
  close; close still locks and checks again. `close_peek` is granted to no role,
  `close_preview_view` to `jovi_api` only. The ledger module never reads `jobs` tables and the
  TS side never imports `modules/jobs` (jobs already imports ledger)
- **Parts above the amount**: the preview answers without a confirm flag, with the loss shared
  (a share may be below zero). The confirm question stays on Close (B35)
- **`techCutCents`** = `techShareCents - techPartsCents`, given by the API so the design's "Your
  share (35%)" line needs no math in the app
- **Live on Parts used**: the app asks again 300 ms after the last change of amount, method,
  paid to or parts (`CLOSE_PREVIEW_DEBOUNCE_MS` in config), and shows only the answer for the
  latest form (an older answer that comes late is dropped). Before the amount and method are
  set, no request; the card says the split shows after them
- **Check and close**: "You keep $techShare". Under it, from `balanceChangeCents`: below zero
  "$X to the business, added to your balance" (the tech owes it), above zero "The business owes
  you $X", zero "Nothing to settle". Then "How it's split: parts go back to whoever paid, then P%
  to you and (100-P)% to the business", and "What you entered" (Collected · method, Parts you
  paid). Business names wait on B80, so "the business"
- **Preview states are inline**, in the preview card only: loading shows the card's skeleton,
  failed shows "The split couldn't load" with Try again, offline shows "The split shows when
  you're back online". **They never block Continue or Close job**: the close itself is the truth
  (its answer screen from B19), and offline close goes through the outbox (B28). The design's
  full-screen error and offline states are for the close screen's own load (B19), unchanged
- **404 or 409 on the preview** means the job changed: the same "This job changed or is no
  longer yours" as close (B19)
- **Mobile code stays in `features/tech-job`**: `close-preview.ts` (pure: body from the form,
  which answer is current, the text lines), `hooks/use-close-preview.ts`, a `SplitPreview`
  component; the screen stays thin, text through `t()`

## Out of scope

- Photo (B67), receipt SMS and "Close job and send receipt" wording (B30), van search, scan and
  recent parts (inventory), business name in the text (B80), a job's own percent (B65)
- Blocking close on a failed preview (see Decisions; a `needs-edan` question if Edan wants it)
- Any write, table, or change to `modules/jobs` or the close route (only the read-only
  `jobs.close_peek` database door is added)
