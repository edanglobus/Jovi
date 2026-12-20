# Tasks: large Excel exports on the queue (B173)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

Every acceptance line traces to product spec F12 (background job, Storage, short signed link),
8 (`exports` bucket, 7 days), 8.6 (export rights, audit), scale-1000.md (queue, ids only,
short links) or v0-acceptance F12 (the file holds exactly the filtered jobs). The screen work
is Out of scope (design missing).

- [x] 1. Save spec documentation (shape, acceptance, standards, references); contract in
      `packages/shared/src/contract/analytics.ts` (`queueJobsExport`, `getExport`, constants),
      not yet in `routes.ts`
- [ ] 2. Red (`test-writer`): contract tests, add routes to `routes.ts`, `pnpm contract`;
      pgTAP `supabase/tests/large_export.sql`, `business_isolation.sql`; use case, handler,
      route and DB tests; storage writer fake and adapter tests
- [ ] 3. Green: migrations `20261220191000`, `20261220191010` (+ lock-rule follow-ups),
      `20261220191100`
- [ ] 4. Green: `StorageWriter` port, adapter, fake; shared `jobsExportFile()`; queue kind,
      use cases, handler, repo, routes, `analyticsQueueHandlers` wiring; `pushSaved` words;
      messaging contract `exportId`, `export_ready`; mobile i18n key and inbox fixture
- [ ] 5. Refactor; docs: `architecture.md` (analytics row: queue item `export_jobs`),
      `supabase/AGENTS.md` definer lines
- [ ] 6. `pnpm verify` green, retro done, PR ready
