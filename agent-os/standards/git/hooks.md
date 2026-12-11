# Git Hooks

Lefthook runs these for people and agents (`lefthook.yml`). Never skip with `--no-verify`.

| When                      | Check                                                               | Why                         |
| ------------------------- | ------------------------------------------------------------------- | --------------------------- |
| pre-commit                | branch name, not on `main`                                          | keep `main` PR-only         |
| pre-commit                | Biome format + lint on staged files (auto-fixed and re-staged)      | same style everywhere       |
| pre-commit                | gitleaks on staged changes, no `.env` files                         | no secrets in git           |
| pre-commit                | lockfile matches `package.json`                                     | CI installs the same deps   |
| pre-commit                | folder structure, module boundaries, typecheck (affected)           | catch design breaks early   |
| commit-msg                | Conventional Commits (commitlint)                                   | readable history, PR titles |
| pre-push                  | branch name, `pnpm verify:changed` (lint, boundaries, types, tests) | push only green code        |
| post-merge, post-checkout | `pnpm install` if the lockfile changed                              | no stale deps after a pull  |

- CI runs the same checks again. Local hooks are for speed, CI is the gate
- A slow hook is a bug: keep pre-commit under ~10s. Move heavy checks to pre-push or CI
- New check? Add it to `lefthook.yml`, to CI, and to this table
