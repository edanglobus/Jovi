# Acceptance: web amount correction below the parts cost (B267)

Sources: backlog B267, B78 (`../2026-12-18-2310-correction-parts-confirm/`: the 409, the flag,
same key resent with the flag corrects once, the close's words), B240
(`../2026-12-18-2300-web-owner-correction/`: the drawer, its key rules), `reference/v0-acceptance.md`
F4 and `product-spec.md` ("Are you sure? The parts cost more than the job."), approved design
`jobs-job-drawer-amount-below-parts` (2026-12-20). Lines become vitest in
`apps/web/src/features/jobs` (`parts-confirm.test.ts`, `hooks/use-correction.dom.test.tsx`).

## Behavior

- [ ] Given a Save answered 409 `parts_above_amount_not_confirmed`, when shown, then an "Are you sure?" popup opens with "The parts cost more than the job." and "Parts <parts>, new amount <amount>." (e.g. "Parts $60.00, new amount $50.00."), Cancel and Save anyway, and no error line shows under the drawer
- [ ] Given a Save answered 409 `parts_above_amount_not_confirmed` while the preview has no parts (loading or failed), when shown, then the popup still opens, without the numbers line, and Save anyway works (Save never does nothing)
- [ ] Given the popup, when the owner presses Save anyway, then `correctJobAmount` is sent once more with the same amount, percent, reason, the same `Idempotency-Key` and `confirmPartsAboveAmount: true`
- [ ] Given Save anyway succeeded, when shown, then the popup closes, the amount and reason clear and every jobs query reads again (as B240)
- [ ] Given the popup, when the owner presses Cancel or Escape, then it closes, nothing more is sent, and the typed amount and reason stay
- [ ] Given a confirmed save that failed (not a 409 for parts), when the owner presses Save again with the same amount, percent and reason, then it sends the same key with `confirmPartsAboveAmount: true` (no second popup); a changed amount, percent or reason gets a new key and no flag
- [ ] Given a correction at or above the parts cost, when saved, then no popup shows and the body has no `confirmPartsAboveAmount: true` (as B240)
- [ ] Given Save anyway is sending, when shown, then Save anyway is off (one send at a time)
- [ ] Given Save anyway answered 409 `illegal_status_change` or 404, when shown, then the popup closes and the drawer says the job can't be corrected now (as B240)
- [ ] Given another job's drawer opens while the popup is open, when shown, then the popup is gone

## Money

- [ ] Given a refused save, when the popup's numbers are made, then parts come from the preview's `partsCents` and the amount from the cents that were sent (the app never splits money itself)
- [ ] Given a new amount of $0.00 below the parts, when the popup shows, then it reads "new amount $0.00"

## Permissions

- [ ] Given an owner without `job.change_amount_after_close`, or a job not done, when the drawer opens, then there is no correction and so no popup (as B240; the API checks again)

## Out of scope

- **"Dani gets $0.00 and the business covers the rest."** (design body, second sentence): the API
  shares a loss by the percent (`v0-acceptance.md` F4, B78), so the tech's share may be below
  zero and is not $0.00. Showing that sentence needs a product decision (`needs-edan`): drop it
  from the design, or show the preview's real "<tech> gets" number
- Asking before the first Save from the preview's numbers: the API is the judge (B78 decision
  "one client handler serves both"); the design says "Save anyway resends"
- Tech share row (B296) and resend to picked techs (B297), same drawer, later rows
