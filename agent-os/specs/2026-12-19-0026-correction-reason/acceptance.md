# Acceptance: owner types why an amount changed (B259)

Sources: B240 spec Out of scope ("Reason on the correction ('Dani sees this reason'): store it on
the correction entry and show it on the tech's line?", #380), backlog B259,
`reference/v0-acceptance.md` F4 ("An owner change creates a new correction move and an audit log
row"), F5 (ledger append-only), `reference/product-spec.md` 8.6 (edit amount after close: owner
yes, tech no), approved design `jobs-job-drawer-correct-amount` (Reason box, "Dani sees this
reason."). Database lines become pgTAP in `supabase/tests/correction_reason.sql`; API lines vitest
in `apps/api/src/modules/jobs` and `modules/ledger`; web lines vitest in
`apps/web/src/features/jobs`.

## Database

- [ ] Given the owner corrects a done job with a reason, when the correction moves money, then the new correction entry keeps the reason, trimmed
- [ ] Given a correction with no reason, a blank one or one over 300 characters, when `jobs.correct_amount` runs, then it refuses (22023) and the job and ledger do not change
- [ ] Given a correction that moves nothing (difference 0), when it runs, then no entry is written
- [ ] Given a job entry, when one is inserted with a reason, then the table refuses it (only a correction has a reason)
- [ ] Given a correction entry with a reason, when someone updates or deletes it, then it is refused (append-only)
- [ ] Given a correction with a reason, when the audit log is read, then its row has `reason` "changed", never the words
- [ ] Given a tech with a correction line, when `ledger.entries_page` is read, then the line answers its reason; a job line answers null
- [ ] Given the new and changed functions, when grants are checked, then `record_job_correction` runs for no one and `correct_amount` only for the API role

## API

- [ ] Given the owner and a done job, when they send `correctJobAmount` with an amount and a reason, then 200 and the tech's new line in `listLedgerEntries` has that reason
- [ ] Given a reason with spaces around it, when saved, then the line keeps it without them
- [ ] Given no reason, a blank reason or 301 characters, when sent, then 400 `validation_failed` and nothing is saved
- [ ] Given a save, when the same `Idempotency-Key` comes again with the same body, then the same answer and one entry; with another reason, 409 `idempotency_key_reused`
- [ ] Given a tech, when they read their own lines, then they see the reason; a tech without `balance.view_all` asking for another tech's lines gets 404
- [ ] Given a tech, when they send `correctJobAmount` with a reason, then 403; the owner of business A on a job of business B gets 404
- [ ] Given a settlement that holds a correction line, when it is read, then that entry answers its reason

## Web

- [ ] Given the correction card, when it shows, then there is a "Reason" box under New amount with the hint "<tech> sees this reason." and it takes at most 300 characters
- [ ] Given a valid new amount and a blank reason, when the card shows, then Save correction is off; with a reason typed it is on
- [ ] Given Save correction, when pressed, then `correctJobAmount` is sent with the cents, the trimmed reason and an `Idempotency-Key`, and on success the amount and reason boxes clear
- [ ] Given a failed save, when Save is pressed again with the same amount and reason, then the same key is sent; a changed amount or a changed reason gets a new key

## Out of scope

- **The reason on the tech's phone**: the API answers it on every line (`listLedgerEntries`),
  but no approved design shows it on the tech's Money lines (B91 row). Needs a design (Edan)
- **Telling the tech** on every correction (B240 Out of scope, B197 only for an answered ask)
- **Erasing** a reason on a customer deletion request (append-only, like hand-back reasons)
- A reason on a correction that moves nothing (no line is written)
- Owner screens that list corrections with their reason (no design)
