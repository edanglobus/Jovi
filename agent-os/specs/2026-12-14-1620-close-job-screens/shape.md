# Shape: Close job and balance screens (B19)

## Scope

F4 and F5 on the tech's phone. From the job screen of an arrived job the tech closes it in three
steps (amount and how it was paid, parts used, check and close) and then sees the API's split.
From any active job they can close it as "Customer canceled" with a reason. The Money tab shows
the tech's own balance in each business. Design: `design/mobile/payment/` (Close job / Enter
amount, Parts used / Close job, Job summary / Before receipt) and the close-job state pictures in
`technician-state-coverage-offline-and-stress-cases/`; Money tab: `owner-companion-balances/`.

## Routes

No new or changed API route. Used: `closeJob` (B16, B32/B35 confirm flag), `getJobWork` (B15),
`listBalances` (B17).

## Decisions (autopilot, small and reversible)

- **Where it opens**: the job screen's "Close job" button (arrived) opens `close/[jobId]`; a
  plain "Customer canceled" button under it (accepted, on the way, arrived) opens the same route
  with `mode=canceled`, which asks only the reason (v0-acceptance F4)
- **Amount**: a number pad as in the design (digits, ".", delete), at most two decimals and
  `MAX_CLOSE_CENTS`. Text turns into cents by string math, never floats (`close-form.ts`)
- **Payment method**: Cash, Card and Other as in the design; Other shows Check, Zelle and Venmo
  (the contract's five methods). **Paid to** ("Paid to me" / "Paid to the business") starts from
  `defaultPaidTo(method)` and follows the method until the tech switches it by hand (F4)
- **Parts**: "Add a part" form with name, price each, count and who paid ("Business stock" or
  "I paid"); each line has a count stepper and remove. Line cost = price each × count in cents.
  Van search, scan and recent parts need inventory (later versions): not shown
- **Parts above amount**: before sending, if the parts cost more than the amount the app asks
  "Are you sure? The parts cost more than the job." and sends `confirmPartsAboveAmount: true` only
  after the tech confirms. A 409 `parts_above_amount_not_confirmed` asks the same
- **One close counts once**: the Idempotency-Key stays the same while the body stays the same,
  so a retry after a lost answer does not close twice; a changed body gets a new key
  (`closeKey` in `close-form.ts`). If an answer is lost and the tech then edits and sends
  again, the API answers 409 and the screen says the job changed: nothing closes twice
- **After close**: the API's numbers, never the app's: "You keep" = `techShareCents`, the
  business's share, and the balance move ("The business owes you $X more" or "You owe the
  business $X more"). Done goes back to Today. The split before close is B90 (needs an API
  preview, since the app must not split money itself)
- **Answers**: 409 `illegal_status_change` or 404 shows "This job changed or is no longer yours"
  with a way back; offline keeps everything typed and says to try again
- **Balance (Money tab)**: one card per business in the token where the person has
  `balance.view_own`: their own `listBalances` row; positive "The business owes you", negative
  "You owe the business", none or zero "All settled". Business names wait on B80; with more than
  one business the cards are numbered. Owner list by tech is B89, the lines behind it are B91
- **Close lives in `features/tech-job`**: it is the last step of the tech's job flow and reuses its
  screen states; the Money tab is its own feature `features/money`
- **Other** clears Cash or Card until Check, Zelle or Venmo is picked, so a close never goes out
  with a method the screen doesn't show. A part line over the close limit is refused (contract cap)
- **Owner**: someone with `balance.view_all` gets no card of their own; their by-tech view is B89
- **ChoiceChips moves to `@jovi/ui`**: new-job and close both use it (reuse rule)

## Out of scope

- Split preview before close and "You keep" before close (B90), photo (B67), receipt SMS (B30),
  partial payment and expenses (later designs), van search and scan (inventory, later)
- Owner balances screen and Close week from the phone (B89), ledger lines (B91), offline outbox (B28)
