# Tasks: History empty state on web (B215)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(The action button on the empty state is out of scope, a product choice.)

- [x] 1. Save spec documentation
- [ ] 2. Failing tests (red): `archive.test.ts` (`archiveEmpty`); `pages/archive-page.test.tsx` (`renderToString`: empty state words and icon, no chips, no table, no Change date range, header and Export, offline and stale banners above it, no access wins, months with jobs still show the table); `pages/archive-page.dom.test.tsx` (business change to an empty answer)
- [ ] 3. `apps/web/src/features/insights/`: `archive.ts` `archiveEmpty`; `hooks/use-archive.ts` passes `isEmpty` and an empty flag; `pages/archive-page.tsx` shows `EmptyState` and hides chips and table
- [ ] 4. Words: `insights.historyEmptyBody` in `src/i18n/en.ts` (next to the History lines)
- [ ] 5. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro, PR ready
