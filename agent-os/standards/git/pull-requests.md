# Pull Requests

- Feature and fix PRs go into `pre-develop`. Only Edan promotes `pre-develop` -> `develop` -> `main`
  (see branches-and-commits)
- One spec or one fix per PR. Aim for under 400 changed lines
- Title = Conventional Commit (it becomes the squash commit on main)
- `feat` and `fix` PRs link their spec folder: `Spec: agent-os/specs/<folder>`
- `feat` and `fix` PRs change at least one test file. CI checks both
- Fill the template: what, why, how tested, screenshots for UI
- The AI review workflow (`claude-review.yml`) reviews once, when a PR opens or turns ready.
  Fix its blockers, then add the `ai-review` label for one re-review. Answer nits, don't chase them
- All checks green and conversations resolved before merge. Squash into `pre-develop`,
  merge commit into `develop` and `main`
