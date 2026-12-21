# References for B300

- Design: `design/web/new-job-type-share-big-exports-and-past-members-web/` (README there),
  `setup-job-types-and-prices-tech-share.png` (`253:12562`), `...-tech-share-error.png` (`253:12797`)
- Edan's decision: issue #485 (order job > job type > tech > business default; no Show to techs)
- API: spec `2026-12-20-1830-job-type-percent` (B298); contract `packages/shared/src/contract/jobs.ts`
  `listJobTypePercents`, `setJobTypePercent`; `identity.ts` `getBusinessSplit`
- Page: spec `2026-12-19-1130-web-setup-job-types` (B285), code `apps/web/src/features/setup`
- V0 acceptance F4 (whole percents 0-100), product-spec 8.6 (split percents owner only)
