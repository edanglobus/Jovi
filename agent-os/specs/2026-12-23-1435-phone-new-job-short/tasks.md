# Tasks: phone New job, short form (B379)

Status: approved
Spec approved by: Edan on 2026-12-22, for the parent spec `../2026-12-22-0900-ux-review/` and its picture;
autopilot derived these lines on 2026-12-23. "Decisions", the Name rule and the customer card rule in `shape.md` are
autopilot's, not Edan's words

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for every acceptance line (red)
- [x] 3. `packages/shared/src/new-job.ts` and `who-takes-it.ts`; the web uses them, its tests unchanged but for imports (green)
- [x] 4. `packages/ui`: `SheetPage`, `ChoiceChips`, `Segmented`, `MoreRow`, with stories, pictures and `AGENTS.md`
- [x] 5. Plain rules: draft, who, when, slot and customer opening, dispatch (green)
- [x] 6. One board read for zone and techs, then the hook, the rows and the screen; old components and words go
- [x] 7. Compare with `phone-new-job.png`, both pictures in the PR; New job line in `apps/mobile/AGENTS.md`
- [x] 8. App size: `expo export --clear --source-maps`, under `bundle-limit.json` (don't raise it)
- [ ] 9. `pnpm verify` green (done 2026-12-23), reviews (run 2026-12-23, findings fixed), retro

## After merge, on a real phone

No test here can see these. Try them on an iPhone and an Android phone:

- The main button stays above the keyboard while typing in the lowest field, also with the open part open
- Later today and Pick a day open the phone's own pickers; closing one without a pick keeps the last choice

## Old test lines that change

Only these, to the new words and rules; every other rule they check stays.

- `who.test.ts`, `assign.test.ts`: the choices and button words; no X; One tech with nobody picked stays One tech
- `dispatch-flow.test.ts`: All free techs with a board sends `techIds` or `only`; with no board, as before
- `customer-chip.test.ts`: "past jobs" and the name in the line
- `customer-prefill.test.ts`: notes go when the card is another customer's
- `form.test.ts`: the email label is "Email". `address-suggest.test.ts`: the last address reads "Same as last time"
- `when.test.ts`: Pick date & time becomes Pick a day. `zone-read.test.ts`: the read also gives the techs
- `phone-shell.test.ts`, `shared-dialog.test.ts`: they read files, and the scroll view moved to `SheetPage`, the
  busy dialog to `BusyDialog.tsx`; same rules

Order matters: `packages/ui/AGENTS.md`, `en.ts` and stories are also changed by open PRs 820 and 821. Add
lines next to your own area and keep both sides.
