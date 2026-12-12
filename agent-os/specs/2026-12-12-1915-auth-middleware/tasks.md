# Tasks: API auth middleware (B04)

Status: in progress (PR #18)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-12

- [x] 1. Save spec documentation
- [x] 2. Hook: failing pgTAP tests, then the migration (stub gains `supabase_auth_admin`)
- [x] 3. Shared permission keys with a test against the DB catalog
- [x] 4. API: failing tests for token check and permissions, then `auth` and `requirePermission`
- [x] 5. Wire into `app.ts`, `server.ts` and config (`SUPABASE_URL`)
- [ ] 6. `pnpm verify` green, reviewers run, retro done, PR ready
