# Tasks: Offline status moves and cached reads (B94)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Write failing tests for the one queue (moves and closes), send order, cached reads and the offline signal (red)
- [x] 3. Grow `features/tech-job/close-outbox.ts` into the one action queue, read the B28 list into it (green), refactor
- [x] 4. Move hook saves on no network; job screen shows "Status update pending" and the next step from the saved status
- [x] 5. Saved reads for my schedule and its jobs (`features/my-schedule`, `features/tech-job`), cleared on sign out
- [x] 6. Offline signal from API answers (`features/auth`), bar in `features/shell` `TabScreen` on every tab, Today keeps the "not sent" rows
- [ ] 7. `pnpm verify` green, reviewers, retro done, PR ready
