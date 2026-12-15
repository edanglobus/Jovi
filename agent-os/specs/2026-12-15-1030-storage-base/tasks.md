# Tasks: Storage base (B170)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation and the route contract (`packages/shared/src/contract/files.ts`)
- [x] 2. Write failing tests (red): pgTAP `supabase/tests/files_attachments.sql` and
      `files_storage_rls.sql`, `business_isolation.sql` fixtures; storage integration tests;
      files module and route tests; add `fileRoutes` to `apiRoutes`, `pnpm contract`
- [x] 3. Stub: small `storage` schema in `scripts/db/supabase-stub.sql`
- [x] 4. Migration `20261215103200_files_attachments.sql`: buckets, `files` schema and table,
      audit, door `jobs.file_access`, definer functions, Storage RLS
- [x] 5. Integration `integrations/storage` (port, Supabase adapter, fake), config keys,
      `.env.example`, `Caller.accessToken`
- [x] 6. Module `modules/files` (`new-api-module`): use cases, repo, routes, wiring in `app.ts`
- [x] 7. Docs: `standards/api/http-contract.md` third `signed_in` exception,
      `supabase/AGENTS.md` (files functions, Storage stub, hosted check), `architecture.md`
      module list, commitlint scope `files` if used
- [ ] 8. `pnpm verify` green, reviewers (security and db), retro, PR ready
