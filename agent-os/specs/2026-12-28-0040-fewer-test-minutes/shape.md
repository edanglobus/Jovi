# Shape: Fewer test minutes

A private repo pays GitHub per minute. In the week of 2026-12-20 the checks used 47,267 minutes:
27% re-tested merged code, and most of the rest tested parts a change could not affect. Edan asked to
cut the minutes without lowering what the tests catch, and said yes to five changes on 2026-12-28.

## The five changes

1. No run after every merge. One full run a day on `pre-develop`, plus the full promotion PR
2. A PR into `pre-develop` runs only the checks its files can affect (`scripts/ci-plan.mjs`)
3. A draft PR runs only the light checks. Marking it ready runs all its checks
4. API database tests copy a ready database instead of running every migration again (measured: 14 files
   in 69 s, before 81 s; turning off `fsync` gave nothing more)
5. The tiny checks (secrets, branch, title, spec, lint, boundaries, structure) are one job

## How it stays safe

- **Unknown file = everything.** The plan lists what it knows; any other path runs all checks
- **Some tests read other packages' files** (the web's privacy test reads the API's adapters). The
  plan knows these, and `ci-plan.test.mjs` fails when a test reads a folder the plan does not map
- **A PR into `develop` or `main` always runs everything**, whatever it changes
- **One required check says yes at the end.** GitHub counts a job skipped by `if` as passed, so a
  broken plan would look green. `all-checks` runs always, and fails unless every planned job passed
- **Its name says what ran**: `all-checks` (into `pre-develop`), `release-checks` (everything, into
  `develop` and `main`), `draft-checks`. A draft, or a PR moved to `develop`, never has the needed name
- **A red daily run opens an issue**, because no person started it

Risk we accept: two PRs that pass alone but clash together show up to a day later, not in minutes.

## Order of the switch

1. Edan changes the rules: `pre-develop` requires only `all-checks`; `develop` and `main` require
   `release-checks` (`develop` also `browser`)
2. Then this PR merges. The other way round, a draft's skipped jobs could count as passed for a moment
3. Open PRs need one new push to get `all-checks`. A hotfix cut from `main` needs the new `ci.yml` first
