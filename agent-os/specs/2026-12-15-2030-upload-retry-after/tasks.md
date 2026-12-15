# Tasks: Upload start retries and Retry-After (B223)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15; the retry number is an open question in shape.md

- [x] 1. Save spec documentation; contract: `startAttachmentUpload` 429 `rate_limited` text, `pnpm contract`
- [ ] 2. Write failing tests (red): route tests in `files.routes.test.ts` (B202's start-rate tests
      send new ids), store suite (`rate-limit.test.ts`, `rate-limit.db.test.ts`), error handler
      test, pgTAP `supabase/tests/rate_limits.sql`, new function in `business_isolation.sql`
- [ ] 3. Migration `20261215212000_rate_limit_wait.sql`: `take_rate_limits_wait`, old function wraps it, grants
- [ ] 4. `platform/rate-limit.ts`: `take` answers `{ name, waitMs }`; Postgres store calls the new
      function; `rate-cap.ts` reads `.name`
- [ ] 5. `AppError.retryAfterSeconds`, `rateLimited(limit, seconds)`, error handler sets `Retry-After`
- [ ] 6. Files: `ATTACHMENT_RETRIES_PER_ID`; start route takes `[seen, budget]`, retry path, Retry-After
- [ ] 7. Docs: `supabase/AGENTS.md` if it lists the rate limit functions
- [ ] 8. `pnpm verify` green, reviewers (security, db), retro, PR ready
