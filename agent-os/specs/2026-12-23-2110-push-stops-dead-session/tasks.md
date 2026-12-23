# Tasks: Push stops when the session is gone (B512)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: backlog B512 (reviews of #772), product-spec F17 and 8.6.

- [x] 1. Save spec documentation
- [x] 2. Red: `push_tokens.sql`, the plan in `hot_query_plans.sql`, the new signature in `business_isolation.sql`
- [x] 3. Red: `push-tokens.routes.test.ts`, `push-sign-up.test.ts`, `auth-only-client.test.ts` (refused, offline, 5xx)
- [x] 4. Migration: `session_id`, `register_push_token`, `push_tokens_of`
- [x] 5. API: repo, use case and route pass the session; contract summary, `pnpm contract`
- [x] 6. Phone: `hasSavedSession()`, the check at app open, wired in `use-push-sign-up.ts`
- [x] 7. Docs: push line in `apps/mobile/AGENTS.md`, file comments that say the server keeps the token, the `sessionId` comment in `platform/http/token.ts`
- [ ] 8. `pnpm verify` and `pnpm test:db` green, reviews, retro, PR ready
