# Tasks: Steady business places log test (B414)

Status: done
Spec approved by: not needed, test-only fix with no product behavior change (autopilot, 2026-12-22)

- [x] 1. Save spec documentation
- [x] 2. Send a request id that holds "403" and see the old check fail (red)
- [x] 3. Check `requestId` on its own and the rest without it (green)
- [x] 4. Leak each value on purpose and see the test fail
- [x] 5. `pnpm verify` green, retro done, PR updated
