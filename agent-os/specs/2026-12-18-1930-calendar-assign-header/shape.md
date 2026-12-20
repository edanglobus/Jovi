# Shape: Web calendar assign drawer header (B228)

## Scope

The web calendar's Assign tech and Move drawers (B147) show the header and summary the approved
design shows: job number, customer name and quoted price, and "offered to N" or the tech who holds
the job. B147 left them out because the calendar answer has none of them (its "Out of scope").
Sources: the approved design `design/web/calendar-week-and-assign/` (Assign tech / Drawer
`188:9350`: "J-1852 · Unassigned · offered to 2", Customer "Jordan Patel · $95 quoted"; Move to
another tech / Drawer `188:9768`: "J-1838 · Scheduled · Dani", Customer "Ana Ruiz · $300 quoted"),
product spec 8.6 (customer contact needs `customer.view`), the B121 board rule (customer name only
with `customer.view`, erased customer reads null), B185 (job number on every job answer).

## Where the data comes from

The free-techs answer (B145), not the calendar answer. The drawer already asks it once, it already
needs `job.assign` (the drawer's own permission), and the calendar stays small (each of tens of
blocks a week would need a customer read). Additive: a new `job` object next to `techs`.

| Field              | Source in `jobs.free_techs` (new migration, `create or replace`)                    |
| ------------------ | ----------------------------------------------------------------------------------- |
| `number`           | `jobs.jobs.number`                                                                  |
| `customerName`     | `customers.contact_by_id(...) ->> 'name'` only when `platform.can(customer.view)`   |
| `quotedPriceCents` | `jobs.jobs.quoted_price_cents` (null when not set)                                  |
| `offeredTo`        | `cardinality(dispatch.open_offer_tech_ids(...))` when status is `offered`, else `0` |

Same rules as `jobs.board_row` (B121, B149), so the board and the drawer never disagree.

## Contract (`packages/shared/src/contract/jobs.ts`)

- New `freeTechsJobSchema` (exported, with type `FreeTechsJob`): `number` (`jobNumberSchema`),
  `customerName` (string, nullable), `quotedPriceCents` (int, nullable, cents), `offeredTo` (int >= 0)
- Not wired yet: the red step (`test-writer`) adds `job: freeTechsJobSchema` to the
  `getFreeTechs` response, updates the free-techs repo parse and runs `pnpm contract`. Wiring it
  now would break the API typecheck and the openapi drift test before any test exists

## Routes used

| Route                                    | Change                                                   |
| ---------------------------------------- | -------------------------------------------------------- |
| `GET /v1/jobs/{jobId}/free-techs` (B145) | Answer gains `job` (additive). Access stays `job.assign` |

No new route. No table change.

## Web (`apps/web/src/features/calendar`)

- `assign.ts`: `headerLine(...)` and `customerLine(...)` as plain logic
- `AssignDrawer.tsx`: eyebrow and a Customer fact under Where, from the free-techs `job`
- Words through `t()`; money with `formatMoney(..., { trimZeroCents: true })` from `@jovi/shared`

## Defaults decided here (small, reversible UX)

- Job number reads `#1852` (the app's `jobs.number` key and B185), not the design's `J-1852`
- The status word stays B147's status label ("Offered", "Accepted"), not the design's
  "Unassigned" / "Scheduled": B147 approved those labels and the legend uses them
- Until the free-techs answer lands, or when it fails, the eyebrow is the status alone (as today)
  and the Customer row does not show
- Customer row: "name · $95 quoted"; name only when no price; "$95 quoted" only when no name; no
  row when neither

## Touches

- Folders: `apps/web/src/features/calendar`, `apps/web/src/i18n`, `apps/api/src/modules/jobs`
  (free-techs repo parse only), `packages/shared/src/contract` (jobs), `supabase/migrations`
  (new file replacing `jobs.free_techs`), `apps/api/openapi.yaml`
- Tables: none changed (reads `jobs.jobs`, the customers door, `dispatch` open offers)

## Changes during build

- Permissions line: a caller without `job.assign` gets 403, not 404. The free-techs route already
  answers 403 for that (B145) and this item keeps it; the acceptance line said 404 by mistake
- Web examples use five digit numbers (`#11852`, `#11853`, `#11838`): the web check for raw hex
  colors reads `#1852` as a color. The API and SQL examples keep `#1852`
