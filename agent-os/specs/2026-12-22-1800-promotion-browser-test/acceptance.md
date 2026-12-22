# Acceptance: Browser test on promotion PRs

## In the browser (`scripts/e2e/run.mjs`)

- [x] Given an owner with a business, when they log in and create a job, then the job is in the list after a reload
- [x] Given the page throws an error on the way, when the test ends, then it fails and prints it (checked by hand)

## Workflow (`scripts/browser-test.test.mjs`)

- [x] Given a PR into develop, when CI runs, then the browser test runs; on other PRs only with the label browser-test
- [x] Given browser-test.yml, when it is read, then it uses no secret and keeps the screenshot and log only of a failed run

## Out of scope

- Techs, the phone app, Safari and Firefox, closing a job
