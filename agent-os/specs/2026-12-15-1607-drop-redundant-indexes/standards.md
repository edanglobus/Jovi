# Standards for B206

- `agent-os/standards/database/migrations.md` (indexes in their own migration, not `concurrently`, no drop without a PR note: expand, migrate, contract)
- `agent-os/standards/testing/test-types.md`, `tdd.md` (pgTAP, one assertion per acceptance line)
- `supabase/AGENTS.md` (tests run through `scripts/db-test.sh`, CI job `db`)
