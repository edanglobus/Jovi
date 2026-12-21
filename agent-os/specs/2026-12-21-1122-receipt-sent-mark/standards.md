# Standards for B319

- `api/http-contract.md`: contract change first (additive field on `getJobMoney`); errors as B316
- `api/modules.md`, `api/events.md`, `global/encapsulation.md`: messaging owns the send fact; jobs reads it only through the `messaging.receipt_sent_at` door
- `database/migrations.md`, `database/rls.md`: new migration file (the merged `job_money` file is untouched, `create or replace` in the new one); new table with `business_id`, RLS on, no grant; definer functions with `search_path = ''`; audit trigger (`database/audit-and-delete.md`)
- `database/money-and-time.md`: `sent_at` UTC; shown in the business time zone
- `security/permissions.md`, `testing/permission-matrix.md`: owner vs tech, business A vs B, app roles refused
- `mobile/features.md`, `mobile/ui-and-design.md`: logic in `.ts`, the screen only passes data; text through `t()`
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words
