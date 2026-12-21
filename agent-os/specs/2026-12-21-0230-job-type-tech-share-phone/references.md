# References for B299

- Design: `design/mobile/new-close-photo-big-exports-invite-and-job-edits/` (README),
  `business-settings-job-types-default.png` (`252:9257`),
  `business-settings-job-types-tech-share-sheet.png` (`252:9341`)
- Edan's decision: issue #485 (order job > job type > tech > business default; no Show to techs)
- API: spec `2026-12-20-1830-job-type-percent` (B298); contract `packages/shared/src/contract/jobs.ts`
  `listJobTypePercents`, `setJobTypePercent`, `listJobTypes`; `identity.ts` `listMembers`,
  `getBusinessSplit`
- Web version: spec `2026-12-21-0026-web-job-type-tech-share` (B300)
- Phone sheet to copy: spec `2026-12-19-0335-job-percent-screens` (B187),
  `apps/mobile/src/features/owner-job/tech-share.ts`, `components/TechShareSheet.tsx`
- Me tab: `apps/mobile/src/app/(tabs)/me.tsx`, `features/me/components/MeLinks.tsx`
- V0 acceptance F4 (whole percents 0-100), product-spec 8.6 (split percents owner only)
