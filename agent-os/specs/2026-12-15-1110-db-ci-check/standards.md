# Standards for B176

- `agent-os/standards/database/rls.md` (wrap caller functions in `select`; `my_business_ids_with` on big tables)
- `agent-os/standards/database/migrations.md` (indexes in their own migration, `if not exists`, not `concurrently`)
- `agent-os/standards/testing/test-types.md`, `tdd.md` (pgTAP, one assertion per acceptance line)
- `supabase/AGENTS.md` (tests run through `scripts/db-test.sh`, CI job `db`)
