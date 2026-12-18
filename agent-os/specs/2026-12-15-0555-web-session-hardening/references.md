# References for B163

- Backlog row B163 (needs B118, merged in PR 202)
- B118 spec `agent-os/specs/2026-12-15-0135-web-stay-logged-in` (Design 7, "Test gap", "Notes for B107", `tasks.md` hosted checks)
- Web: `apps/web/src/features/auth/supabase-auth-client.ts` (`rememberedOn`, `REFRESH_RETRY_MS`), `web-session.ts`, tests `web-session.test.ts`, stub `apps/web/test/auth.fake.ts`
- Shared client network answer: `packages/shared/src/contract/client.ts` (no `status` when fetch throws)
- API (unchanged, already tested): `apps/api/src/integrations/auth-session/supabase.ts` (429 and 5xx throw unavailable), `auth-session.test.ts`, `apps/api/src/modules/identity/adapters/http/web-sessions.routes.test.ts`
- Supabase settings: `infra/terraform/modules/supabase-project/main.tf` (rotation, reuse interval 10); `infra/README.md` B107 note
- GoTrue: `auth.sessions.not_after` (`Session.CheckValidity`), refresh token rotation and reuse detection, `POST /auth/v1/logout?scope=local`
