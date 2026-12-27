# Shape: Phone app test before the pilot (B392)

Asked in the backlog (B392): before the pilot, no app reaches `develop` that a tech can't use. The
real Android app opens on an emulator, a tech logs in and closes a job, and the money is right in the
API. Same local stack as the browser test (B384).

- **When**: every PR into `develop`, and a feature PR with the label `phone-test`. Not a required
  check. By hand, with an emulator running: `pnpm e2e:phone:build`, then `pnpm e2e:phone`
- **The app**: a release build of `apps/mobile` (no Metro, no dev menu), made on the runner by
  `expo prebuild` and Gradle, for the emulator's processor only. Signed with Expo's public debug key
- **Plain http, only here**: Android blocks it and our app has no exception. The build script writes
  one into the generated `android/` folder, for `127.0.0.1` alone, and deletes the folder after. EAS
  makes its own `android/` from `app.json`, so no preview, TestFlight or production build can get it.
  `adb reverse` makes the phone's 127.0.0.1 the runner's
- **The test**: Maestro, `apps/mobile/e2e/close-job.yaml`. It finds things by the words a person
  reads. The words come from the app's own `en.ts` by key, listed in `scripts/e2e/phone-words.mjs`:
  new words need no change, and a key that goes away fails `pnpm test:scripts` on that PR
- **Before the app opens** the API makes the owner, the tech (40%), and a job the tech has arrived at,
  so a change of the steps before the close doesn't break this test
- **The money**: $245.57 in cash the tech holds. 40% is 9822.8 cents and the leftover
  cent goes to the business (`v0-acceptance.md`): the tech keeps $98.22 and gives $147.35. Written by hand in the test, never worked out with the app's code
- **After the close** the owner's API must say the same: the job, its money and the tech's balance
- **No secret, no real person**: keys and passwords are random per run. A failed run keeps the
  screenshots, Maestro's log, the phone's log and the API log for 7 days
- **Pinned**: Maestro by version and SHA-256, the emulator action by commit, the Android image by level
- **About 14 minutes**, 10 of them the app's build. No Gradle cache: GitHub keeps a PR's cache for that PR
  alone, so a new promotion would start without one and only push out the caches every PR uses
