# Shape: CI builds the phone bundle (B445)

Backlog row B445, from the review of #688: CI never builds the phone app, so a broken
`metro.config.js` or a much bigger app is seen only at the next EAS build. A new workflow,
`.github/workflows/phone-bundle.yml`, exports the app (`expo export`) for iOS and Android on a PR
and compares its size with the PR's base.

## How it works

1. Check out the PR merged into its base (what GitHub gives a PR job) with its first parent, which is the exact base
2. Export the merge. A broken Metro config, import or stylesheet stops the job here
3. In the same folder, go back to the base commit, install (quick: only a changed lockfile adds
   packages) and export it too
4. `scripts/phone-bundle.mjs` compares, per platform, the JS bundle plus its assets. More than 10%
   bigger fails. The sizes are in the job summary

## Decisions (autopilot's)

- **Both exports in one job, no saved baseline**: the same commit came out about 1 MB bigger on
  another machine (#698), more than the 10% we look for. Same machine, folder and tools: under 0.01%
- **`--clear` on both**: Metro caches the stylesheet by its own text, while its result depends on
  every class in `packages/ui`. A warm cache could give the base the PR's styles
- **When**: PRs into `pre-develop` that touch `apps/mobile`, `packages`, the lockfile or the
  toolchain files. Not for files that never reach the phone: the web door, tests, stories and
  screenshots. Promotion PRs skip it: their parts were checked, and small steps may add up to 10%
- **Let a jump through**: a line `Bundle-size: <reason>` in the PR body, then re-run the job. The
  body is read from GitHub at that moment, because a re-run gets the old event. We don't run on
  `edited`: that would cost a run per edit. The reason shows in the summary and as a warning
- **No base size** (the base itself is broken): fails too, and the same line lets the fix through.
  Never passes unseen
- **Its own workflow, not a required check**: only a workflow has a path filter, and a required
  check that is skipped blocks the PR. A failure is a red check with an error that says what to do
- **No secret or Expo account**: `EXPO_OFFLINE=1`; the job's own read-only token reads the PR body

## Known limits

- Metro still exports when Uniwind is missing or its stylesheet path is wrong (tried: exit 0,
  smaller bundle). `scripts/phone-ui-metro.test.mjs` in the required `quality` job covers both
- Fonts embedded by the `expo-font` plugin and native code are not in the export
- GitHub's path filter looks at the first 300 changed files only
