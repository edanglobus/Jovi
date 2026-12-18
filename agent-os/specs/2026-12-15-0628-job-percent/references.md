# References

- `agent-os/product/reference/product-spec.md`: F4 (split, "overridable per tech or per job"),
  8.6 permission matrix and audit log
- `agent-os/product/reference/v0-acceptance.md`: F4 (percent order, whole numbers 0-100)
- B110 tech and default percent: `agent-os/specs/2026-12-15-0529-tech-percent`
- Close, correction, preview: `agent-os/specs/2026-12-14-0400-close-job`,
  `2026-12-14-0600-ledger-balance`, `2026-12-14-2105-close-split-preview`
- Code: `apps/api/src/modules/ledger/domain/split.ts` (`pickSplitPercent`),
  `apps/api/src/modules/jobs/application/close-job.ts`, migrations `20261214040000_close_job.sql`,
  `20261214210500_close_preview.sql`
- Designs: none for a job percent (phone or web)
