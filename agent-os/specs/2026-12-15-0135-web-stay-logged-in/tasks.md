# Tasks: Web "Stay logged in for 30 days" (B118)

Status: approved (amended 2026-12-15 after the security design review: `shape.md` "Review points")
Spec approved by: Edan (issue 111 decision + V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract `startWebSession`, `refreshWebSession`, `endWebSession`, `webAccessSchema`, `WEB_SESSION_HEADER` in `packages/shared/src/contract/identity.ts` (not in `identityRoutes` yet)
- [x] 2. Write failing tests (red): pgTAP `supabase/tests/web_sessions.sql`; Terraform rotation pin in `apps/api/src/platform/config.test.ts`; session port adapter and fake (`refresh`, `logOut`); `Caller.sessionId` in the `token` test; `EXPO_PUBLIC_WEB_STAY_LOGGED_IN` in the `app-config` and web `config` tests; `web-sessions` application and route tests; web `web-session`, `supabase-auth-client`, `auth-pages`, `vite.config` tests. Add the three routes to `identityRoutes`, run `pnpm contract`, stage `apps/api/openapi.yaml`
- [x] 3. Migration: `not_after` in `scripts/db/supabase-stub.sql`; `identity.remember_web_session`, `identity.web_session_ends_at` (`plpgsql`) granted only to `jovi_api`, no delete function; list them in `tests/business_isolation.sql`
- [x] 4. Session port `refresh` and `logOut` (`/auth/v1/logout?scope=local`; Supabase adapter, fake, unavailable); `Caller.sessionId` from the `session_id` claim (`platform/http/token.ts`); identity `application/web-sessions.ts`, db calls, `adapters/http/web-sessions.routes.ts` (header, bearer on start, `__Host-` cookie, limiter; remember before rotate; once rotated set the cookie or end on purpose); mount from `mountIdentityRoutes` (no `app.ts` change)
- [x] 5. Web: `EXPO_PUBLIC_WEB_STAY_LOGGED_IN` in `packages/shared/src/config/app-config.ts` (default off) and `on` in the local `apps/web/public/config.json`; checkbox on the log in page only with the flag (i18n key), start with bearer, `web-session.ts` (memory access token, timed refresh, log out, one refresh on a 401 before `endWebSession`), remembered mode in `supabase-auth-client.ts` (no storage, no auto refresh, `realtime.setAuth`), `vite.config.ts` dev proxy
- [x] 6. Docs: `apps/web/AGENTS.md` and `standards/web/app.md` (session: tab storage, or with the box an HttpOnly cookie through `/auth/web-session`, never `localStorage`), `supabase/AGENTS.md` (the two functions, `not_after` as the only write into `auth`), B97 spec's "Out of scope" line points here, infra README note for B107 (forward `/auth/web-session/*` on the web origin, flag on, `TRUSTED_PROXY_COUNT` 2, hosted `not_after` check, GoTrue refresh limit now global)
- [ ] 7. `pnpm verify` green, reviewers (security-reviewer required: auth), retro done, PR ready

## Hosted checks (not for autopilot)

- Before B107 turns the flag on, on `supabase start` once and on the first hosted project:
  `auth.sessions.not_after` exists (undocumented GoTrue column), GoTrue refuses a refresh past it,
  the function owner may update `auth.sessions` (as for `disable_member`, B31), and
  `logout?scope=local` ends only that session. Missing column fails safe: start answers 503
- B107: the web's host forwards `/auth/web-session/*` to the API on the web's own origin, sets
  `EXPO_PUBLIC_WEB_STAY_LOGGED_IN=on` and `TRUSTED_PROXY_COUNT=2`; GoTrue's per-IP refresh
  limit is now shared by all web users (watch it)
