---

name: implement-spec
description: Use to build an approved spec from agent-os/specs end to end - branch, TDD each task, verify, review, retro, PR.
---

# Implement a spec

1. Read the spec folder: `plan.md`, `shape.md`, `standards.md`, `acceptance.md`, `tasks.md`.
   Stop if `tasks.md` has no approval line. Run the `spec-first` skill instead
2. Read the standards listed in `standards.md` and `agent-os/learnings.md`
3. Branch from pre-develop: `git switch pre-develop && git pull && git switch -c <type>/<spec-slug>`
4. API routes in the spec: first `defineRoute` in `packages/shared/src/contract/`, `pnpm contract`,
   commit `apps/api/openapi.yaml`. Build routes only with `mountRoute`
5. For each task in `tasks.md`: run the `tdd` skill on its acceptance lines. Tick the task.
   Set `Status: in progress`
6. Need something shared? Follow @agent-os/standards/global/reuse.md. Need a module, integration,
   migration or screen? Use its skill
7. `pnpm verify` until green. Use the `test-runner` subagent to read long test output, and the
   `build-fixer` subagent for typecheck, lint or boundaries errors
8. Run the `code-reviewer` subagent, and `security-reviewer` if the change touches auth, RLS,
   permissions, money or secrets, and `db-reviewer` if it adds SQL. Fix every `blocker:`
9. Run the `retro` skill
10. Set `Status: done` in `tasks.md`. Open the PR with the `ship-pr` skill
