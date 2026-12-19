# Tasks: "Removed person" in the settlement and jobs exports (B288)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19
Source: B232 Out of scope ("reports"), follow-up of B283 (#479)

- [x] 1. Save spec documentation
- [x] 2. Red: tests for each acceptance line (`archive.routes.test.ts`, `export.routes.test.ts`,
      a source check for the one word)
- [x] 3. Green: export `REMOVED_PERSON` from `application/sheet-cells.ts`, import it in
      `export-tech-pay.ts`; `export-settlement.ts` Summary Tech `techName ?? REMOVED_PERSON`;
      `export-jobs.ts` Technician `techId === null ? null : (techName ?? REMOVED_PERSON)`;
      `tech-summary.ts` line name `techName ?? REMOVED_PERSON` for a tech id
- [x] 4. Update the sheet comments in `archive.routes.test.ts` header if they name the Tech cell
- [x] 5. `pnpm verify` green, reviewers (code, spec-verifier), retro, PR ready
