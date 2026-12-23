# Pull Requests

- Feature and fix PRs go into `pre-develop`. Only Edan promotes `pre-develop` -> `develop` -> `main`
  (see branches-and-commits)
- One spec or one fix per PR. Aim for under 400 changed lines
- Title = Conventional Commit (it becomes the squash commit on main)
- `feat` and `fix` PRs link their spec folder: `Spec: agent-os/specs/<folder>`
- `feat` and `fix` PRs change at least one test file. CI checks both
- The `phone-bundle` check exports the phone app and fails when it is over 10% bigger than the base.
  Meant to be? Add a line `Bundle-size: <reason>` to the PR body and re-run the job. It also fails over
  the fixed limit in `apps/mobile/bundle-limit.json`: cut, or raise `maxBytes` and add the same line
- The `quality` check fails when the web's first load (gzip) passes `BUDGET_BYTES` in
  `scripts/web-bundle.mjs`. Meant to be bigger? Raise the number in the PR and say why
- Fill the template: what, why, how tested, screenshots for UI
- The AI review workflow (`claude-review.yml`) reviews once, when a PR opens or turns ready.
  Fix its blockers, then add the `ai-review` label for one re-review. Answer nits, don't chase them
- All checks green and conversations resolved before merge. Squash into `pre-develop`,
  merge commit into `develop` and `main`
