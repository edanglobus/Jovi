# Tasks: Steady request id tests (B418)

Status: done
Spec approved by: not needed, test-only fix with no product behavior change (autopilot, 2026-12-22)

- [x] 1. Save spec documentation
- [x] 2. Send request ids that hold the numbers and see the six old checks fail (red)
- [x] 3. Add `errorTextWithoutId` and use it in the four files (green)
- [x] 4. Leak the numbers on purpose, in another field and in `requestId`, and see the tests fail
- [x] 5. `pnpm verify` green, retro done, PR updated
