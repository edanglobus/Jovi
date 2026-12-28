# Acceptance: Fewer test minutes

## The plan (`scripts/ci-plan.test.mjs`)

- [x] Given a PR into develop or main, or a run by hand, when the plan is made, then every check runs
- [x] Given a draft PR, when the plan is made, then only the light checks run
- [x] Given only docs or designs changed, when the plan is made, then only the light checks run
- [x] Given a change in one app or package, when the plan is made, then its own tests and the tests of everything that uses or reads it run
- [x] Given a change in the database, the infra or the scripts, when the plan is made, then the checks that use them run
- [x] Given a file the plan does not know, or no files at all, when the plan is made, then every check runs
- [x] Given a test that reads a folder outside its package, when that folder changes, then the plan runs that test

## The last check (`scripts/ci-gate.test.mjs`)

- [x] Given every planned check passed and the others were skipped, when the last check runs, then it passes
- [x] Given a planned check failed, was canceled or was skipped, when the last check runs, then it fails and names it
- [x] Given the light checks failed or gave no plan, when the last check runs, then it fails

## The daily run (`scripts/full-run-due.test.mjs`)

- [x] Given no full run passed in the last 20 hours, when a PR is merged, then a full run starts
- [x] Given a full run passed in the last 20 hours or is still going, when a PR is merged, then none starts
- [x] Given the last full run failed, when a PR is merged, then a new one starts

## Workflows (`scripts/ci-workflow.test.mjs`)

- [x] Given ci.yml, when it is read, then it runs on PRs (also when turned ready) and by hand, not on pushes
- [x] Given ci.yml, when it is read, then every job is in the last check, which always runs and is named after what ran
- [x] Given a draft PR into develop, when CI runs, then the browser and phone tests wait until it is ready
- [x] Given a red full run on pre-develop, when it ends, then an issue says so

## Database tests (`test-db.db.test.ts`)

- [x] Given a ready database for the same migrations, when a test database starts, then it is a copy, with every migration applied
- [x] Given a migration changed, when a test database starts, then a new ready database is made and the old one is dropped

## Permissions

No app permission changes. The token can only read, except the job that starts the daily run and
the one that opens the issue.

## Out of scope

- The rules on GitHub (Edan changes them), a merge queue (needs Enterprise for private repos)
- Our own test computer, splitting tests over more computers
