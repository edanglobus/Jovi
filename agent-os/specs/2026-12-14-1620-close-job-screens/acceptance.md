# Acceptance: Close job and balance screens (B19)

Source: `reference/v0-acceptance.md` "F4 Close and split" and "F5 Balance and settlement"
(approved by Edan), product spec F4/F5, and the approved designs `design/mobile/payment/` and
`design/mobile/owner-companion-balances/` (approved 2026-12-13). The app has no component test
runner (vitest, pure TS), so each line tests the feature logic the screen calls
(`features/tech-job/close-*.test.ts`, `work.test.ts`, `features/money/*.test.ts`). Screen
wiring only (tested by typecheck, no runner yet): Done calls `router.dismissTo("/today")`, Yes
on the F4 question sends `closeBody(..., true)`, and the form state is never reset after an
answer, so nothing typed is lost.

## F4 Close (v0-acceptance)

- [x] Given the number pad, when the tech types 1, 8, 5, ".", 5, then the amount is 18550 cents; a third decimal, a second "." or more than the close limit is ignored, and delete removes the last key
- [x] Given Cash or Card was picked, when the tech taps Other, then no method is picked until Check, Zelle or Venmo is, and nothing can be sent
- [x] Given a part line that would cost more than the close limit, when it is added or counted up, then it is refused
- [x] Given a payment method, when it is picked, then "paid to" starts as "me" for cash, check, Zelle and Venmo and "the business" for card
- [x] Given the tech switched "paid to" by hand, when they pick another method, then their pick stays
- [x] Given parts with price each and count, when the summary shows, then each line costs price × count in cents and the totals split by who paid
- [x] Given parts that cost more than the amount, when the tech taps Close job, then the app asks "Are you sure? The parts cost more than the job." and sends only after they confirm, with `confirmPartsAboveAmount: true`
- [x] Given a 409 `parts_above_amount_not_confirmed`, when the answer comes back, then the same question shows
- [x] Given "Customer canceled", when the reason is empty, then nothing is sent; with a reason, the close is sent as `customer_canceled` with no money
- [x] Given the same close sent again after a lost answer, when it is sent, then it uses the same Idempotency-Key; a changed body uses a new one
- [x] Given a closed job, when the answer comes back, then the screen shows the API's tech share, business share and balance move, and Done goes back to Today
- [x] Given a 409 `illegal_status_change` or a 404, when the answer comes back, then "This job changed or is no longer yours" shows and nothing typed is lost; offline says to try again

## F5 Balance (v0-acceptance)

- [x] Given a tech in a business, when the Money tab shows, then it shows their own balance there: "The business owes you $X", "You owe the business $X", or "All settled" with no row or zero
- [x] Given someone who sees every balance (the owner), when the Money tab shows, then they get no card of their own (their by-tech screen is B89)
- [x] Given a person in two businesses, when the Money tab shows, then each business has its own balance (ADR 0010)
- [x] Given the balance is loading, failed, or the phone is offline, when the Money tab shows, then it shows a loading, retry or offline state

## Job screen

- [x] Given an arrived job, when the job screen shows, then "Close job" is enabled and opens the close screen
- [x] Given an accepted, on the way or arrived job, when the job screen shows, then "Customer canceled" opens the close screen asking only the reason
- [x] Given a person without `job.close` in the job's business, when the job screen shows, then neither close button shows (the API decides anyway)

## Out of scope

- Split before close (B90), owner balances by tech (B89), ledger lines (B91), photo (B67), receipt SMS (B30); see shape.md
