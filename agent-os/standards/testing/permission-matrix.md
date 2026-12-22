# Permission matrix tests

Every row of the permission matrix (`product-spec.md` 8.6) has tests for who may and who may
not, including cross-tech and cross-business denial (V0 acceptance, Security). Business
isolation for every table is automatic: `supabase/tests/business_isolation.sql` finds each
business table and only needs fixture rows of business A and B.

When a module adds a row's tests, write the test file here and drop the backlog item.

| Action (8.6)                    | Keys                                                | Tested in                                                                                                                                                                                                                                            |
| ------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create and assign jobs          | `job.create`, `job.assign`                          | B10, B13                                                                                                                                                                                                                                             |
| See jobs                        | `job.view_all`                                      | B10, B13, `board.sql` (B20), `unavailable_techs.sql` (B149)                                                                                                                                                                                          |
| Accept, statuses, close         | `job.accept`, `job.update_status`, `job.close`      | B13, B14, B16                                                                                                                                                                                                                                        |
| Edit amount after close         | `job.change_amount_after_close`                     | B17                                                                                                                                                                                                                                                  |
| Cancel job                      | `job.cancel`                                        | B16                                                                                                                                                                                                                                                  |
| See customer details            | `customer.view`                                     | `customers.sql` (B09), `work_view.sql` (B15, tech on own active job), B25, `board.sql` (B121)                                                                                                                                                        |
| Erase customer data (CCPA)      | `customer.erase` (owner only, B59)                  | `customer_erase.sql` (B59)                                                                                                                                                                                                                           |
| Balances and settlements        | `balance.view_all`, `settlement.manage`             | B17, B18                                                                                                                                                                                                                                             |
| Monthly analytics               | `analytics.view_all`                                | B26                                                                                                                                                                                                                                                  |
| Export to Excel                 | `export.run`                                        | B27                                                                                                                                                                                                                                                  |
| Import from Excel               | `import.run`                                        | V1 import item, not in V0 (owner only)                                                                                                                                                                                                               |
| Manage techs and split percents | `team.manage`                                       | `identity_rls.sql` (reads), `tech_invites.sql` (B08), `neutral_invite.sql` (B45), `split_percents.sql` (B110), `disable_tech.sql` (B29), `re_enable_tech.sql` (B111), `job_percent.sql` (B65), `team_list.sql` (B114), `job_type_percent.sql` (B298) |
| Business settings, permissions  | `business.manage`                                   | `supabase/tests/owner_onboarding.sql` (B07), `split_percents.sql` (B110 default)                                                                                                                                                                     |
| Send feedback (B327)            | none: `signed_in` + `assertMember`, any live member | `feedback.sql` (B327), `support.routes.test.ts` (B327)                                                                                                                                                                                               |
| Invoices (B335)                 | `job.close` (a tech: own jobs only)                 | `invoices.sql`, `invoices.routes.db.test.ts` (B335)                                                                                                                                                                                                  |

- `identity.users` has no `business_id` (a person can be in many businesses), so the generic
  suite names it as an exception; `supabase/tests/identity_rls.sql` covers it
- Keys must match the `identity.permissions` catalog both ways; `business_isolation.sql` fails
  when a key is added or removed without updating its matrix list
- API side: each route declares its key (`requirePermission`, a gate over all the caller's
  businesses) and calls `assertCan(caller, record.businessId, key)` in the handler. HTTP tests:
  the allowed role, a denied role (403) and a user of another business (404)
