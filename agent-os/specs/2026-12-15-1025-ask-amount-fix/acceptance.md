# Acceptance: tech asks for an amount fix (B69)

Sources: `reference/product-spec.md` 8.6 ("Edit amount after close": owner yes, tech "no (asks
for a fix)"; "Balances and settlements": tech own only; tests for cross-tech and cross-business
denial), F4 and `reference/v0-acceptance.md` F4 ("A tech cannot change the amount after close.
An owner change creates a new correction move and an audit log row"), F5 ("A ledger row cannot be
edited or deleted"). Screen: approved design `earnings-settle-up-dispute-a-line` (2026-12-13).
Each line becomes one test with the same words: pgTAP `supabase/tests/fix_requests.sql`, API
route tests in `apps/api/src/modules/ledger`, phone tests in `apps/mobile/src/features/money`.

## Database

- [ ] Given a tech's done job, when the tech asks for a fix with a reason and a note, then one open `ledger.fix_requests` row holds the business, job, tech, reason and note, and no ledger entry, job amount or money audit row changes
- [ ] Given a tech with an open ask on a job, when they ask again for the same job, then the database refuses (`fix_already_asked`) and still one open ask exists
- [ ] Given an open ask, when the owner corrects the job to a new amount, then the ask is answered: `answered_at` and `answered_entry_id` point to the new correction entry
- [ ] Given an open ask, when the owner corrects the job to the same amount (no entry written), then the ask stays open
- [ ] Given an answered ask, when the tech asks again for the same job, then a new open ask is written
- [ ] Given a job not done (accepted, arrived or canceled), when its tech asks for a fix, then the database refuses (`illegal_status_change`)
- [ ] Given a settled job of the tech (B70), when the tech asks for a fix, then the ask is written like for an open-week job
- [ ] Given a reason outside the three, or a note over 500 characters, when it is written, then the database refuses
- [ ] Given a done job with a close and a correction, when `ledger.job_line` is read by its tech, then it answers the job number, type name, last amount, percent, the sum of the tech's moves, the owner's name and the open ask
- [ ] Given another tech's done job, when a tech reads its line or asks for a fix, then the database answers `not_found` and writes no ask
- [ ] Given a job of business A, when a user of business B reads its line or asks for a fix in their own business, then the database answers `not_found` and writes no ask
- [ ] Given a caller without `balance.view_own`, when they call `ledger.job_line`, `ledger.ask_fix` or `ledger.fix_requests_page`, then the database refuses (SQLSTATE 42501)
- [ ] Given half a cursor (only `before_at` or only `before_id`), when `ledger.fix_requests_page` is read, then the database refuses (SQLSTATE 22023)

## API

- [ ] Given a tech's done job, when they call `getJobLine`, then 200 with the line, `openFixRequest` null
- [ ] Given a job not done, when its tech calls `getJobLine`, then 409 `illegal_status_change`
- [ ] Given a tech's done job, when they call `createFixRequest` with `parts_missing` and a note, then 201 with the ask, `answeredAt` null
- [ ] Given a note of only spaces, when the tech asks, then the ask is saved with note null
- [ ] Given a missing or unknown reason, or a note over 500 characters, when the tech asks, then 400 `validation_failed`
- [ ] Given the same `Idempotency-Key` sent twice, when the tech asks, then one ask exists and both answers are the same
- [ ] Given an open ask on the job, when the tech asks again with a new key, then 409 `fix_already_asked`
- [ ] Given a job not done, when its tech asks, then 409 `illegal_status_change`
- [ ] Given open and answered asks, when the owner calls `listFixRequests`, then 200 with every tech's open asks newest first; with `state=all` the answered ones too
- [ ] Given a tech, when they call `listFixRequests`, then only their own asks come back

## Permissions

- [ ] Given a tech, when they call `getJobLine` or `createFixRequest` for another tech's job in the same business, then 404 and nothing is written
- [ ] Given a person of business A, when they call any of the three routes for business B (or a job of B), then 404 and nothing is written
- [ ] Given a tech, when they ask for a fix, then the job's amount, shares and ledger stay as they were (the tech still cannot change the amount: `correctJobAmount` answers 403 for them)
- [ ] Given a caller without `balance.view_own`, when they call any of the three routes, then 403

## Phone

- [ ] Given the tech's own balance, when they tap a line with a job, then "Question a line" opens for that job and business
- [ ] Given the owner's by-tech balance screen, when its lines show, then the rows do not open "Question a line"
- [ ] Given a loaded line, when the screen shows, then it has "Settle-up · <business>", "#<number> · <type>", "<percent>% of <amount>", the line amount, the three chips, the "What's wrong" field and "Send to <owner name>"
- [ ] Given no chip picked, when the screen shows, then Send is disabled; after a chip is picked it is enabled
- [ ] Given a chip and a note, when the tech taps Send, then `createFixRequest` is called once with the reason, the trimmed note and an idempotency key, and on success the screen goes back
- [ ] Given a send that fails, when the error shows, then the chip and note are kept and Send works again with the same key
- [ ] Given an open ask (from the load or a 409 `fix_already_asked`), when the screen shows, then the chip and note are read-only and the button is disabled and reads "Sent to <owner name>"
- [ ] Given no owner name, when the screen shows, then the button reads "Send to the owner"
- [ ] Given loading, offline or a failed load, when the screen shows, then it shows the loading text, the offline text, or the error text with Retry

## Out of scope

- Owner side on web: the pay run "question from a technician" row and the dispute drawer with
  Reply and "Accept and pay" (`design/web/new-money-and-payroll-web`): web lane, new backlog row
  (reads `listFixRequests`, accepts with `correctJobAmount`)
- Owner phone screen for asks: no approved design
- A notification to the owner when a tech asks, and to the tech when it is answered (new row,
  with B72 categories)
- Product question (`needs-edan`): the design note says the line "is frozen until" the owner
  answers. Should an open ask keep that job's entry out of "Close week", and is there a deadline
  to ask (workflow README "Dispute deadline?")? Built default: no hold, no deadline
- Receipts or photos on an ask (B170 storage); a list of my asks on the phone; week dates in the
  header (lines have no week yet)
