# Acceptance: Weekly settlement (B18)

Sources: `reference/v0-acceptance.md` F5 ("A tech's balance always equals the sum of their ledger
moves since the last settlement"; "'Close week' creates a settlement, resets the balance and
locks its jobs from change"; "A tech sees exactly the same balance and lines as the owner, and
only their own"; "A ledger row cannot be edited or deleted"), F12 ("An old settlement opens
read-only"), Security (period close in the audit log), `reference/product-spec.md` F5 and 8.6
("Balances and settlements": owner yes, tech own only, view). Database lines become pgTAP in
`supabase/tests/settlement.sql`; the rest vitest.

## Database

- [ ] Given a tech with unsettled entries, when the owner closes their week, then one settlement holds exactly those entries, its amount is their sum, and the tech's balance is 0 and their lines are empty
- [ ] Given a closed week, when a new entry comes, then the balance is that entry alone and the next settlement takes only it
- [ ] Given a tech with no unsettled entries, when the week is closed, then the answer is nothing to settle and no settlement is written
- [ ] Given another tech's entries or another business's, when a week is closed, then they are not taken
- [ ] Given a caller without `settlement.manage` (a tech), when they close a week, then the database refuses
- [ ] Given a job with a settled entry, when the owner corrects its amount, then the answer is settled and nothing changes
- [ ] Given a settlement or a settlement entry, when anyone updates, deletes or truncates it, then the database rejects it; signed-in users read but can't write
- [ ] Given settlements, when a tech lists them or opens one, then they get only their own; the owner gets any tech's in the business; nobody gets another business's
- [ ] Given a settlement, when it is opened, then it has its entries, newest first
- [ ] Given a settlement, when the audit log is read, then it has the settlement and its entries
- [ ] Given the new functions, when their grants are checked, then only the API role runs the API's ones

## API

- [ ] Given the owner, when they post a settlement for a tech, then they get 201 with the amount, entry count and close time
- [ ] Given no Idempotency-Key, when posted, then the answer is 400 `idempotency_key_required`; the same key and body again gives the first answer and one settlement
- [ ] Given a tech with nothing to settle, when posted, then the answer is 409 `nothing_to_settle`
- [ ] Given a tech, when they post a settlement, then the answer is 403; a business the caller is not in is 404
- [ ] Given a tech, when they list their settlements, then they get 200 with a page and a cursor; another tech's are 404
- [ ] Given a settlement, when it is opened, then the answer is 200 with its entries; another tech's or an unknown one is 404
- [ ] Given a settled job, when the owner corrects its amount, then the answer is 409 `job_settled`
