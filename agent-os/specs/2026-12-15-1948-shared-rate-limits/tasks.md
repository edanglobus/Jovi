# Tasks: Shared rate limits (B178)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15; cap numbers are
config with defaults recorded in `shape.md`

- [x] 1. Save spec documentation (`shape.md`, `acceptance.md`, `standards.md`)
- [x] 2. Write failing tests (red): store suite (memory and Postgres, `rate-limit.test.ts`,
      `rate-limit.db.test.ts`), `platform/http/rate-cap.test.ts`, config test, contract test for
      the common 429, pgTAP `supabase/tests/rate_limits.sql`, the new function in
      `business_isolation.sql`; existing route tests move to async limiters unchanged
- [x] 3. Migration `20261215195000_shared_rate_limits.sql`: unlogged table, `take_rate_limits`,
      cleanup function and pg_cron job, grants
- [x] 4. `platform/rate-limit.ts`: `RateLimits` port, memory and Postgres stores, `limiter()`
- [x] 5. `platform/http/rate-cap.ts` on `/v1/*` (after auth) and `/auth/*`; `errorsOf` adds 429;
      `pnpm contract`
- [x] 6. Config `RATE_LIMIT_USER_PER_MINUTE`, `RATE_LIMIT_IP_PER_MINUTE`; `.env.example`,
      Terraform stack, `scripts/load/local-stack.sh`; `server.ts` wires the Postgres store
- [x] 7. Move the five per-route limiters (identity, jobs, files, dispatch) to the store
- [x] 8. Docs: `standards/database/rls.md` exceptions list, `supabase/AGENTS.md`
- [ ] 9. `pnpm verify` green, reviewers (security, db), retro, PR ready
