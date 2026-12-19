# References

- `reference/product-spec.md` 8.6 permission matrix and tenant isolation
- `reference/v0-acceptance.md` "Security and permissions (all features)"
- `supabase/tests/identity_rls.sql` (B03): the per-table isolation tests this suite generalizes
- B06 audit log (PR #20): adds `audit.log` (a business table no app role reads) and
  `audit.columns` (a named exception); the suite passes with it
- ADR 0010 (many businesses, B34)
