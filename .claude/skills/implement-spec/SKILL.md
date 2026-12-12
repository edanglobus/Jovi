---

name: implement-spec
description: Use to build an approved spec from agent-os/specs end to end - branch, TDD each task, verify, review, retro, PR.
---

# Implement a spec

1. Read the spec folder: `plan.md`, `shape.md`, `standards.md`, `acceptance.md`, `tasks.md`.
   Stop if `tasks.md` has no approval line. Run the `spec-first` skill instead
2. Read the standards listed in `standards.md` and `agent-os/learnings.md`
3. Branch from develop: `git switch develop && git pull && git switch -c <type>/<spec-slug>`
4. For each task in `tasks.md`: run the `tdd` skill on its acceptance lines. Tick the task.
   Set `Status: in progress`
5. Need something shared? Follow @agent-os/standards/global/reuse.md. Need a module, integration,
   migration or screen? Use its skill
6. `pnpm verify` until green
7. Run the `code-reviewer` subagent, and `security-reviewer` if the change touches auth, RLS,
   permissions, money or secrets. Fix every `blocker:`
8. Run the `retro` skill
9. Set `Status: done` in `tasks.md`. Open the PR with the `ship-pr` skill
