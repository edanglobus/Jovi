# Acceptance: Close job (B16)

Sources: `reference/v0-acceptance.md` F4 (the $200 / $40 / 35% example; who collected decides
who owes; cents and the leftover cent; percent order; whole percents; paid-to defaults; parts
above the amount; "Customer canceled" needs a reason and creates no money moves; a tech cannot
change the amount after close), F5 ("A ledger row cannot be edited or deleted, not even directly
in the DB"), Security ("Every amount change, cancel and period close shows in the audit log with
before and after"), `reference/product-spec.md` F4, 8.6 ("Accept, statuses, close": owner yes,
tech own) and `standards/api/http-contract.md` (money routes and the key store). Database lines
become pgTAP in `supabase/tests/close_job.sql`; the rest vitest.

## Domain

- [x] Given part lines paid by the tech and by the business, when the job is split, then each payer gets their parts back and the rest is split by the percent (a single payer gives the same shares as `splitJob`)
- [x] Given the $200 job, $40 parts paid by the tech, 35% and cash to the tech, when it is closed, then the tech share is $96, the business share $104 and the tech's move is -$104; paid to the business, the move is +$96
- [x] Given a payment method, when its default payer is asked, then card is the business and cash, check, Zelle and Venmo are the tech

## Database

- [x] Given the tech's arrived job, when they close it as done with money, then the job is done with its amount, shares, method, payer, closer and time, its part lines are saved and one `job` ledger move for the tech has the balance change
- [x] Given a close whose shares don't add up to the amount, or whose ledger move doesn't match the shares and who was paid, or a customer canceled close with no reason, when it is saved, then the database rejects it
- [x] Given a job that is not arrived, when it is closed as done, then the answer is illegal and nothing is saved
- [x] Given an accepted, on the way or arrived job, when it is closed as customer canceled with a reason, then it is canceled with the reason and no ledger move; a new or offered job answers illegal
- [x] Given a done or canceled job, when it is closed again, then the answer is illegal and no second move is written
- [x] Given another tech's job, a job of another business, or a deleted job, when the tech closes it, then the answer is not found
- [x] Given the owner and a tech's arrived job, when the owner closes it, then it is saved with the owner as closer and the move is the tech's
- [x] Given a caller without `job.close`, or a disabled tech, when they close, then the database rejects it
- [x] Given a ledger row, when anyone updates, deletes or truncates it, then the database rejects it; signed-in users can't insert one
- [x] Given ledger moves, when a tech reads them, then they see only their own; the owner sees the business's; nobody sees another business's
- [x] Given the new tables and columns, when their audit is checked, then every column is listed; amounts are not personal; the cancel reason and the stored answer are
- [x] Given an idempotency key, when it is claimed the first time, then the answer is new; after its answer is saved, the same request answers repeat with that answer; another request answers reused
- [x] Given a key claimed by one person, when another person sends the same key and request, or the same person uses it in another of their businesses, then it is new for them
- [x] Given a key answered more than 24 hours ago, when it comes again, then it is reused and its answer never comes back
- [x] Given the key, ledger and close functions, when their grants are checked, then only the API role runs the API's ones and nobody runs the ledger door directly

## API

- [x] Given a tech with an arrived job, when they post a done close, then they get 200 with the job done and the money split
- [x] Given no `paidTo`, when the method is card, then the business received the money; when it is cash, the tech did
- [x] Given a customer canceled close with a reason, when posted, then they get 200 with the job canceled and `money` null; without a reason it is 400
- [x] Given a bad amount (not whole cents, below zero, too big), a part line out of range, or an unknown method, when posted, then the answer is 400
- [x] Given no Idempotency-Key, when posted, then the answer is 400 `idempotency_key_required`
- [x] Given the same key and body again, when posted, then the answer is the first answer and the job is closed once; the same key with another body is 409 `idempotency_key_reused`
- [x] Given a job that can't close from its status, when posted, then the answer is 409 `illegal_status_change`
- [x] Given a caller without `job.close`, when they post, then the answer is 403; a business they are not in, or another tech's job, is 404
- [x] Given the contract, when it is checked, then idempotent routes are allowed and list 409 `idempotency_key_reused`
