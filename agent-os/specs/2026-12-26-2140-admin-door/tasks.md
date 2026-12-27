# Tasks: the admin door

Status: approved
Spec approved by: Edan (ADR 0025 and paid-features spec, 2026-12-25, derived by autopilot) on 2026-12-26

- [x] 1. Spike: a session the API made reaches `aal2` and keeps it (`spike/`)
- [x] 2. Spec, contract `getAdminDoor`, the steps by hand in `infra/README.md`
- [x] 3. Red: tests of every acceptance line; `getAdminDoor` into `apiRoutes`, `pnpm contract`
- [x] 4. Stub: `auth.sessions.aal`, `auth.mfa_factors`, `auth.mfa_amr_claims` in `scripts/db/supabase-stub.sql` with Auth's own
      types (`auth.aal_level`, `auth.factor_type`, `auth.factor_status`), and in `supabase-only.json` and the exit plan of `infra/README.md`
- [x] 5. Green: migration `20261229140000_admin_door.sql` (table, trigger, `is_admin`, `check_admin`). db-reviewer
- [x] 6. Green: `codeAt` on the caller, `adminDoor`, `asAdmin`, the route in `modules/identity`
- [x] 7. The smoke check; TOTP on in `supabase/config.jsonc` for local
- [x] 8. Docs: `supabase/AGENTS.md` (functions and grants), `database/rls.md` (the table)
- [ ] 9. Security review, `pnpm verify` green, retro, PR
- [ ] 10. After B682 is live, Edan: the steps in `infra/README.md`, on dev first
