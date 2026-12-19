# References for B118

- Decision: issue 111 (Edan, 2026-12-14), backlog row B118
- Design: `design/web/new-communication-and-system-web/auth-log-in-default.png` (Figma `161:9554`)
- B97 session: `apps/web/src/features/auth/` (`supabase-auth-client.ts`, `tab-storage.ts`, `web-auth.ts`), spec `2026-12-14-2205-web-login`
- Session port: `apps/api/src/integrations/auth-session/` (ADR 0015), SMS routes `apps/api/src/modules/identity/adapters/http/sms-codes.routes.ts`
- Security design review 2026-12-15 (Design OK, nine points): folded into `shape.md` "Review points"
- Ending sessions: GoTrue `POST /auth/v1/logout?scope=local`; `identity.disable_member` in `supabase/migrations/20261213220500_disable_tech.sql`; B117 (issue 52)
- Supabase settings: `infra/terraform/modules/supabase-project/main.tf` (rotation, reuse interval)
- Supabase Auth: refresh token rotation and reuse detection; `auth.sessions.not_after` checked on refresh (GoTrue `Session.CheckValidity`); log out `scope=local` ends one session; `__Host-` cookie prefix (RFC 6265bis)
- Config flag pattern: `EXPO_PUBLIC_EMAIL_LOGIN` in `packages/shared/src/config/app-config.ts`; client address `apps/api/src/platform/http/client-ip.ts`
