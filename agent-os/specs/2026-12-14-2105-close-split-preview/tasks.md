# Tasks: Close split preview (B90)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation; contract `previewJobClose` in `contract/ledger.ts` (not in `ledgerRoutes` yet)
- [ ] 2. Tests (red): pgTAP `close_preview.sql`, ledger `previewClose` use case and route, app `close-preview.test.ts`
- [ ] 3. Migration: `ledger.close_preview_view` (no table, no write), grant to `jovi_api` (green)
- [ ] 4. API: `previewClose` use case and repo in `modules/ledger`, route mounted, add to `ledgerRoutes`, `pnpm contract`, commit `openapi.yaml` (green)
- [ ] 5. App: `close-preview.ts`, `use-close-preview`, `SplitPreview` card on Parts used, "You keep" on Check and close, i18n, config debounce (green)
- [ ] 6. Docs, `pnpm verify`, reviewers, retro, PR ready
