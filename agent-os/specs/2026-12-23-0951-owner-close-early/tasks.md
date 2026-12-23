# Tasks: an owner closes a job before Arrived (B508)

Status: approved
Spec approved by: Edan (#770) on 2026-12-23

His yes is to option A as issue 770 words it. The receipt reading in `shape.md` goes to him as a question.

- [x] 1. Save spec documentation; new words in the contract (`closeJob`, `previewJobClose`), `pnpm contract`
- [x] 2. Red (`test-writer`): pgTAP `supabase/tests/owner_close_early.sql` (close, preview, money,
      messages, numbers, the door, permissions); the HTTP and race lines in
      `job-close.routes.db.test.ts` (`inOrderAtJobRow` if it fits). Lines that say "as before", 404 and
      illegal for a tech may pass at once. No old test changes its meaning
- [x] 3. Green: migration `20261223227000_owner_close_early.sql`, from the newest bodies (`shape.md`)
- [x] 4. Docs: `supabase/AGENTS.md` (Job statuses, Close), `architecture.md` (receipt and review
      triggers), `v0-acceptance.md` F3, `testing/permission-matrix.md`, comments that say "only from arrived"
- [ ] 5. `pnpm verify`, pgTAP and API db tests green, reviews (security, database), retro, PR ready
- [x] 6. B521, own PR: the web button. `closeShown` takes the status, `job.close`
      and `job.view_all`; the form's "this job changed" check uses it too; `apps/web/AGENTS.md`, and the
      two "waits for B508" lines in the specs of B321 and the side panel; pgTAP for `close_tells_customer`
- [ ] 7. New backlog row (the run adds it): owner close on the phone, needs a design
