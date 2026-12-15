# Tasks: DB index and RLS check in CI (B176)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(rules from `reference/product-spec.md` 8 and backlog row B176; no new product decision)

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/schema_rules.sql` (three catalog checks, each also proven on a temporary bad table or policy) and `supabase/tests/hot_query_plans.sql` (seed, four plans) (red: checks 1 and 2 fail on today's schema)
- [x] 3. Migration `20261215111000_fk_indexes.sql` with the indexes the checks name (green)
- [x] 4. Docs: `standards/database/rls.md` and `migrations.md` name the checks; `supabase/AGENTS.md` one line; `db-migration` skill step to run them
- [x] 5. `pnpm verify` and `scripts/db-test.sh` green, retro done, PR ready
