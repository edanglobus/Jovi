# References for B285

- Design: `design/web/new-business-setup-team-and-roles/setup-job-types-and-prices-step-2.png` (154:9180), README there
- Step 1: spec `agent-os/specs/2026-12-19-0905-web-create-account`, code `apps/web/src/features/setup`
- API: `packages/shared/src/contract/jobs.ts` `listJobTypes`, `addJobType`, `editJobType` (spec `2026-12-15-2100-edit-job-types`, B112)
- Pack data: `packages/shared/src/trade-packs/locksmith.ts` ("Other": `wrench`, 60 min, no prices)
- Web helpers: `features/ui` `centsOfText`, `firstBusinessWith`, `PageHeader`, `Table`, `TextField`; auth `useOnce`
