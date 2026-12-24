# Tasks: unpaid invoices under Needs you on Today (B590, API and web)

Status: approved
Spec approved by: Edan (V0 acceptance F16 and approved design v4 Today, derived by autopilot) on 2026-12-24

- [x] 1. Save spec documentation
- [ ] 2. Red, API: `unpaid` in `getBoard` as in `shape.md`, `pnpm contract`, `unpaid: null` in the typed builders of API, web and phone; contract test; `board.repo.test.ts`, `board.routes.db.test.ts`; pgTAP (day edges, grants, plan); signatures in `business_isolation.sql`
- [ ] 3. Red, web: the words, `today-page.dom.test.tsx`, `isEmptyDashboard`
- [ ] 4. Migration: `documents.unpaid_sent` with `job_id`, `jobs.unpaid_waiting`, `jobs.board`
- [ ] 5. API: `board.repo.ts`
- [ ] 6. Web: the row in `today.ts` and `NeedsYou`, `en.ts`, `isEmptyDashboard`
- [ ] 7. Look at the built page beside `web-today.png`, wide and at 390 px
- [ ] 8. Docs: `supabase/AGENTS.md`, `apps/web/AGENTS.md`, `architecture.md` (the door), glossary (Unpaid), permission matrix
- [ ] 9. `pnpm verify` and `pnpm test:db` green
- [ ] 10. Reviews, retro, PR ready
