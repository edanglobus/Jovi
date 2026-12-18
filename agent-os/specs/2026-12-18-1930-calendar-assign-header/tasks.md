# Tasks: Web calendar assign drawer header (B228)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to the approved design `design/web/calendar-week-and-assign/`
(2026-12-14), product spec 8.6 (`customer.view` for contact), and the B121, B145, B147 and B185
specs. Small UX gaps decided in `shape.md` "Defaults": `#` number, B147 status labels, status
alone until the answer lands, Customer row parts. No table change; one additive answer field.

- [x] 1. Spec: shape, acceptance, standards, references; `freeTechsJobSchema` in the contract
- [ ] 2. Red (`test-writer`): wire `job: freeTechsJobSchema` into `getFreeTechs`, `pnpm contract`;
      SQL test of `jobs.free_techs` (job fields, offered count, customer.view, erased), repo and
      route tests, `assign.test.ts` (header and customer lines), drawer DOM test
- [ ] 3. Green, API: new migration `create or replace jobs.free_techs` adding `job`; repo parse
- [ ] 4. Green, web: `headerLine`, `customerLine` in `assign.ts`, `AssignDrawer` eyebrow and
      Customer fact, i18n keys
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
