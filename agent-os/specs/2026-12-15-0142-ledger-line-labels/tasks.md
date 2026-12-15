# Tasks: Tech ledger lines name the job type (B142)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. Tests (red): route and DB tests for `jobTypeName` (API, permissions); `features/money/lines.test.ts` (words)
- [ ] 3. Contract: `listedLedgerEntrySchema`, `listLedgerEntries` answers it, export, `pnpm contract` (first build commit)
- [ ] 4. Migration: `jobs.type_name` door, `ledger.entries_page` replaced with `job_type_name`
- [ ] 5. API: `listedEntryRow` in `ledger.repo.ts`, port and `list-entries.ts` (green)
- [ ] 6. App: `lines.ts` title and detail, `ledger-lines.ts` types, `money.lines.detail` key
- [ ] 7. Docs, `pnpm verify`, reviewers, retro, PR ready
