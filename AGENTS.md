# Jovi

Field service app for locksmith businesses: owner and technicians in one phone app, jobs,
dispatch, automatic money split. Pilot: one US business with 2-3 techs.

## How we work: spec first, test first

No code without a spec. No production code without a failing test.

1. **Spec**: find the spec in `agent-os/specs/`. None? Run `/agent-os:shape-spec` in plan mode,
   then the `spec-first` skill. Get the person's approval before coding
2. **Red**: write tests from the spec's `acceptance.md`. See them fail
3. **Green, refactor**: smallest code that passes, then clean up
4. **Verify**: `pnpm verify` (the Stop hook runs the changed part for you)
5. **Retro**: run the `retro` skill. Update learnings, standards and docs you found wrong
6. **PR**: branch `<type>/<name>` from `develop`, PR back into `develop`, Conventional Commit
   title, `Spec:` link, use the `ship-pr` skill. An AI review runs on every PR

Full loop: `agent-os/README.md`. Tiny chores (`chore`, `ci`, `docs`, `deps`) may skip the spec.

## Where things are

| Need                          | Read                                                                   |
| ----------------------------- | ---------------------------------------------------------------------- |
| What we build and why         | `agent-os/product/mission.md`, `roadmap.md`                            |
| Full spec, acceptance, costs  | `agent-os/product/reference/` (English copies of the source docs)      |
| Screen designs (Figma export) | `design/README.md`, then the feature folder                            |
| Cloud resources               | `infra/README.md`, `standards/infra/terraform.md`                      |
| Code layout, modules, events  | `agent-os/product/architecture.md`                                     |
| Words to use in code and UI   | `agent-os/product/glossary.md`                                         |
| Rules for code (index of all) | `agent-os/standards/index.yml`, or `/agent-os:inject-standards`        |
| Past surprises                | `agent-os/learnings.md`                                                |
| Why we chose X                | `agent-os/decisions/`                                                  |
| Area-specific rules           | `AGENTS.md` inside `apps/api`, `apps/mobile`, `packages/*`, `supabase` |

## Commands

```bash
pnpm install          # once
pnpm dev              # api + app
pnpm test             # all tests      | pnpm --filter @jovi/api test
pnpm typecheck        # all types
pnpm lint             # Biome          | pnpm format to fix
pnpm boundaries       # module boundary rules
pnpm structure        # folder structure rules
pnpm verify           # all of the above, run before every PR
```

## Rules that matter most

- **Encapsulation**: every module, feature, integration and package has one door, `index.ts`.
  Never import another module's internals (CI fails)
- **Reuse**: search `@jovi/shared`, `@jovi/ui` and `platform/` before writing. Shared code moves
  down a level, never sideways
- **Simple words** in names and comments. Use the glossary and `standards/global/naming.md`.
  Comments are short and say why
- **Folders** follow `standards/global/folder-structure.md`. Branches are `<type>/<short-name>`.
  Git hooks (`lefthook.yml`) check both; see `standards/git/hooks.md`
- **Money** is integer cents (`Cents`). **Time** is UTC. **Ledger and audit log** are append-only
- **Every table** has `business_id` and RLS. Permissions check actions, not roles
- **Vendors** only behind ports in `apps/api/src/integrations`, each with a fake
- **Business logic** lives in the API only. The app shows, the API decides
- **Never**: commit to `main` or `develop`, skip hooks, skip or weaken a test, read `.env`, edit a merged
  migration, put a secret in code

## When a decision is hard: open an issue, keep going

If a choice is a product, money or legal call (who owes whom, pricing, what a user sees on an
edge case), or you cannot pick between options with the spec, standards and glossary, do not
guess and do not stop the whole task.

1. Build the part that does not depend on the answer. Put the open point under "Out of scope"
2. Open a GitHub issue labeled `needs-edan`: what you found, the options with a short
   trade-off for each, your recommendation, and what is blocked until it is answered
3. Link the issue in the PR body and in your final message
4. One issue per decision. Search open `needs-edan` issues first so you do not repeat one

Technical choices that standards and decisions already answer are not issues: follow them.

## Keep this context alive

You are expected to improve the repo's context as you work (`agent-os/standards/agents/context-upkeep.md`):
add surprises to `agent-os/learnings.md`, fix wrong docs in the same PR, promote repeated
learnings to standards, and propose a lint rule or hook for repeated mistakes. Keep files short.
