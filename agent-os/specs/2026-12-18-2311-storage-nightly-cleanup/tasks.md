# Tasks: Storage cleanup each night (B174)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `supabase/tests/storage_cleanup.sql` (enqueue, cron, stale files,
      mark, grants), `business_isolation.sql` lines; `integrations/storage/storage.test.ts`
      (remove: adapter, fake); `modules/files/adapters/storage/file-remover.test.ts` (handler through the remover);
      `modules/files/adapters/db/storage-cleanup.repo.db.test.ts`
- [x] 3. Migrations `20261220174000_storage_cleanup_column.sql`,
      `20261220174100_storage_cleanup_indexes.sql`, `20261220174200_storage_cleanup.sql` (green)
- [x] 4. Storage port `remove` (port, fake, supabase with `SUPABASE_SECRET_KEY`, unavailable)
- [x] 5. Files module: kind `files.clean_storage`, handler, repo, export from `index.ts`, wire in
      `app.ts` queue handlers
- [x] 6. Docs: `supabase/AGENTS.md` cron list if it has one, `scale-1000.md` note if wrong
- [x] 6a. Deleted receipts' photos past 30 days (Edan on #406, 2026-12-20): pgTAP and handler
      tests first, then `files.stale_files` and the handler guard
- [ ] 7. `pnpm verify` green, retro done, PR ready
