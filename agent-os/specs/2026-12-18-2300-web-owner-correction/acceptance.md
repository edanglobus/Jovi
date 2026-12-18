# Acceptance: web owner correction from the job drawer (B240)

Sources: Edan #237 (2026-12-18: "the owner corrects a job amount from the job drawer on the web
Jobs page, with the same rules as the phone"; "drop the Next settle-up card for V0"),
`reference/product-spec.md` 8.6 ("Edit amount after close": owner yes, tech no; asks for a fix),
`reference/v0-acceptance.md` F4 ("An owner change creates a new correction move and an audit log
row"), F5 (ledger append-only), approved design `jobs-job-drawer-correct-amount` (2026-12-18).
Database lines become pgTAP in `supabase/tests/correction_preview.sql`; API lines vitest in
`apps/api/src/modules/jobs`; web lines vitest in `apps/web/src/features/jobs`.

## Database

- [x] Given the owner and a done job with parts, when `jobs.correction_peek` is read, then it answers the saved amount, shares, percent, payer and part lines
- [x] Given a job not done (arrived or canceled), when it is peeked, then the answer is illegal; a deleted job or a job of another business is not found
- [x] Given a caller without `job.change_amount_after_close` (a tech), when they peek, then the database refuses (42501)
- [x] Given the owner of business A, when they peek a job of business B in business B, then the database refuses (42501)
- [x] Given a peek, when it runs, then no job, ledger entry or audit row changes
- [x] Given the peek, when its definition is read, then it is stable (it takes no row lock) and runs as its definer
- [x] Given the peek, when its body is read, then it locks no row (a preview never queues behind a correction or a settle-up)
- [x] Given the new function, when its grants are checked, then only the API role runs it

## API

- [x] Given the owner and a done job, when they call `previewJobCorrection` without an amount, then 200 with the saved amount and shares as `now`, `after` null
- [x] Given the owner and a new amount, when they preview, then `after` holds the split the correction would save (parts back, then the percent), and saving that amount answers the same shares
- [x] Given parts that cost more than the new amount, when they preview, then the loss is shared the same way (a share may be below zero)
- [x] Given a job not done, when previewed, then 409 `illegal_status_change`
- [x] Given a bad amount (not whole cents, below zero, too big), when previewed, then 400
- [x] Given a tech, when they preview, then 403; a job of another business is 404

## Web

- [x] Given a done job and the owner holds `job.change_amount_after_close`, when its drawer opens, then the Money card shows "Closed <date> by <tech> · <method>", Customer paid, Parts, Tech share "<percent>%" and "<tech> gets", and the "Correct the amount" card shows
- [x] Given a job not done, or an owner without `job.change_amount_after_close`, when the drawer opens, then no Money card, correction or Save correction shows
- [x] Given a typed amount like "$380.00", "380" or "1,250.5", when read, then it is whole cents; text that is not money, or more than 2 decimals, is not valid
- [x] Given a new amount, when the preview answers, then the lines read "<tech> gets $126.00 → $112.00" and "Business keeps $234.00 → $208.00"
- [x] Given no amount, an invalid amount, or the saved amount, when the drawer shows, then Save correction is off
- [x] Given a valid new amount, when the owner presses Save correction, then `correctJobAmount` is sent once with the business, the cents and an `Idempotency-Key`, and on success the jobs list and the drawer read again and the amount box clears
- [x] Given a save that failed, when the owner presses Save again with the same amount, then the same `Idempotency-Key` is sent and the typed amount is kept; a changed amount gets a new key
- [x] Given a save answered 409 `illegal_status_change` or 404, when shown, then the drawer says the job can't be corrected now
- [x] Given the preview is loading or failed, when shown, then the card shows the loading line, or the error with Try again
- [x] Given Cancel, when pressed, then the drawer closes and nothing is sent

## Out of scope (product questions for Edan, `needs-edan`)

- **Reason** on the correction ("Dani sees this reason"): the API keeps no reason (B17 left it
  out) and the tech has no place to read it. Needs a decision: store it on the correction entry
  and show it on the tech's line?
- **Change the tech share** of one done job from the drawer ("Change" link): no route changes the
  percent of a closed job (`setJobPercent` is for open jobs); a new rule for money already split
- **"business default"** next to the percent: the job keeps only the number
- **Tell the tech** on every correction: today only an answered ask notifies (B197)
- **Parts above the new amount confirm** (B78, ready): the correction API has no confirm flag
  yet; the preview shows the shared loss. B78 adds the confirm on both sides
- "Next settle-up" card: dropped for V0 (#237)
