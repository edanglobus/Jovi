# Acceptance: Ledger and balance (B17)

Sources: `reference/v0-acceptance.md` F5 ("A tech's balance always equals the sum of their ledger
moves since the last settlement"; "A tech sees exactly the same balance and lines as the owner,
and only their own"; "A ledger row cannot be edited or deleted, not even directly in the DB"),
F4 ("A tech cannot change the amount after close. An owner change creates a new correction move
and an audit log row"), Security (amount changes in the audit log with before and after),
`reference/product-spec.md` F5 (balance computed from ledger rows, never stored) and 8.6
("Balances and settlements": owner yes, tech own only, view; "Edit amount after close": owner
yes, tech no). Database lines become pgTAP in `supabase/tests/ledger_balance.sql`; the rest
vitest.

## Database

- [ ] Given a tech's job and correction entries, when the balance is read, then it is their sum, positive when the business owes the tech, and 0 with no entries
- [ ] Given the owner, when they read balances, then they get one row per tech with entries in their business and nothing from another business
- [ ] Given a tech, when they read balances, then they get only their own row, the same number the owner sees for them
- [ ] Given a tech, when they read their lines, then they get them newest first, in pages; another tech's lines answer not found; the owner reads any tech's lines in the business
- [ ] Given a caller without `balance.view_own`, a disabled tech, or a business they are not in, when they read balances or lines, then the database refuses
- [ ] Given the owner and a done job, when they correct its amount, then the job has the new amount and shares, one `correction` entry holds the new move minus the old, and the balance moves by it
- [ ] Given a correction with the same amount, when saved, then no entry is written and the answer is 0
- [ ] Given a correction whose shares don't add up or whose move doesn't match the payer, when saved, then the database rejects it
- [ ] Given a canceled, arrived or deleted job, or a job of another business, when it is corrected, then the answer is illegal or not found and nothing changes
- [ ] Given a tech (no `job.change_amount_after_close`), when they correct, then the database refuses
- [ ] Given a closed job, when anyone changes its money, closer, close time or reason outside a correction, or updates a part line, then the database rejects it
- [ ] Given a correction, when the audit log is read, then it has the job's amount before and after and the new entry
- [ ] Given the new functions, when their grants are checked, then only the API role runs the API's ones and nobody runs the ledger door directly
- [ ] Given new and existing businesses, when their roles are read, then owner and technician roles hold `balance.view_own`

## API

- [ ] Given the owner, when they get balances for their business, then they get 200 with every tech's balance
- [ ] Given a tech, when they get balances, then they get 200 with only their own balance
- [ ] Given a tech, when they get their ledger entries, then they get 200 with a page and a next cursor; the cursor gives the next page; a broken cursor is 400
- [ ] Given a tech, when they get another tech's entries, then the answer is 404
- [ ] Given a business the caller is not in, when they get balances or entries, then the answer is 404; a caller without `balance.view_own` gets 403
- [ ] Given the owner and a done job, when they post a new amount, then they get 200 with the new amount, shares, close move and the correction cents
- [ ] Given no Idempotency-Key, when a correction is posted, then the answer is 400 `idempotency_key_required`; the same key and body again gives the first answer and one entry; the same key with another body is 409 `idempotency_key_reused`
- [ ] Given a job that is not done, when a correction is posted, then the answer is 409 `illegal_status_change`
- [ ] Given a bad amount (not whole cents, below zero, too big), when posted, then the answer is 400
- [ ] Given a tech, when they post a correction, then the answer is 403; another business's job is 404
