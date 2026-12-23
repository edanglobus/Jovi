# Standards for this spec

- `api/http-contract.md`: contract first, `pnpm contract`; installed apps must still read every answer
- `security/input-and-data.md`, `security/permissions.md`: check input at the door, deny by default
- `database/rls.md`, `database/migrations.md`, `supabase/AGENTS.md`: new migration only, newest body, lock order, pgTAP
- `global/reuse.md`: `control-characters.ts`, `jobs.sees_customer`
- `mobile/features.md`, `web/app.md`: thin screens, words through `t()`
- `testing/tdd.md`: Given/When/Then names
