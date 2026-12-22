# Acceptance: Safer deploys and a real test on dev

Each line becomes one test with the same words.

## Order (`scripts/deploy-plan.test.mjs`)

- [x] Given a push to develop, when the deploy is planned, then migrations run
- [x] Given a rollback to an older commit on dev, when the deploy is planned, then migrations are skipped
- [x] Given a push to main, when the deploy is planned, then dev migrations are skipped
- [x] Given deploy.yml, when it is read, then dev deploys only after the image and the migrations, and never after a failed or cancelled migration
- [x] Given deploy-env.yml, when it is read, then the new version gets no traffic until the smoke test passed
- [x] Given db-migrate.yml, when it is read, then it runs only from the deploy or by hand, so it never races a deploy

## Smoke test (`scripts/deploy-smoke.test.mjs`)

- [x] Given a healthy new version, when the smoke test runs with a test owner, then it logs in, lists jobs, creates a job, finds it and cancels it
- [x] Given the test owner has no business yet, when the smoke test runs, then it makes "Deploy check" and logs in again
- [x] Given the test owner has other businesses, when the smoke test runs, then it writes only in "Deploy check"
- [x] Given /health does not answer at first, when the smoke test runs, then it tries again; if it never answers, it fails
- [x] Given / is not the web page or /config.json names another environment, when the smoke test runs, then it fails
- [x] Given the login is refused, when the smoke test runs, then it fails and names the step and the status
- [x] Given the new job is not in the list, when the smoke test runs, then it fails and still cancels the job
- [x] Given the cancel is refused, when the smoke test runs, then it fails
- [x] Given no test owner settings, when the smoke test runs, then it warns, skips the login part and passes
- [x] Given only one of the two test owner settings, when the smoke test runs, then it fails
- [x] Given the prod environment, when the smoke test runs, then it never logs in
- [x] Given a rollback, when the smoke test runs, then it checks only the pages
- [x] Given the API answers with a redirect, when the smoke test runs, then no call follows it
- [x] Given a url that is not https, when the smoke test runs, then it fails before the password is sent
- [x] Given any step fails, when the output is read, then no password or token appears in it

## Against the real API (`apps/api/src/app.db.test.ts`)

- [x] Given the real routes and database, when the deploy smoke test runs twice, then both pass, in one business, and every job it made is canceled

## Out of scope

- A browser test on promotion PRs (B384). Migrations for staging and prod (no such projects yet)
