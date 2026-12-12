# Branches and Commits

```
feat/close-job ─┐
fix/split-bug ──┼─ squash PR ─> develop ── merge-commit PR (release) ─> main
chore/... ──────┘                  ^                                     │
                     hotfix/* ─────┴──────────── PR ─────────────────────┘
```

- `main`: production. Protected. Only `develop`, `release/*` or `hotfix/*` merge into it (CI checks)
- `develop`: where work lands. Protected. Every feature and fix branch starts here and returns here
- `pre-develop`: the autopilot's integration branch (ADR 0008). Autopilot work branches start from it
  and squash-merge into it after review, CI and a spec check. A `chore/sync-develop-<date>` PR is
  the one exception: it merges with a merge commit. Only Edan merges `pre-develop` into
  `develop`, with a merge commit
- Work branches: `<type>/<short-name>`, kebab-case, max 50 chars, from `develop`
  (`git switch develop && git pull && git switch -c feat/close-job`)
- Types: `feat`, `fix`, `hotfix`, `release`, `refactor`, `test`, `docs`, `chore`, `ci`, `build`, `perf`
- Release: PR `develop` -> `main`, titled `chore(release): <version or date>`, merged with a
  **merge commit** (not squash, or the branches drift apart)
- Hotfix: `hotfix/<name>` from `main`, PR into `main`, then merge `main` back into `develop`
- Commits follow Conventional Commits: `feat(jobs): close a job with parts cost`
- Scopes: `api mobile shared ui db ci docker agents docs deps deps-dev infra design release` or a module name
- Agent branches `claude/<topic>` (made by the Claude GitHub app) are also allowed
- Lower case subject, imperative, max 72 chars. Body says why
- Never commit to `main` or `develop`, never `--no-verify`, never `--force` (use `--force-with-lease`)
