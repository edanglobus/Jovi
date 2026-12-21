# Shape: Open balance on the web Past members row (B320)

## Scope

A past member row (B305) shows, next to the job count, whether money is still open with that
person: "settled", "owes $X" or "you owe $X". Erase stays allowed whatever the balance. Sources:
issue #552, closed with the recommended option ("A past member row shows the job count plus
"settled", "owes $X" or "you owe $X" (same words as Money), and Erase stays allowed either way,
since erase keeps money lines and removes only personal data"), the approved design
`design/web/new-job-type-share-big-exports-and-past-members-web/` `254:13008` ("38 jobs ·
settled"), and B116 (leave: "their balance stays for the owner to settle").

One new field on an existing read, its door into the ledger, and the row words. No new route,
table, column or index. The erase is unchanged.

## Contract change (`packages/shared/src/contract/identity.ts`, `pastMemberSchema`)

- New field `balanceCents`: `z.int().nullable()`, integer cents, the person's open balance in
  this business, the same number and direction as `listBalances` (`ledger.balances`): the sum of
  their ledger entries not in a settlement. Below 0 the person owes the business, above 0 the
  business owes them, 0 settled. `null` when the caller's actions here lack `balance.view_all`
  (checked live in the definer). Same route, same access (`team.erase`), same errors, `no-store`
- Not committed in the spec phase: a required field on an existing answer breaks typecheck in
  `members.repo.ts` and the B305 route tests (500) until the migration sends `balance_cents`,
  and the hooks refuse that. `test-writer` adds the field with the red tests (fixtures default
  `balanceCents: null`), runs `pnpm contract` and stages `apps/api/openapi.yaml`; the build adds
  `balance_cents` to `pastAnswer` in `members.repo.ts` with the migration

## Database (one new migration, build step)

- Door `ledger.tech_balances(business uuid) returns table (tech_id uuid, cents bigint)`: per tech,
  the sum of `ledger.entries` of the business with no `ledger.settlement_entries` row, the same
  sum `ledger.balances` uses. `security definer`, `search_path = ''`, granted to no one (as
  `jobs.tech_job_counts`): only `identity.past_members` runs it, so identity code never reads
  `ledger.entries`
- `create or replace identity.past_members`: same checks, rows, order and grants as
  `20261221003000_past_members.sql`; each row adds `balance_cents`:
  `coalesce(b.cents, 0)` when `platform.can(business, 'balance.view_all')`, else null. Erased
  rows carry it too (erase keeps money lines, B232)
- pgTAP: add lines to `supabase/tests/past_members.sql`

## API (`apps/api/src/modules/identity`)

- `members.repo.ts`: `pastAnswer` reads `balance_cents` into `balanceCents`. `listPast`,
  `listPastMembers` and the route are unchanged otherwise

## Web (`apps/web/src/features/team`)

- `past-members.ts` `pastMemberRow`: a not erased row's "What stays" reads
  - `balanceCents` 0: "38 jobs · settled"
  - below 0: "38 jobs · owes $416.50" (the person owes the business)
  - above 0: "38 jobs · you owe $63.00" (the business owes the person)
  - null (no `balance.view_all`): "38 jobs", as B305
  - The amount is `formatMoney` of the absolute cents (`@jovi/shared`), no sign: the words say
    who owes, as the Money drawer's `amountText`. Direction as Money's `techRows` (below 0 owes you)
- An erased row keeps the drawn "9 jobs · erased Nov 1" (design `254:13358`) and no button
- "Erase data" shows for every not erased row, any balance
- `src/i18n/en.ts`: `team.past.settled` "{jobs} · settled", `team.past.owes` "{jobs} · owes
  {amount}", `team.past.youOwe` "{jobs} · you owe {amount}". Lower case, as the design's
  "38 jobs · settled" and the #552 words
- `PastMembers.tsx`, the hook and the page are unchanged (the row's `stays` text changes only)

## Decisions (autopilot, inside the #552 default and the design)

- **Words** are #552's ("settled", "owes $X", "you owe $X"), lower case after the job count as
  the drawn "38 jobs · settled"; direction and number are Money's (`ledger.balances`)
- **`balance.view_all` gate**: permissions check actions, not roles. A caller with
  `team.erase` but not `balance.view_all` gets `null` and sees the job count only
- **Erased rows** keep the drawn words; the balance is still in the answer, and Money shows it
  as "Removed person owes you" (B232)

## Touches

- Folders: `packages/shared/src/contract` (identity), `apps/api/openapi.yaml`,
  `apps/api/src/modules/identity`, `supabase/migrations` (one new file), `supabase/tests`
  (`past_members.sql`), `apps/web/src/features/team`, `apps/web/src/i18n`
- Tables: none written. Read: `ledger.entries`, `ledger.settlement_entries` (through the
  `ledger.tech_balances` door), and B305's reads
