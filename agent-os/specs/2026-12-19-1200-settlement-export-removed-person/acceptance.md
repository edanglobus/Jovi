# Acceptance: "Removed person" in the settlement and jobs exports (B288)

Dani was erased in Key Pro (B232): her rows keep her tech id and the API reads her name as
null. Olivia is Key Pro's owner with `export.run`. The word is "Removed person", the same as the
tech pay sheet (B283).

## Settlement export (`archive.routes.test.ts`)

- [x] Given Dani's closed settlement and a null tech name, when Olivia exports it, then the Summary row Tech cell reads "Removed person"
- [x] Given Dani's closed settlement and a null tech name, when Olivia exports it, then the Closed at, Moves, Jobs and Total cells and the Jobs and Moves sheets read the same as with a name
- [x] Given Ann's closed settlement with her name, when Olivia exports it, then the Summary row Tech cell still reads "Ann"

## Jobs export (`export.routes.test.ts`)

- [x] Given a job with Dani's tech id and a null tech name, when Olivia exports the list, then its Jobs sheet Technician cell reads "Removed person"
- [x] Given a job with no tech id, when Olivia exports the list, then its Jobs sheet Technician cell is still empty
- [x] Given done jobs of Dani with a null tech name, when Olivia exports the list, then the Per tech sheet has a "Removed person" line with her jobs, done, canceled, amount and average
- [x] Given two erased people with null names, when Olivia exports the list, then the Per tech sheet keeps one "Removed person" line per tech id, not one line for both
- [x] Given jobs with no tech id next to Dani's, when Olivia exports the list, then they still show on one "Unassigned" line, last

## One word (`sheet-cells`)

- [x] Given the analytics application source, when it is searched, then "Removed person" is written once, in `sheet-cells.ts`, and the tech pay sheet still writes it for a null name

## Permissions

- No change: the settlement export keeps `export.run` or own settlement checked live, the jobs
  export keeps its audit door; business A's rows never show in B's file (existing tests stay green)

## Money edge cases

- No amount changes: cents, signs, averages and totals read the same with or without the name

## Out of scope

- The compare export (no tech column), other people's names, the phone's own settle-up export
