# Shape: board rows carry job number and customer name (B121)

## Scope

The owner web dashboard (`design/web/01-dashboard-owner-and-dispatcher/`, Default, approved
2026-12-13) shows a "Job / customer" column in Team jobs today: the job number with the job type,
and the customer name under it. `GET /v1/board` gave neither (B100 spec, Out of scope). This item
changes only the board answer in the jobs contract and the database function behind it. Showing
the number and the name on screens is B186 (see Out of scope).

- **Job number**: already shipped by B155 (`BoardJob.number`, migration 20261215062200,
  tests in `supabase/tests/job_number.sql` and `board.repo.test.ts`). Nothing to build; this
  spec keeps it as a regression line
- **Customer name**: new, `customerName` on every board row

## Route (changed, additive)

| Method | Path        | Access         | Errors                                                            |
| ------ | ----------- | -------------- | ----------------------------------------------------------------- |
| GET    | `/v1/board` | `job.view_all` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

- Query and errors unchanged. `BoardJob` gains `customerName: string | null` (after `number`).
  Address and phone stay off the board
- `customerName` is the customer's saved name. It is `null` when:
  - the caller has no `customer.view` in the business (8.6 "See customer details": owner yes,
    tech only on own active job; a tech never reads the board anyway, so this guards a future
    role with `job.view_all` but not `customer.view`, like a custom role)
  - the customer has no name (a blank name at create saves null)
  - the customer was erased (B59: `deleted_at` set)
- Contract: change `boardJobSchema` in `packages/shared/src/contract/jobs.ts` and its doc line
  ("no address, phone or customer" becomes "no address or phone; the customer name only with
  `customer.view`"). Then `pnpm contract` for `apps/api/openapi.yaml`. Lands with the red tests
  (`test-writer`): a required field breaks typecheck of the repo and the board fixtures, and the
  hooks refuse a red commit

## Database

- Migration `20261215115000_board_customer_name.sql` (reserved version): `create or replace
  function jobs.board_row(saved jobs.jobs)` adds `'customer_name'`. The name comes through the
  customers door `customers.contact_by_id(business, customer) ->> 'name'` (a module reads only
  its own tables; dispatch's accept already uses it), only when
  `platform.can(saved.business_id, 'customer.view')`. Board size is tens of rows, so the
  per-row check is fine; the builder may compute it once in `jobs.board_at` instead
- `jobs.board_row` stays granted to no one. No table, column, RLS or audit change
- `board.repo.ts` parses `customer_name: z.string().nullable()` into `customerName`

## Decisions (autopilot, small and reversible)

- **Name only, no phone or address**: the design row shows only the name; 8.6 keeps contact
  details to who needs them
- **Null, not left out**: same as `techName`, the field is always there so the web table can
  show a fallback
- **Live check**: `customer.view` is read live in the database, like `job.view_all`, so a
  turned-off right hides names on the next read

## Out of scope

- Showing "#1042" and the customer name in web and phone rows (B186, needs a design check: the
  web design shows "J-1842", B155 says "#1042")
- Customer phone or address on the board, tapping a row (B101 job drawer)
- Search by customer name on the board (B24 search covers it)
