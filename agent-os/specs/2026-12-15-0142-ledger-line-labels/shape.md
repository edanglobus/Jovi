# Shape: Tech ledger lines name the job type (B142)

## Scope

Follow-up of B91 (spec `2026-12-14-2034-tech-ledger-lines`, "Out of scope": what a line names).
Issue #131, coordinator default: a line reads the job type and job number with the date
("Repair · #1042 · Dec 11"), tap opens the job, corrections keep "Amount corrected", never the
customer name or address. This spec builds the part that exists today:

- **Job type, yes.** `listLedgerEntries` answers each line's job type name
  (`jobs.job_types.name`, the same "job title" B141 uses). A `job` line's title is the type
  name ("Repair") in place of "Job"; a `correction` line keeps "Amount corrected" and its detail
  reads "Repair · Dec 11". No type (no job on the entry): the B91 words stay
- **Job number, no.** Jobs have no number today (no `number` column, no contract field). B155
  adds it; then the line grows "· #1042". Not invented here
- **Tap, no.** Every ledger entry is for a closed job, and the tech's only job screen
  (`/job/[jobId]`, `getJobWork`) answers active jobs only, so a tap would land on "Job not
  found". A closed-job view for a tech needs a route and a screen with no design in `design/`
  (asked in `needs-edan`)

Design: no new screen. Same row as B91 (title, muted detail line, amount on the right,
`design/mobile/earnings/earnings-my-settle-ups-history.png`); only the words change.

## Routes

Changed: `GET /v1/ledger-entries` (`listLedgerEntries`, `packages/shared/src/contract/ledger.ts`).
Same method, path, access (`balance.view_own`), query and errors (400 `validation_failed`, 404
`not_found`). Only the answer grows: `pageOf(listedLedgerEntrySchema)` in place of
`pageOf(ledgerEntrySchema)`:

```ts
/** A ledger entry as the tech's lines list it: with the words its row shows (B142). */
export const listedLedgerEntrySchema = ledgerEntrySchema.extend({
  jobTypeName: z
    .string()
    .nullable()
    .describe("The job's type name, e.g. Repair; null when the entry has no job"),
});
export type ListedLedgerEntry = z.infer<typeof listedLedgerEntrySchema>;
```

Exported from `packages/shared/src/index.ts` next to the ledger lines. `getSettlement`,
`closeSettlement` and `ledgerEntrySchema` stay as they are. Run `pnpm contract` and commit
`apps/api/openapi.yaml` in the **first build commit** with the handler: a changed answer on an
existing route fails typecheck until the handler returns the field (learning B83, as B141).

## Database

New migration `supabase/migrations/<ts>_ledger_line_labels.sql`, no table change (`jobs.jobs`
and `ledger.entries` untouched):

- `jobs.type_name(business uuid, job uuid) returns text`: the job's type name, or null when no
  such job in that business. Granted to no one; only the definer function below calls it. It
  keeps the name of a type or job deleted later, so an old line still reads right (history,
  not a live view)
- `ledger.entries_page` replaced (`create or replace`, same signature and grants): each entry
  adds `job_type_name` from that door. Who may read the page is unchanged (own lines, or any
  tech's with `balance.view_all`), so the name reaches only someone who already sees the line
- Ledger reads jobs data only through this door (`standards/api/modules.md`).
  `ledger.entry_answer` (used by `getSettlement`) is unchanged

Not personal data: the type name is `personal = false`. Never the customer, address or notes.

## API

`ledger.repo.ts`: a `listedEntryRow` that reads `job_type_name` (keep `entryRow` for
settlements); `list-entries.ts` and its port answer `ListedLedgerEntry`.

## App

`features/money/lines.ts`: `ledgerLine(entry: ListedLedgerEntry, zone)`. Job: title
`jobTypeName ?? t("money.lines.job")`, detail the date. Correction: title "Amount corrected",
detail `"<type> · <date>"` when the type is known (`money.lines.detail` key with the separator,
through `t()`), else the date. `ledger-lines.ts` page types move to `ListedLedgerEntry`.

## Touches

`apps/api/src/modules/ledger`, `packages/shared/src/contract` (ledger), `apps/mobile/src/features/money`,
`apps/mobile/src/i18n/en.ts` (`money.lines.*` only), new migration (functions
`jobs.type_name`, `ledger.entries_page`; no table). Not identity, messaging, dispatch; no
change to `jobs.jobs`.
