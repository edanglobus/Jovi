# Acceptance: Close split preview (B90)

Sources: `reference/v0-acceptance.md` "F4 Close and split" (the $200 / $40 / 35% example, who
collected decides who owes, cents and the leftover cent, percent order, paid-to defaults, parts
above the amount), `reference/product-spec.md` F4 and 8.6 ("Accept, statuses, close": owner yes,
tech own), the approved designs `design/mobile/payment/` ("Split preview, updates as you add
parts"; "Check and close: You keep") and `states-payment/`, and `standards/api/http-contract.md`.
Database lines become pgTAP in `supabase/tests/close_preview.sql`; API lines vitest in
`modules/ledger`; app lines vitest on `features/tech-job/close-preview.test.ts` (no component
runner; screen wiring is checked by typecheck).

## API

- [ ] Given the $200 job, $40 parts paid by the tech, 35% and cash, when the tech asks for the preview, then the answer is tech share $96, business share $104, tech parts $40, tech cut $56 and balance change -$104; paid to the business, the change is +$96
- [ ] Given no `paidTo`, when the method is card, then the preview is paid to the business; when it is cash, check, Zelle or Venmo, to the tech
- [ ] Given a tech percent and a business default, when the preview is asked, then the tech's percent is used; with no tech percent the business default; with neither, 35
- [ ] Given an amount with a leftover cent, when the preview is asked, then the leftover cent goes to the business and the shares add up to the amount
- [ ] Given parts that cost more than the amount, when the preview is asked with no confirm flag, then it answers 200 with the loss shared by the percent (the tech's part rounds toward zero)
- [ ] Given the same amount, parts, method and paid to, when the preview is asked and then the job is closed, then the preview's shares and balance change equal the close's money
- [ ] Given a preview, when it is answered, then nothing is written: no ledger move, the job is still arrived, no idempotency key and no audit row
- [ ] Given a bad amount (not whole cents, below zero, above the close limit), a part line out of range, more than 50 lines, or an unknown method, when posted, then the answer is 400
- [ ] Given a job that is not arrived (new, offered, accepted, on the way, done, canceled), when the preview is asked, then the answer is 409 `illegal_status_change`

## Database

- [ ] Given the tech's arrived job, when `ledger.close_preview_view` runs, then it answers ready with the tech and the percents, and writes nothing
- [ ] Given the preview function, when its grants are checked, then only the API role runs it
- [ ] Given the preview, when its functions are read, then it goes through `jobs.close_peek` and nothing in it locks the job row; no role runs `jobs.close_peek`

## Permissions

- [ ] Given a tech, when they ask for the preview of another tech's job, a job of another business, or a deleted job, then the answer is 404
- [ ] Given the owner and a tech's arrived job, when the owner asks for the preview, then it uses that tech's percent
- [ ] Given a caller in business B, when they ask with business B for a job of business A, or for an unknown job in their own business, then the answer is 404
- [ ] Given a caller without `job.close`, or a disabled tech, when they ask, then the answer is 403

## App: Parts used

- [ ] Given the amount and method are set, when the tech adds, removes or counts a part or changes paid to, then the app asks for a new preview after the debounce and shows Collected, Parts back to you and Your share (P%) from the answer
- [ ] Given two previews were asked and the older answer comes last, when it arrives, then it is dropped and the newest form's answer shows
- [ ] Given no amount or no method yet, when Parts used shows, then no preview is asked and the card says the split shows after them
- [ ] Given the preview is loading, failed or the phone is offline, when Parts used shows, then the card shows loading, "The split couldn't load" with Try again, or "The split shows when you're back online", and Continue still works

## App: Check and close

- [ ] Given a preview answer, when Check and close shows, then "You keep" is the API's tech share and the "How it's split" line uses its percent
- [ ] Given a balance change below zero, above zero or zero, when Check and close shows, then it says "$X to the business, added to your balance", "The business owes you $X" or "Nothing to settle"
- [ ] Given the preview failed or the phone is offline, when the tech taps Close job, then the close is still sent (or queued offline, B28) as before
- [ ] Given a 404 or 409 on the preview, when the answer comes back, then "This job changed or is no longer yours" shows and nothing typed is lost

## Out of scope

- Photo (B67), receipt SMS (B30), van search and scan (inventory), business name (B80), job percent (B65); see shape.md
