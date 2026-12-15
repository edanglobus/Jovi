# Acceptance: Fix after settlement (B70)

Sources: `reference/product-spec.md` F12 ("A closed settlement is locked (fixes are new
correction moves)") and 8.6 ("Edit amount after close": owner yes, tech no);
`reference/v0-acceptance.md` F4 ("A tech cannot change the amount after close. An owner change
creates a new correction move and an audit log row"), F5 ("A tech's balance always equals the
sum of their ledger moves since the last settlement"; "A ledger row cannot be edited or
deleted"), F12 ("An old settlement opens read-only"). All lines are pgTAP in
`supabase/tests/settled_fix.sql`, except the replaced B18 line in `supabase/tests/settlement.sql`.

## Database

- [ ] Given a job with a settled entry, when the owner corrects its amount, then the job has the new amount and shares and the answer is corrected with the correction cents (replaces B18 "the answer is settled and nothing changes")
- [ ] Given a settled job corrected, when the ledger is read, then one new `correction` entry holds the new move minus all the job's moves so far (settled ones included), and no settlement holds it
- [ ] Given a settled job corrected, when the tech's balance and lines are read, then the balance is the correction cents (plus any other open entries) and the lines show the correction; the owner sees the same number
- [ ] Given a settled job corrected, when the old settlement is opened, then its amount, entry count and entries are exactly as before
- [ ] Given a settled job corrected, when the owner closes the tech's next week, then the new settlement takes the correction entry and the balance is 0 again
- [ ] Given a settled job corrected twice (once before and once after another week closes), when the ledger is read, then the job's moves add up to the last amount's move
- [ ] Given a settled job, when the owner corrects it to a lower amount (a refund), paid to the business, then the correction cents are negative (the tech's share went down); with the same amount, no entry is written and the answer is 0
- [ ] Given a settled job where the tech was paid (cash), when it is corrected, then the correction follows the payer rule (the tech owes the business its share) like an unsettled job
- [ ] Given a settled job corrected, when the audit log is read, then it has the job's amount before and after and the new correction entry
- [ ] Given a settled job, when it is read through `jobs.correct_view`, then the answer is ready with its percent, payer and parts

## Permissions

- [ ] Given a tech (no `job.change_amount_after_close`), when they correct a settled job, then the database refuses
- [ ] Given another business's settled job, when the owner corrects it, then the answer is not found and nothing changes

## Out of scope

- Removing the unused `job_settled` branch from `apps/api/src/modules/jobs` and the contract (other open PRs own that folder), and a DB-backed API test of the route for a settled job
- Changing, undoing or reopening a closed settlement; putting a fix into the old week
- Tech asks for a fix (B69), notifications about a fix, export (B71)
