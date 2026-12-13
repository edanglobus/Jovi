---

name: token-audit
description: Run by hand with /token-audit when sessions feel slow or limits run out. Measures what fills Claude's context in this repo and proposes fixes.
disable-model-invocation: true
---

# Token audit: keep every session small

Claude Code sends CLAUDE.md, tool lists and the whole conversation with every request. This skill
finds what is too big and proposes fixes. **Read-only until the person says yes**: show each new
file in full, or a diff for a changed one, and wait for approval.

## 1. Measure (read-only)

1. Size of every `CLAUDE.md` and `AGENTS.md` (root and nested), in lines and rough tokens
2. Large or generated paths Claude never needs to read: `pnpm-lock.yaml`, `node_modules/`,
   `.turbo/`, `dist/`, `coverage/`, `.expo/`, `**/__screenshots__/`. Never `design/`: `new-screen`
   and `design-sync` read those PNGs
3. Which of these are missing from `permissions.deny` in `.claude/settings.json`
4. MCP servers in `.mcp.json` and plugins in `enabledPlugins`, and which tasks need them
5. Lines of TypeScript in `apps/` and `packages/`:
   `git ls-files -z 'apps/*.ts' 'apps/*.tsx' 'packages/*.ts' 'packages/*.tsx' | xargs -0 cat | wc -l`
   (`cat` first gives one total; `-z` keeps names with spaces whole)
6. Show a table: item, size or cost now, proposed fix

## 2. Context files

- Root `CLAUDE.md` + `AGENTS.md` together stay under 150 lines. A section that only matters for
  one kind of task moves into a skill, with a pointer left behind
- Nested `AGENTS.md` files stay short too. Point to standards, don't copy them
- If `AGENTS.md` has no "Compact instructions" section, propose this one:

```markdown
## Compact instructions

When compacting, keep: the spec folder in use, code changes, failing tests and their errors,
open decisions, next step. Drop: exploration output, full file contents, passing test output.
```

## 3. Block useless reads

Propose `Read(...)` entries in `permissions.deny` for the paths from step 1.2. Merge into the
existing list. Never remove the `.env` rules.

## 4. Trim long test output

If no hook trims test output yet, propose `.claude/hooks/trim-test-output.mjs`:

- Uses `readInput` from `./lib.mjs`, like the other hooks
- When the Bash command is exactly `pnpm test`, `pnpm verify`, `pnpm verify:changed` or
  `pnpm --filter <pkg> test`, returns `hookSpecificOutput.updatedInput` with
  `set -o pipefail; <command> 2>&1 | tail -n 120`, so Claude sees the failures, not every passing
  line. `pipefail` keeps the test exit code: without it a failing run looks like a pass
- `pnpm verify` stops at its first failing step, so that failure is at the end. If the trimmed
  output still does not show the error, rerun only the failing step (e.g. `pnpm boundaries`)
- It is a first guess: `tail` shows nothing until the command ends. If it hides errors or makes
  long runs look stuck, drop it and say why in the PR
- Any other command: prints `{}` and changes nothing
- Registered as a second hook under `PreToolUse` `Bash`, after `guard-bash.mjs` (keep the guard
  first)
- Test it by piping sample JSON into it before registering it. Then run one real failing
  `pnpm test` and check that the output is trimmed and the exit code is not 0

## 5. Cheap test-runner subagent

`.claude/agents/test-runner.md` exists (added from the ECC review, ADR 0015); check it still
matches this. If it is missing, propose `.claude/agents/test-runner.md`: `model: haiku`, tools `Bash, Read, Grep,
Glob`, no edits. It runs the tests or `pnpm verify` it is given and returns at most 30 lines:
pass and fail counts, then for each failure the test name, `file:line` and the key error line.
It never writes tests (that is `test-writer`) and never pastes full logs.

## 6. MCP, plugins, bigger tools

- Say which MCP servers and plugins are only needed for some tasks (e.g. `figma` for
  `design-sync` and `new-screen`, `supabase` for `db-migration`). The person can turn them off
  with `/mcp` when not needed. Prefer CLIs (`gh`, `supabase`) when they do the same job
- Over about 20k lines of TypeScript, suggest Serena (github.com/oraios/serena) as a
  project-scoped MCP server. It is a dev tool, not an app vendor, but it reads the whole repo:
  pin a version, read its README first, and get the person's yes. Under that, skip it

## 7. Report

- What changed, with paths, and CLAUDE.md + AGENTS.md lines before and after
- Habits for the person: `/usage` (press `f` when offered), `/clear` between unrelated tasks,
  `/model` and `/effort` to match the task, plan mode before big changes
- Ship with the `ship-pr` skill as `chore(agents): ...`. Say in the PR why each skill, agent or
  hook changed (@agent-os/standards/agents/skills-and-agents.md)
