# Acceptance: team uses the shared share choice (B308)

Each line becomes one test with the same words. Tests are written before code.

## Shared share choice

- [ ] Given the non-test `.ts` and `.tsx` files in `apps/web/src/features/team`, when they are searched for a `ShareChoice` type or a `percentBody` function of their own, then none is found
- [ ] Given the team files that use `ShareChoice` or `percentBody` (`member.ts`, `hooks/use-member.ts`), when their imports are read, then both come from the `features/ui` door
- [ ] Given the member drawer, when the existing team tests run (`member.test.ts`, team page and drawer tests), then they pass with the same names and expectations (only `percentBody`'s import line moves to `../ui`)

## Permissions

- [ ] No change: the member drawer shows for `team.manage` as before and the API decides (covered by the existing team tests)

## Out of scope

- Any change to what the member drawer or the job drawer shows or sends
- Moving `shareChoiceOf`, `pickCustom` or `shareChanged` (team's, they read a `TeamMember`) or the job drawer's `startChoice` / `customChoice` into `features/ui`
- The phone app's share choice
