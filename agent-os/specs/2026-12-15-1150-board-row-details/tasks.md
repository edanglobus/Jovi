# Tasks: board rows carry job number and customer name (B121)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation (shape, acceptance, standards)
- [x] 2. Red (`test-writer`): change `boardJobSchema` (add `customerName`), `pnpm contract`, add
      `customerName: null` to the board builders (`apps/web/test/board.fake.ts`,
      `apps/mobile/src/features/board/board.test.ts`, `packages/shared/src/contract/jobs.test.ts`,
      api board tests); failing tests for each acceptance line (`board.sql`, `board.repo.test.ts`,
      `board.routes.test.ts`, `jobs.test.ts`)
- [x] 3. Green: migration `20261215160000_board_customer_name.sql` (`jobs.board_row` with
      `customer_name` behind `customer.view`), `board.repo.ts` parses it; refactor
- [x] 4. Docs: owner-board `shape.md` note (board now carries the customer name), permission
      matrix row "See customer details" names `board.sql` (B121)
- [x] 5. `pnpm verify` green, retro done, PR ready
