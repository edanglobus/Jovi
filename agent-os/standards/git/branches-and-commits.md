# Branches and Commits

```
feat/close-job ─┐
fix/split-bug ──┼─ squash PR ─> pre-develop ── merge PR (Edan) ─> develop ── release PR ─> main
chore/... ──────┘                                                    ^                     │
                                         hotfix/* ───────────────────┴──────── PR ─────────┘
```

- `main`: production. Protected. Only `develop`, `release/*` or `hotfix/*` merge into it (CI checks)
- `develop`: reviewed work. Protected. Only Edan merges into it, from `pre-develop`
- `pre-develop`: where work lands (ADR 0008). Every feature and fix branch, by a person or the
  autopilot, starts from it and squash-merges into it after review, CI and a spec check. A `chore/sync-develop-<date>` PR is
  the one exception: it merges with a merge commit. Only Edan merges `pre-develop` into
  `develop`, with a merge commit
- Work branches: `<type>/<short-name>`, kebab-case, max 50 chars, from `pre-develop`
  (`git switch pre-develop && git pull && git switch -c feat/close-job`)
- Types: `feat`, `fix`, `hotfix`, `release`, `refactor`, `test`, `docs`, `chore`, `ci`, `build`, `perf`
- Release: PR `develop` -> `main`, titled `chore(release): <version or date>`, merged with a
  **merge commit** (not squash, or the branches drift apart)
- Hotfix: `hotfix/<name>` from `main`, PR into `main`, then merge `main` back into `develop` and
  `pre-develop`
- Commits follow Conventional Commits: `feat(jobs): close a job with parts cost`
- Scopes: `api mobile web shared ui db ci docker agents docs deps deps-dev infra design release` or a module name
  (list: `commitlint.config.mjs`). Backlog and product docs use `docs(agents)`. The PR title follows the
  same rules; CI reads it when a commit is pushed, so editing the title alone does not fix a red check
- Agent branches `claude/<topic>` (made by the Claude GitHub app) are also allowed
- Lower case subject, imperative, max 72 chars. Body says why
- Never commit to `main` or `develop`, never `--no-verify`, never `--force` (use `--force-with-lease`)
