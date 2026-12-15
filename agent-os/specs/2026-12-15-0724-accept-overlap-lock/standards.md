# Standards for B140

- `database/migrations.md`: new migration, never edit a merged one; `create or replace` keeps signatures
- `database/rls.md`: definer functions granted to `jovi_api` only; the helper granted to no one
- `testing/test-types.md`: DB API test `*.db.test.ts` in `pnpm test:db`; pgTAP in `supabase/tests`
- `testing/tdd.md`: one test per acceptance line, same words; see it red first
- `global/encapsulation.md`: dispatch calls jobs functions, never changes them (B160 owns jobs)
- Learnings 2026-12-14 [db]: lock the job row first, then offers, then other locks
- ADR 0014 (API role `jovi_api`)
