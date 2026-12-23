# Tasks: web New job, short form (B380)

Status: approved
Spec approved by: Edan on 2026-12-22, for the parent spec `../2026-12-22-2300-web-side-panel/` and its
pictures; autopilot derived these lines from it. "Differences", the open part's order, the required
fields under Job type and the draft rules in `shape.md` are autopilot's, not Edan's words

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for every acceptance line (red)
- [x] 3. `packages/ui`: `Segmented` `field` (one with B321), `Select`, `ChoiceChips`, with stories (green)
- [x] 4. Plain logic: draft, who, when, open part, dispatch (green)
- [x] 5. The form in the shared `Drawer`, the free techs, the opener with a customer (green)
- [x] 6. Both `AGENTS.md` files, pictures against `design/v4/side-panel/`
- [ ] 7. `pnpm verify` green, reviews, retro

## Old test lines that change

Only these, to the new words and places; every other rule they check stays.

- `new-job-drawer.dom.test.tsx`: the three cards become the rows, the job type list becomes chips, the
  fields of the open part need it open, Pick date & time becomes Pick a day, Found and Last used
  address get the new words, the B187 line moves, Send to free techs sends ids, Length is a list
- `form.test.ts`, `dispatch.test.ts`, `draft-store.test.ts`: the new `who` and `when` values and `techId`
- `shell-v4`, `session-end`, `lazy-page`, `log-out-small-window`, `get-started` and `dashboard-page`
  DOM tests: only how they load, find or fill the New job panel. No test in `features/jobs` changes
