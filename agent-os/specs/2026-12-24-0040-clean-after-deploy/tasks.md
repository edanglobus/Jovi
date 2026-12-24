# Tasks: Clean after deploy

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24
(each line comes from backlog rows B447, B529 and B538)

- [x] 1. Spec
- [x] 2. Red, pgTAP: new `supabase/tests/clean_after_deploy.sql` for the new database lines
- [x] 3. Red, API: the paid lines in the invoice email tests and the "queued before" test in
      `invoice-files.db.test.ts`; no settings set
- [x] 4. Update the tests of what goes:
  - delete `supabase/tests/stored_job_number.sql`
  - `login_without_sms.sql`: the last test (counts without a purpose), and lower its plan
  - `estimate_approve_page.sql`: the part "The API version from before this change", and lower its plan
  - `invoice_paid_copy.sql`: the test of the version before B452
  - the `set local` of both settings in `estimate_approve_page.sql`, `estimate_email_failed.sql`,
    `estimate_link_email.sql` and `invoice_paid_copy.sql`
  - `business_isolation.sql`: the three dropped functions
  - `estimates.sql` sends without the setting and its businesses have no postal address: give them one
- [x] 5. Green: the migration, copying each function's newest body
- [x] 6. Green: the API changes and the three `Refused` copies (look at PR 871's files first)
- [x] 7. `supabase/AGENTS.md`
- [ ] 8. Before merge: `develop` still has B407, B411, B452 and B333, and its last Deploy run is green
- [x] 9. `pnpm verify` green, retro, PR body says what the migration drops
