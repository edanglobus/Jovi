# Acceptance: CI builds the phone bundle (B445)

Source: backlog row B445.

## Size (`scripts/phone-bundle.test.mjs`)

- [x] Given an export, when it is measured, then each platform's size is its JS bundle plus its own assets, each file once
- [x] Given a platform exactly 10% bigger than the base, or smaller, when compared, then it passes
- [x] Given one platform more than 10% bigger, when compared, then the check fails and says how to let it through
- [x] Given a jump and a line `Bundle-size: <reason>` in the PR body, when compared, then it passes with a warning that shows the reason
- [x] Given that line is empty, inside an HTML comment, still the placeholder or in the middle of a sentence, then it does not count
- [x] Given no base size, when compared, then it fails, unless the PR body has the line
- [x] Given a PR export with a platform missing, when compared, then it fails even with the line
- [x] Given a job summary file, when the check runs, then the sizes are written there

## Workflow (`scripts/phone-bundle.test.mjs`)

- [x] Given phone-bundle.yml, when it is read, then it runs only on PRs into pre-develop that touch the phone app, the packages, the lockfile or the toolchain
- [x] Given phone-bundle.yml, when it is read, then it exports iOS and Android of the PR and of its base in the same job with a clean cache
- [x] Given phone-bundle.yml, when it is read, then only the base's steps may fail, it uses no secret and its token can only read

## By hand

- [x] Given a syntax error in `metro.config.js`, when the app is exported, then the export exits non-zero
- [x] Given PR 722, when CI runs, then the job is green and shows both sizes

## Permissions

None: no route, table or role is touched.

## Out of scope

- A required check, native build size, the web bundle (`scripts/perf`)
