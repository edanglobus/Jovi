# Agent OS in Jovi

Jovi uses [Agent OS v3](https://github.com/buildermethods/agent-os) by Builder Methods (MIT, see
`LICENSE-agent-os`), vendored from commit `e892e61`, and extends it for spec-driven
development (SDD) and test-driven development (TDD).

## Folders

| Path           | What it holds                                                    | Who writes it                                                   |
| -------------- | ---------------------------------------------------------------- | --------------------------------------------------------------- |
| `product/`     | Mission, roadmap, tech stack, architecture, glossary             | Person + agent, via `/agent-os:plan-product`                    |
| `standards/`   | Short rules for how we write code. `index.yml` lists them        | Agent, via `/agent-os:discover-standards` and the `retro` skill |
| `specs/`       | One folder per feature or change: the spec comes before the code | Agent, via `/agent-os:shape-spec` + the `spec-first` skill      |
| `decisions/`   | ADRs: why we chose X over Y                                      | Agent, when a choice is hard to undo                            |
| `learnings.md` | Gotchas found while working. Promoted to standards over time     | Every agent, every task                                         |

## The loop (every feature, every fix)

1. **Spec**: `/agent-os:shape-spec` in plan mode. Our `spec-first` skill adds `acceptance.md`
   (Given/When/Then, one line per test) and `tasks.md`.
2. **Red**: write the tests from `acceptance.md`. Run them. They must fail for the right reason.
3. **Green**: write the smallest code that makes them pass.
4. **Refactor**: clean up with tests green. Hooks format, lint and check boundaries.
5. **Verify**: `pnpm verify`. The Stop hook runs it for you.
6. **Retro**: the `retro` skill updates `learnings.md`, standards and this repo's AGENTS.md files.
7. **PR** into `pre-develop`: link the spec folder. CI blocks `feat`/`fix` PRs with no spec link or no tests.

## What Jovi adds on top of Agent OS

- `acceptance.md` and `tasks.md` in every spec folder (see `specs/_template/`).
- Skills: `spec-first`, `tdd`, `implement-spec`, `retro`, plus domain skills (module, integration,
  migration, screen, ship). See `.claude/skills/`.
- Hooks that nudge toward a spec and a test, and block "done" while checks fail.
- CI gate `scripts/check-pr.mjs`: spec link + tests for `feat`/`fix`.
- `learnings.md` and `decisions/` as the self-improving memory.

## Updating Agent OS

The files in `.claude/commands/agent-os/` are upstream copies. Do not edit them. Put Jovi changes
in skills instead. To update: copy the new upstream files over them, bump the commit above, and
note it in a PR.
