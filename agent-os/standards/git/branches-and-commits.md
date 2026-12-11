# Branches and Commits

- `main` is the only long-lived branch. It is protected and always deployable
- Work on short branches: `<type>/<short-name>`, e.g. `feat/close-job`, `fix/split-rounding`
- Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `ci`, `build`, `perf`
- Commits follow Conventional Commits: `feat(jobs): close a job with parts cost`
- Scopes: `api mobile shared ui db ci docker agents docs deps` or a module name
- Lower case subject, imperative, max 72 chars. Body says why
- Never commit to main, never `--no-verify`, never `--force` (use `--force-with-lease`)
