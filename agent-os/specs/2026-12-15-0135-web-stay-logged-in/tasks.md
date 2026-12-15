# Tasks: Web "Stay logged in for 30 days" (B118)

Status: approved
Spec approved by: Edan (issue 111 decision + V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract `startWebSession`, `refreshWebSession`, `endWebSession`, `webAccessSchema`, `WEB_SESSION_HEADER` in `packages/shared/src/contract/identity.ts` (not in `identityRoutes` yet)
- [ ] 2. Write failing tests (red): pgTAP `supabase/tests/web_sessions.sql`; Terraform rotation pin in `apps/api/src/platform/config.test.ts`; session port adapter and fake; `web-sessions` application and route tests; web `web-session`, `supabase-auth-client`, `auth-pages`, `vite.config` tests. Add the three routes to `identityRoutes`, run `pnpm contract`, stage `apps/api/openapi.yaml`
- [ ] 3. Migration: `not_after` in `scripts/db/supabase-stub.sql`; `identity.remember_web_session`, `identity.web_session_ends_at`, `identity.end_web_session` granted only to `jovi_api`; list them in `tests/business_isolation.sql`
- [ ] 4. Session port `refresh` (Supabase adapter, fake, unavailable); identity `application/web-sessions.ts`, db calls, `adapters/http/web-sessions.routes.ts` (header, cookie, limiter); mount from `mountIdentityRoutes` (no `app.ts` change)
- [ ] 5. Web: checkbox on the log in page (i18n key), `web-session.ts` (memory access token, timed refresh, log out), remembered mode in `supabase-auth-client.ts` (no storage, no auto refresh, `realtime.setAuth`), `vite.config.ts` dev proxy
- [ ] 6. Docs: `apps/web/AGENTS.md` and `standards/web/app.md` (session: tab storage, or with the box an HttpOnly cookie through `/auth/web-session`, never `localStorage`), `supabase/AGENTS.md` (the three functions, `not_after`), B97 spec's "Out of scope" line points here, infra README note for B107 (forward `/auth/web-session/*` on the web origin)
- [ ] 7. `pnpm verify` green, reviewers (security-reviewer required: auth), retro done, PR ready

## Hosted checks (not for autopilot)

- First hosted project: confirm Supabase Auth refuses a refresh past `auth.sessions.not_after`
  and that the function owner may update `auth.sessions` (same check as `disable_member`, B31)
- B107: the web's host forwards `/auth/web-session/*` to the API on the web's own origin
