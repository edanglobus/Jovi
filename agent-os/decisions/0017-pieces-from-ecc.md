# 0015 Take three agents from ECC, not the whole repo

Status: proposed (Edan confirms at merge)
Date: 2026-12-13

## Context

Edan asked if we should add affaan-m/everything-claude-code (ECC, v2.2.3, MIT) to Jovi. ECC is
about 81 MB: 72 agents, 328 skills, 99 commands, hooks and rules for many stacks. Most of it is
for other languages and tools, and its own loop (plan, review, learn) overlaps ours.

## Decision

Take only what fills a real gap, rewritten to our standards (short, links not copies, one job):

- `build-fixer` (from `build-error-resolver`): smallest-diff fixes for a red typecheck, lint,
  boundaries or contract step. Never `any`, ignores or weaker tests
- `db-reviewer` (from `database-reviewer`): schema, index, lock and query review for SQL. RLS
  stays with `security-reviewer`. Money is `bigint` cents, not ECC's `numeric`
- `test-runner` (the cheap runner `token-audit` asked for, shaped like ECC's runners): runs
  tests, returns 30 lines

Every agent now sets `model:`: Opus writes code (`build-fixer`) and guards security
(`security-reviewer`); Sonnet reviews and writes tests; Haiku only runs tests.

## Rejected

- Whole-repo install or the ECC plugin: tokens on every session, and its hooks and commands clash
  with ours (spec-first, pre-develop flow, Stop hook)
- `tdd-guide`, `tdd-workflow`, `code-reviewer`, `security-reviewer`, `verification-loop`,
  `planner`, `architect`: we already have these (`tdd`, our reviewers, `pnpm verify`, shape-spec)
- `silent-failure-hunter`, `typescript-reviewer`, `pr-test-analyzer`: their checks are already in
  `code-reviewer` and `standards/global/errors.md`; a second pass costs tokens for little
- `continuous-learning`, `strategic-compact`, `context-budget`, memory hooks: `retro`,
  `context-keeper` and `token-audit` cover them with less machinery
- `react-native-patterns`, `postgres-patterns`, `e2e-runner`: generic. Revisit when the app has
  screens to test end to end; `standards/mobile/` rules first
- Other stacks, marketing, trading, homelab and multi-model skills: not our product

## Consequences

Three small agent files to keep. To pull more later, copy one piece, adapt it, credit it.
