# Acceptance: cut the phone app size (B515)

Source: backlog row B515.

## Cuts (`scripts/phone-size-cuts.test.mjs`)

- [ ] Given the phone's Metro config, when zod asks for its language list on iOS or Android, then it gets zod's English file only
- [ ] Given the phone's Metro config, when zod asks for `../locales/en.js`, or another package asks for `../locales/index.js`, then the answer is the same as without the cut
- [ ] Given the code of the phone app, `@jovi/ui` and `@jovi/shared`, when it is scanned, then nothing uses zod's `locales`
- [ ] Given the welcome page's picture, when it is read, then it is a lossless WebP of 876 x 1849 and no PNG copy is left in `apps/mobile/assets`

## Fixed limit (`scripts/phone-bundle.test.mjs`)

- [ ] Given `apps/mobile/bundle-limit.json`, when it is read, then it holds one whole number, `maxBytes`, and nothing else
- [ ] Given a platform exactly at the limit, when checked, then it passes
- [ ] Given one platform a byte over the limit and bigger than its base, when checked, then it fails and says to cut or to raise `maxBytes` with a `Bundle-size: <reason>` line
- [ ] Given a platform over the limit and a line `Bundle-size: <reason>` but the same limit, when checked, then it still fails
- [ ] Given a platform over the limit that is not bigger than its base, when checked, then it passes with a warning
- [ ] Given a platform over the limit and no base size, when checked, then it fails, even with the line
- [ ] Given a PR that raises `maxBytes` without the line, when checked, then it fails, also when the bundle fits
- [ ] Given a PR that raises `maxBytes` with the line, when checked, then it passes with a warning that shows both limits and the reason
- [ ] Given a PR that lowers `maxBytes`, or a base with no limit file, when checked, then no line is needed
- [ ] Given a missing or broken limit file in the PR, when checked, then it fails and names the file
- [ ] Given a job summary file, when the check runs, then it shows the limit and how much is left per platform
- [ ] Given a platform more than 10% bigger than its base but under the limit, when checked, then it fails as before, and the line lets it through

## Workflow (`scripts/phone-bundle.test.mjs`)

- [ ] Given phone-bundle.yml, when it is read, then both exports use `--source-maps`
- [ ] Given phone-bundle.yml, when it is read, then the base's limit is copied before the base's install and given to the compare step

## By hand

- [ ] Given the export after the cuts, when measured, then each platform is at least 380,000 bytes smaller than in `shape.md`
- [ ] Given this PR's CI run, when its sizes are read, then they match a local export of the same merge to 0.01 MB
- [ ] Given the next development build on an iPhone and an Android phone, when the welcome page opens, then the picture looks the same (needs a phone, after merge)

## Permissions

None: no route, table or role is touched.

## Out of scope

- The parts under "Not now" in `shape.md`
- Native build size, the web bundle (`scripts/perf`), making the check required
