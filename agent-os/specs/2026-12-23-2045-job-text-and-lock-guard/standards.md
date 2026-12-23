# Standards for this spec

- `api/http-contract.md`: contract first, `pnpm contract`; installed apps must still read every answer
- `security/input-and-data.md`, `security/permissions.md`: check input at the door, deny by default
- `database/rls.md`, `database/migrations.md`, `supabase/AGENTS.md`: new migration only, newest body, pgTAP
- `global/reuse.md`: `control-characters.ts`, `cleanLine`, `jobs.take_back` as the lock pattern
- `mobile/features.md`, `web/app.md`: thin screens, logic in plain files
- `testing/tdd.md`: Given/When/Then names
