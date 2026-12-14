# 0008 Autopilot builds on pre-develop, Edan promotes to develop

Status: accepted
Date: 2026-12-12

## Context

Edan wants Jovi built continuously by scheduled Claude runs without steering each step, while
keeping `develop` under his control.

## Decision

- A scheduled run (the `autopilot` skill) builds items of `agent-os/product/backlog.md` (pace: see Update)
- Its work branches start from `pre-develop` and squash-merge back into it. The agent merges its
  own PR only after: CI green, AI review and `code-reviewer` with no blocker, `security-reviewer`
  when money, auth, RLS or secrets change, and `spec-verifier` saying the code matches the spec
- The agent keeps one open PR `pre-develop` -> `develop`. Only Edan merges it, with a merge commit
- When `develop` moves ahead (Edan's own work), the agent merges `develop` into `pre-develop`
  through a `chore/sync-develop-<date>` PR merged with a merge commit, not squash
- Specs derived only from the approved V0 acceptance list count as approved; new product
  decisions go to Edan as `needs-edan` issues

## Consequences

Work keeps flowing while Edan is away, and he reviews in batches. `pre-develop` may hold
unreviewed code, so nothing deploys from it. Promotion must not be squashed, or the branches drift.

## Update 2026-12-13

Edan moved to the Claude Max plan. The scheduled task now starts a run every hour (set in
claude.ai, not in the repo); runs build up to 2 items each, and keep up
to 6 item PRs open when they don't touch the same module or files. An overlap guard in the
`autopilot` skill keeps two runs from working on the same PR or taking the same backlog number.

Later the same day Edan asked for 3 to 4 items per run at a steady pace instead of 2, and no
rush before a usage reset. Runs now start three times per 5-hour usage window (about every
1.5 hours), each building 3 to 4 items within the 6-open-PR cap, and a claim label counts as stale
after 5 hours, since a run with 4 items can take that long.

## Update 2026-12-14

Edan raised the ceiling to up to 10 items per run (one run per 1.5 hours, unchanged). The cap of
open item PRs goes from 6 to 12, so items waiting for AI review don't stop a run early. Every
other rule stays: spec first, tests first, reviewers, CI green and a real AI review before merge.
A run starts no new item after 4 hours, so its claims stay under the 5-hour stale limit.
10 is a ceiling: a run stops early when its context or quota runs low, and leaves a draft PR
rather than cut a corner.

## Update 2026-12-14 (later)

Edan raised the ceiling again, to up to 20 items per run, and moved runs to every hour. The cap
of open item PRs goes from 12 to 24 for the same reason. All other rules above stay, including
the 4-hour start limit. Runs now overlap more often, so the overlap guard (claim label and
claim comment) matters more: a run never touches a PR or branch another live run claimed.
20 is a ceiling, not a target.

## Update 2026-12-14 (Edan's own work)

Edan now builds some items himself. Every PR is opened with his account, so the agent tells his
work apart by label: a PR without `autopilot` is his, and the label `edan-working` (on a PR or an
issue) marks an item he is working on. Autopilot skips any backlog ID named in those, never
touches those PRs or issues, and treats the files they change as taken. Edan takes an item by
opening a PR or issue that names its ID and adding `edan-working`.

## Update 2026-12-14 (lanes)

(Lane names and numbers here are superseded by "more lanes" below.)

Edan's 5-hour usage window was only 22% used: runs stopped after 1 item, because the run's own
context filled up and because nearly every row "overlapped" open PRs through shared files
(`openapi.yaml`, contract `routes.ts`, `backlog.md`, `learnings.md`). Now:

- Two lanes, `core` and `web`, each its own hourly scheduled task. A lane issue
  (`autopilot lane: <lane>`) holds a lock with a heartbeat comment, so one run per lane at a time;
  a lock without a heartbeat for 90 minutes is stale
- A run keeps up to 3 items in flight, each in its own full clone (never a git worktree), and keeps building until nothing is pickable, the 24-PR cap, its 4-hour limit, or quota.
  Each item's spec, code and fixes run in the `item-builder` subagent (Opus); tests and reviews
  stay on the cheaper agents. The run only claims, reviews, merges and reports
- Overlap is judged on planned `Touches:` (folders and tables) in each PR body. Hot shared files
  don't count: their conflicts are resolved by keeping both sides or regenerating
- Item PRs no longer edit `backlog.md` or `learnings.md`. A small bookkeeping PR, merged right
  away, sets rows `done`, adds new rows and moves PR `## Learnings` into `learnings.md`

## Update 2026-12-14 (more lanes)

Edan asked for still more building per window. Three lanes now, each its own scheduled task:
`api` (API, DB, shared), `mobile` (phone screens) and `web`. Each keeps up to 5 items in flight,
the open item PR cap is 40, and a run may start items until it is 4.5 hours old (claims of a dead
run are freed by the 90-minute heartbeat rule, so the 5-hour stale limit no longer sets the pace).
