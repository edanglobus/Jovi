# Tasks: the shared side panel and the job (B374)

Status: approved
Spec approved by: Edan on 2026-12-22, for the parent spec `../2026-12-22-2300-web-side-panel/`;
autopilot derived these lines from it. "Differences" in `shape.md` are autopilot's, not Edan's words

- [x] 1. Save spec documentation (no contract change, no table)
- [ ] 2. Write failing tests for every acceptance line (red)
- [ ] 3. `packages/ui`: `Drawer` with stories for beside, dimmed, Back and phone size (green)
- [ ] 4. Plain logic: footer by status, free techs to send to, tech words, done money (green)
- [ ] 5. The job panel's sections, the correction form behind its button, room on the page (green)
- [ ] 6. Both `AGENTS.md` files, pictures against `design/v4/side-panel/`
- [ ] 7. `pnpm verify` green, reviews, retro

## Old test lines that change

Only these, to the new words; every other rule they check stays.

- `Drawer.test.tsx`: 440 px becomes 560 px
- `jobs-page.dom.test.tsx`, `jobs-page-states`, `jobs-table`, `jobs-assign`, `removed-person`,
  `close-photo` and `estimate-actions` DOM tests: the panel's title, Choose a tech (pick,
  assign, Back) becomes Assign on each tech, Resend is in the footer, Timeline is History and newest
  first, the correction form is behind Correct the amount, no actions while details load or fail
