# Tasks: Job number on screens (B186)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation (design check in `shape.md`)
- [x] 2. Tests (red): web `jobs.ts` / `jobs-page` (Job column, drawer title), `dashboard`
      (needs attention, team jobs), `customers` (drawer row); phone `history.test.ts`
      (`historyRow`), `customers` (`cardJobRow`); permission lines. Numbers built by a helper in web tests
- [x] 3. Green: text keys with `#{number}`, row builders add the number, components render it
- [ ] 4. `pnpm verify` green, reviewers, retro, PR ready
