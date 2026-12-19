# References for B179

- Backlog row B179; `agent-os/product/scale-1000.md` (row B179, "Rules the rows share")
- Routes: `listJobTypes` (`packages/shared/src/contract/jobs.ts`), `getBusinessDetails`,
  `listMembers` (`.../identity.ts`); `mountRoute` in `apps/api/src/platform/http/route.ts`
- App reads: phone `apps/mobile/src/features/new-job/hooks/use-job-types.ts`; web
  `apps/web/src/features/jobs/hooks/use-jobs.ts`, `apps/web/src/features/new-job/hooks/use-new-job.ts`,
  `apps/web/src/features/team/hooks/use-team.ts`; phone `QueryProvider` (clears on sign out)
- Hono middleware: `hono/compress` (gzip); ETag done in `mountRoute` so it runs after access
- Related: B117 (a disabled tech is blocked at once), B180 (load test measures the win)
