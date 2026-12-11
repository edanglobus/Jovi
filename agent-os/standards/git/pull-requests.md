# Pull Requests

- One spec or one fix per PR. Aim for under 400 changed lines
- Title = Conventional Commit (it becomes the squash commit on main)
- `feat` and `fix` PRs link their spec folder: `Spec: agent-os/specs/<folder>`
- `feat` and `fix` PRs change at least one test file. CI checks both
- Fill the template: what, why, how tested, screenshots for UI
- All checks green and conversations resolved before merge. Squash merge only
