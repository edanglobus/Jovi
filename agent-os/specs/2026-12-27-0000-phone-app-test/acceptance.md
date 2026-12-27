# Acceptance: Phone app test before the pilot

## On the phone (`scripts/e2e/phone.mjs`, `apps/mobile/e2e/close-job.yaml`)

- [x] Given a tech with a job they arrived at, when they log in and close it for $245.57 in cash, then the app shows $98.22 to keep and $147.35 to give, before and after the close
- [x] Given the closed job, when the owner's API is asked, then the job is done, its money is split the same and the tech owes the business $147.35
- [x] Given a wrong amount in the test, when it runs in CI, then the run is red (one push, then taken back)

## Parts of the runner (`scripts/phone-test.test.mjs`)

- [x] Given the app's words, when the test reads them by key, then each is there, and a missing key fails with its name
- [x] Given a word with signs like $ or ?, when Maestro gets it, then it matches only that text
- [x] Given a job that is not done, or an amount, share or balance that is wrong, when the close is checked, then each wrong one is named

## Security of the build (`scripts/phone-test.test.mjs`)

- [x] Given the test's build, when its network rules are read, then plain http is allowed to 127.0.0.1 only
- [x] Given `app.json`, `app.config.ts` and `eas.json`, when they are read, then nothing allows plain http

## Workflow (`scripts/phone-test.test.mjs`)

- [x] Given a PR into develop, when CI runs, then the phone test runs; on other PRs only with the label phone-test
- [x] Given phone-test.yml, when it is read, then it uses no secret, checks Maestro's SHA-256, and keeps logs only of a failed run

## Out of scope

- iPhone, the owner on the phone, offers and the steps before the close, photos, parts, tax, offline, push
- Making it a required check
