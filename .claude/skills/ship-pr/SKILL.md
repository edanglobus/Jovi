---

name: ship-pr
description: Use to commit and open a pull request - branch name, Conventional Commit, PR template, spec link.
---

# Ship a PR

1. Not on a branch? `git switch pre-develop && git pull && git switch -c <type>/<short-name>` (types in
   @agent-os/standards/git/branches-and-commits.md)
2. `pnpm verify` is green
3. Commit with Conventional Commits: `feat(jobs): close a job with parts cost`. Lefthook runs
   checks. Never `--no-verify`
4. Push: `git push -u origin HEAD`
5. Open the PR **into `pre-develop`, as a draft** (it runs only the light checks). Title = the Conventional Commit, 72 characters at most
   (`echo "$TITLE" | pnpm exec commitlint`; editing it later does not re-run CI; backlog rows alone are `docs(agents)`). Fill `.github/pull_request_template.md`:
   - `Spec: agent-os/specs/<folder>` for `feat` and `fix` (CI checks it)
   - How you tested, screenshots for UI, and "Context updates" from the retro
6. All done and `pnpm verify` green? Mark it ready (`pulls/<n>/ccr/ready_for_review`): now every check it
   needs runs. Watch until `all-checks` is green. Fix failures with new commits, not force pushes
7. The AI review runs once. Fix its `blocker:` items, then add the `ai-review` label to re-review
8. Never merge your own PR unless the person asked. Squash merge into pre-develop

Standards: @agent-os/standards/git/pull-requests.md
