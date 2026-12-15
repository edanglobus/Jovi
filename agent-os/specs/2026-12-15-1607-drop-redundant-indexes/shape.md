# Shape: Drop indexes made redundant by B176 (B206)

## Scope

B176 (`supabase/migrations/20261215111000_fk_indexes.sql`) added the indexes the schema rules ask
for and dropped none: "some old ones become redundant, dropping them is a later contract step"
(B176 `acceptance.md` Out of scope). This item is that contract step. Every index costs a write on
each insert and update; at 1,000 users (`agent-os/product/scale-1000.md`) a copy that no read
needs is pure cost. Source rule: `reference/product-spec.md` 8 (composite indexes start with
`business_id`, so the composite one serves the `business_id`-only lookups too).

## Which index is redundant

An index is redundant only when all of these hold:

- Another valid btree index on the same table has its key columns as its leading columns, same
  order and sort, and covers every row it covers (plain, or the same condition)
- It is not unique, not a primary key and backs no constraint
- No query or uniqueness rule relies on it: no hot query in `supabase/tests/hot_query_plans.sql`
  names it, and no read filters on its own condition

Measured on `pre-develop` at ef3417d (all migrations applied, catalog query over every app
schema). Two indexes, both on `ledger.fix_requests` (B69, `20261215103400_fix_requests.sql`),
both added there only "so a delete or check on the parent row does not scan this table":

| Drop                                                                 | Kept twin (B176)                                      | Why it is redundant                                      |
| -------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------- |
| `fix_requests_business (business_id)`                                | `fix_requests_business_job (business_id, job_id)`     | single column, leading prefix of a plain index           |
| `fix_requests_answered_entry (answered_entry_id) where ... not null` | `fix_requests_answered_entry_all (answered_entry_id)` | partial twin: same key, the plain one holds all its rows |

After the drops the B176 rules still pass: `fix_requests_business_job` starts with `business_id`,
and the `answered_entry_id` foreign key keeps `fix_requests_answered_entry_all`.

## Looked at and kept

| Index                                                                        | Why kept                                                                                                                                                                  |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jobs.jobs_business_open (business_id) where open`                           | partial, named by the owner board hot query (`hot_query_plans.sql`)                                                                                                       |
| `dispatch.job_offers_tech_open (tech_id) where answer is null`               | partial twin of B176's `job_offers_tech`, but the tech's open offers read filters on its condition (`offer_area.sql`, `hand_back.sql`): smaller and the read relies on it |
| `jobs.jobs_customer_open`, `jobs_customer_start`                             | different conditions, each serves its own read                                                                                                                            |
| `entries_tech`, `settlements_tech`, `jobs_tech`, `*_user` single-column ones | lead with a different column than any composite index; they serve the foreign keys                                                                                        |
| Unique and constraint-backed indexes                                         | never dropped (they enforce a rule)                                                                                                                                       |

## The change

1. A guard so it cannot come back: a fourth check in `supabase/tests/schema_rules.sql`. No plain
   (non-partial), non-unique btree index without expressions, backing no constraint, has key
   columns that are the leading columns (same order, sort, operator class and collation) of
   another plain btree index on the same table. Proven on a temporary bad table like checks 1 to 3.
   Partial twins are not checked automatically (whether a read relies on the condition is a
   judgment); this spec lists them by hand
2. One migration, indexes only, in its own file (`standards/database/migrations.md`):
   `drop index if exists ledger.fix_requests_business;` and
   `drop index if exists ledger.fix_requests_answered_entry;`. Not `concurrently` (one implicit
   transaction per file); the table is pilot size, so the short lock is fine
3. File name: placeholder `<timestamp>_drop_redundant_indexes.sql`. At build time its timestamp
   must sort after the newest migration on `pre-develop` and in every open PR (today the newest
   is `20261215163000_archive_average.sql` in #298)

## Open PRs checked (292, 293, 296, 297, 298)

None touches `ledger.fix_requests` or adds or uses either index. Only #298 has a migration
(`20261215163000_archive_average.sql`, no index).

## Routes

No route added or changed. No table or column added or changed.

## Destructive change note

Drop of two indexes only (contract step of B176's expand). No data is lost; undo is
`create index` with the old definition. Written in the PR body.
