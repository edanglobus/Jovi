# Tasks: Fix request notices (B197)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Spec: shape, acceptance, standards. No route change (the category enum grows)
- [x] 2. Red (`test-writer`): pgTAP `supabase/tests/fix_request_notices.sql` (asks, answers,
      settings, outbox, quiet hours, grants, business A/B); `fix-requests` use case test (deliver
      after `asked` only) and route db test (push to the owner, push failure); messaging settings
      route test; `messaging.test.ts` category list; mobile `inbox.test.ts` (titles, taps)
- [x] 3. Green, database: `supabase/migrations/20261215230500_fix_request_notices.sql` (or
      later): `messaging.is_category`, `messaging.notify_fix_requested`,
      `messaging.notify_fix_answered`, replaced `ledger.ask_fix` and `ledger.answer_fix_requests`
- [x] 4. Green, shared: `notificationAudience` gains `fix_requested` (owner) and `fix_answered`
      (tech); `pnpm contract`, stage `apps/api/openapi.yaml`
- [x] 5. Green, API: `askFix` takes `outbox`, delivers after `asked`; `createLedgerModule`
      gets `outbox` in `apps/api/src/app.ts`
- [x] 6. Green, phone: i18n words; `tapAction` opens `/question-line/[jobId]` for `fix_answered`
- [x] 7. `pnpm verify` green, reviews (code, spec, security, db), PR ready
- [x] 8. Review fix: `notify_fix_answered` skips a tech who is no longer an active member
- [ ] 9. Retro
