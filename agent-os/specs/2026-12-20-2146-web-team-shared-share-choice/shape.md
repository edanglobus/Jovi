# Shape: team uses the shared share choice (B308)

## Scope

PR 522's review: B296 added `ShareChoice` and `percentBody` to `features/ui` for the job drawer
while team kept its own copy, because PR 516 was changing team. PR 516 has landed, so team now
takes the shared ones. Web only, refactor, no behaviour change.

## Change

- `apps/web/src/features/team/member.ts`: delete its `ShareChoice` type and `percentBody`;
  import both from `../ui`. `shareChoiceOf`, `pickCustom` and `shareChanged` keep their names,
  rules and answers (they are team's: they read a `TeamMember`)
- `apps/web/src/features/team/hooks/use-member.ts`: take `ShareChoice` and `percentBody` from
  `../../ui`, the rest from `../member` as today
- `apps/web/src/features/team/member.test.ts`: only the import of `percentBody` moves from
  `./member` to `../ui`; every test name and expectation stays the same
- `apps/web/src/features/ui/share-choice.ts` and `share-choice.test.ts`: drop the "team keeps its
  own copy until PR 516" comment lines. `apps/web/AGENTS.md`: same note in the `features/ui` line
- A node test under `features/team` checks team defines no `ShareChoice` or `percentBody` of its
  own (same pattern as `features/ui/no-uuid-copies.test.ts`)

## Decisions (derived, small and reversible)

- **No re-export from `member.ts`**: team imports from the door, it does not pass the shared
  ones on. Nothing outside team imports them from team (team's door exports pages only)
- **The test import moves**: "existing tests pass unchanged" means same names and expectations;
  the one import line has to point at the new home

## Touches

`apps/web/src/features/team` (`member.ts`, `hooks/use-member.ts`, `member.test.ts`, one new
test), `apps/web/src/features/ui` (`share-choice.ts`, `share-choice.test.ts` comments),
`apps/web/AGENTS.md`. No API, contract, migration or table change.

## Out of scope

See `acceptance.md`.
