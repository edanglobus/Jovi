# Standards for B337

- `global/folder-structure.md` (add `scripts/perf/` to the `scripts/` line), `naming.md`,
  `comments.md`, `config.md` (Chromium path from the environment, no secrets), `logging.md`
- `testing/tdd.md`, `test-types.md` (pure parts unit-tested with `node --test`, run by
  `pnpm test:scripts`)
- `web/app.md` (one build, `public/config.json`; the run never reads `.env`)
- `mobile/ui-and-design.md` (what the fallback keeps if the spike fails)
- `git/branches-and-commits.md`, `pull-requests.md`
