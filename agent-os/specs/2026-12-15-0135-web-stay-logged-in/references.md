# References for B118

- Decision: issue 111 (Edan, 2026-12-14), backlog row B118
- Design: `design/web/new-communication-and-system-web/auth-log-in-default.png` (Figma `161:9554`)
- B97 session: `apps/web/src/features/auth/` (`supabase-auth-client.ts`, `tab-storage.ts`, `web-auth.ts`), spec `2026-12-14-2205-web-login`
- Session port: `apps/api/src/integrations/auth-session/` (ADR 0015), SMS routes `apps/api/src/modules/identity/adapters/http/sms-codes.routes.ts`
- Ending sessions: `identity.disable_member` in `supabase/migrations/20261213220500_disable_tech.sql`; B117 (issue 52)
- Supabase settings: `infra/terraform/modules/supabase-project/main.tf` (rotation, reuse interval)
- Supabase Auth: refresh token rotation and reuse detection; `auth.sessions.not_after` checked on refresh (GoTrue `Session.CheckValidity`); signOut revokes the session's refresh tokens
