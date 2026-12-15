# Tasks: tech asks for an amount fix (B69)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contract first: `getJobLine`, `createFixRequest`, `listFixRequests` and their schemas
      in `packages/shared/src/contract/ledger.ts`, exported from `@jovi/shared` (not yet in
      `ledgerRoutes`: `test-writer` adds them, runs `pnpm contract`, stages `openapi.yaml`)
- [ ] 3. Tests (red): pgTAP `supabase/tests/fix_requests.sql` and the new functions in
      `business_isolation.sql`; ledger route tests; `features/money` `question-line` words and
      state, `LedgerLines` tap, permissions
- [ ] 4. Green: migration `ledger.fix_requests` (RLS, partial unique index, answered trigger on
      `ledger.entries`), `ledger.job_line`, `ledger.ask_fix`, `ledger.fix_requests_page`
- [ ] 5. Green: ledger module repo and handlers for the three routes (`mountRoute`)
- [ ] 6. Green: phone `QuestionLineScreen`, `use-question-line`, `question-line.ts`,
      `LedgerLines` `onAskFix`, route `app/question-line/[jobId].tsx`, i18n words
- [ ] 7. Finish: glossary "Fix request" (ask for a fix), `pnpm verify` green, reviewers (code,
      spec, security, db), retro, PR ready
