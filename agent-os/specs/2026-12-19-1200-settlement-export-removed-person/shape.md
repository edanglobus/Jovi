# Shape: "Removed person" in the settlement and jobs exports (B288)

Source: `agent-os/specs/2026-12-19-2300-tech-deletion-request` (B232) Out of scope ("reports"),
follow-up of B283 (`agent-os/specs/2026-12-19-1100-removed-person-label`, PR #479), which made
the screens and the tech pay sheet say "Removed person" for an erased person.

## Problem

Since B232 the API reads a person's name through `identity.member_name`, null for a person
erased in the business. The rows keep the person's id. Three Excel sheets in the analytics
module still write their own fallback for that null:

| Sheet (file)                                                         | Field (id)                                                       | Today      |
| -------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------- |
| Settlement export, Summary row Tech (`export-settlement.ts`)         | `SettlementForExport.techName` (`settlement.techId`, never null) | blank cell |
| Jobs export, Jobs sheet Technician (`export-jobs.ts` `jobsSheet`)    | `JobListItem.techName` (`techId`)                                | blank cell |
| Jobs export, Per tech sheet Technician (`tech-summary.ts` `linesOf`) | `JobListItem.techName` (`techId`)                                | blank cell |

## The rule (same as B283)

A cell says "Removed person" only when the row **has the person's id** and the name is null.

- Settlement: a settlement always has a tech (`settlementSchema.techId` is not nullable), so a
  null `techName` is always an erased person
- Jobs sheet: `techId` null means "no tech yet" (offered, new, canceled before taking): the
  cell stays blank, as today. `techId` set with a null name is an erased person
- Per tech sheet: jobs with no tech id keep their one "Unassigned" line, last. A tech id with a
  null name gets "Removed person" on its own line (lines stay one per id, so two erased people
  are two lines), sorted by name like any other line

## One word in the module

`REMOVED_PERSON` moves from `export-tech-pay.ts` to `application/sheet-cells.ts` (already "cell
helpers shared by the Excel exports of this module") and is exported there. The tech pay,
settlement and jobs sheets import it from `./sheet-cells`. All four files are in the analytics
module, so no module's internals are crossed and nothing goes in `@jovi/shared` (the apps have
their own `t("person.removed")`).

## Not changed

No route, contract, database, permission or design change. Counts, cents and totals of every
sheet read the same. The audit rows (job counts) stay the same.

## Out of scope

- The compare export (`export-compare.ts`): it has no tech column
- Names of other people in exports (customers, `closedBy`): not in these sheets as names
- The phone's own settle-up export words: done in B283
