# References for B105

- Design (approved 2026-12-13): `design/web/new-customers-owner-and-dispatcher/` Customers list Default (Figma `154:7240`), Empty (`154:8480`), Long content (`154:8753`), Customer detail Drawer (`154:7646`). Merge duplicates modal (`154:8092`) not built (issue #206)
- Older frame: `design/web/jobs-and-customers/jobs-and-customers-customers-table-default.png` (the newer folder wins)
- Routes: `packages/shared/src/contract/customers.ts` `searchCustomers` (spec `../2026-12-15-0157-customer-history/`), `jobs.ts` `searchJobs` with `customerId` (spec `../2026-12-14-2130-search-filters/`), `getCalendar` (time zone)
- DB: `supabase/migrations/20261215053000_customer_history.sql` (`customers.search`, `jobs.customer_spent`), index `jobs_customer_start` (`20261214213100_job_search_indexes.sql`)
- Web pattern: `apps/web/src/features/jobs/` (spec `../2026-12-15-0030-web-jobs-table/`), layout and Drawer `../2026-12-14-2230-web-layout/`
- Phone counterpart: `apps/mobile/src/features/customers/` (B25)
- Open product questions: issue #206 (Owes, duplicates and merge)
