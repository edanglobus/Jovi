# Tasks: Upload limits on attachments (B202)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15; numbers are an open question in shape.md

- [x] 1. Save spec documentation; contract: two 429 errors on `startAttachmentUpload`
      (`packages/shared/src/contract/files.ts`), `pnpm contract`
- [x] 2. Write failing tests (red): pgTAP `supabase/tests/files_upload_limits.sql`, new
      signature in `business_isolation.sql`; contract test; route tests in
      `files.routes.test.ts` and `files.routes.db.test.ts`
- [x] 3. Migration `20261215171000_files_upload_limits.sql`: new `files.start_upload` with caps,
      advisory lock, partial index, grants
- [x] 4. `modules/files/application/limits.ts` constants; repo passes caps; start use case maps
      `too_many_pending`; route counts the start rate after `assertCan`
- [x] 5. Docs: `supabase/AGENTS.md` files functions note if it lists the signature
- [ ] 6. `pnpm verify` green, reviewers (security and db), retro, PR ready
