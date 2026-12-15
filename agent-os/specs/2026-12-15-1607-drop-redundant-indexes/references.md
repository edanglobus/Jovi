# References

- `supabase/migrations/20261215111000_fk_indexes.sql`: B176's indexes, header says old ones became redundant
- `supabase/migrations/20261215103400_fix_requests.sql`: the two indexes dropped here (B69)
- `agent-os/specs/2026-12-15-1110-db-ci-check/`: B176 spec, Out of scope names this step
- `supabase/tests/schema_rules.sql`: checks 1 to 3, pattern for check 4 and its bad-table proof
- `supabase/tests/hot_query_plans.sql`: the indexes hot queries rely on
- `agent-os/product/reference/product-spec.md` 8, `agent-os/product/scale-1000.md`
