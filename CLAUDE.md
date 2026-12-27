@AGENTS.md

## Claude Code in this repo

- **Hooks** (`.claude/settings.json`): every edit is formatted and linted; blocked actions explain
  why (push to main, `--no-verify`, `.env`, lockfile, merged migrations); before you finish, the
  Stop hook runs `pnpm verify:changed` and sends failures back to you. Fix them, don't bypass
- **Agent OS commands**: `/agent-os:plan-product`, `/agent-os:shape-spec` (plan mode),
  `/agent-os:inject-standards`, `/agent-os:discover-standards`, `/agent-os:index-standards`
- **Skills**: `spec-first`, `tdd`, `implement-spec`, `retro`, `ship-pr`, `new-api-module`,
  `new-integration`, `db-migration`, `new-screen`, `impeccable` (any design work), `autopilot` (scheduled runs),
  `local-run` (run the app here, demo log in, local API token),
  `token-audit` (run by hand with `/token-audit` when sessions use too many tokens)
- **Subagents**: `code-reviewer`, `security-reviewer`, `spec-verifier` and `db-reviewer` (read-only, run
  before every PR; `db-reviewer` when SQL changes), `test-writer` (red step), `test-runner` (short test
  summaries), `build-fixer` (red build, smallest diff), `item-builder` (autopilot: one item per call, Opus), `context-keeper` (after a task, tidies learnings and standards)
- Use plan mode for anything bigger than a small fix
