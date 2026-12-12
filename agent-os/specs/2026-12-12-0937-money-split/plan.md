# Plan: Money split domain (B01)

Backlog: B01 (F4). Pure rules only, no I/O. B16 (close job API) will call them.

## Task 1: Save spec documentation

This folder: `plan.md`, `shape.md`, `standards.md`, `references.md`, `acceptance.md`, `tasks.md`.

## Task 2: Red

Write `apps/api/src/modules/ledger/domain/split.test.ts`, one test per line in `acceptance.md`.
See them fail because `split.ts` does not exist.

## Task 3: Green, refactor

`apps/api/src/modules/ledger/domain/split.ts`:

- `pickSplitPercent({ job, tech, business })`: job beats tech beats business default
- `splitJob({ amount, partsCost, partsPaidBy, techPercent })`: `Result<JobSplit, SplitError>`
- `balanceChange(split, collectedBy)`: signed cents for the tech's balance

Export them from the ledger module door (`index.ts`).

## Task 4: Verify and ship

`pnpm verify`, reviewers, retro, PR into `pre-develop`.
