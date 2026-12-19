# Acceptance: drop the dead job_settled answer (B162)

Sources: backlog B162 (B70 reviews) and the B70 spec `specs/2026-12-15-0450-settled-fix`
(its Out of scope names this work), which traces to `reference/product-spec.md` F12 ("A closed
settlement is locked (fixes are new correction moves)"), 8.6 ("Edit amount after close": owner
yes, tech no) and `reference/v0-acceptance.md` F4 ("An owner change creates a new correction
move"), F12 ("An old settlement opens read-only").

## API with the database (`job-correct.routes.db.test.ts`)

- [x] Given a done job whose entry the owner settled with "Close week", when the owner corrects its amount, then the answer is 200 with the new amount and `correctionCents` equal to the new tech share minus the old one
- [x] Given a settled job corrected, when the owner reads balances, then the tech's balance is the correction cents
- [x] Given a settled job corrected, when the owner opens the old settlement, then its amount and entry count are as before
- [x] Given a settled job corrected, when the same request is sent again with the same idempotency key, then the answer is the same and no second correction is written

## Contract (`packages/shared/src/contract/ledger.test.ts`)

- [x] Given the correction route, when its errors are read, then they are 404 `not_found` and 409 `illegal_status_change`, with no `job_settled`
- [x] Given the close-week route, when its summary is read, then it does not say the jobs are locked

## Database (pgTAP, `supabase/tests/settled_fix.sql`)

- [x] Given the migrations, when the catalog is read, then `ledger.job_is_settled(uuid)` does not exist

## Permissions (`job-correct.routes.db.test.ts`)

- [x] Given a tech (no `job.change_amount_after_close`), when they correct a settled job, then the answer is 403 `permission_denied` and nothing changes
- [x] Given another business's owner, when they correct the settled job with their own business id, then the answer is 404 `not_found` and nothing changes

## Out of scope

- Any change to how a correction or a settlement behaves (B70, B18)
- Tech fix requests (B69), phone settle-ups (B194)
