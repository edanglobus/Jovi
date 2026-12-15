# Tasks: Drop indexes made redundant by B176 (B206)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(rules from `reference/product-spec.md` 8, `scale-1000.md` and B176's Out of scope "dropping
indexes the new ones make redundant"; no new product decision)

- [x] 1. Save spec documentation
- [x] 2. pgTAP: fourth check in `supabase/tests/schema_rules.sql` (plain prefix twins, proven on a temporary bad table) and a test for the two dropped and two kept indexes (red: both old indexes still exist)
- [x] 3. Migration `20261215172000_drop_redundant_indexes.sql` (timestamp after the newest on `pre-develop` and in open PRs at build time), drops only (green)
- [x] 4. Docs: `standards/database/migrations.md` names the fourth check
- [x] 5. `pnpm verify` and `scripts/db-test.sh` green, retro done, PR ready with the destructive change note
