---

name: autopilot
description: Use when a scheduled run starts or someone says "autopilot". Runs one lane (api, mobile or web) for up to 4.5 hours - tends its open PRs, then builds backlog items one after another through subagents, on pre-develop.
---

# Autopilot run

One run = one **lane** for up to 4.5 hours. It keeps branches in sync, tends open PRs, then builds
backlog items up to 5 at a time until nothing is pickable, the 40-open-item-PR cap is reached,
the run is 4.5 hours old, or quota runs out. The run itself only plans, claims, merges and reports:
each item's spec, code and fixes run in subagents, so the run's context stays small and it can
keep going. Edan is not watching. Flow, merge rules and pace: `agent-os/decisions/0008-autopilot-pre-develop.md`.

## 0. Lane and lane lock

The scheduled task names the lane: `api` (API, DB, shared), `mobile` (`apps/mobile`,
`packages/ui`) or `web` (`apps/web`). No lane named, or the old name `core`: lane `api`. Lanes
run side by side; **one run per lane at a time** (project rule:
never two runs on one branch).

1. Run id: `openssl rand -hex 4`, once
2. Lane issue: the open issue titled `autopilot lane: <lane>` (label `autopilot`). None: create it
3. Take the lock like a PR claim (overlap guard below): label `autopilot-running` on the lane issue
   plus a comment `autopilot claim <run id>`; lowest claim comment id of the last 5 minutes wins
4. Held by a live run (heartbeat below younger than 90 minutes): tend (section 3) only PRs no
   run has claimed, then end with a one-line summary. Stale: remove the label, take it
5. Heartbeat: post one comment `autopilot alive <run id> <utc time>` on the lane issue and keep its
   id right after winning the claim. A lock label with no heartbeat yet counts as live for 5
   minutes after the winning claim comment. PATCH it after every phase (`issues/comments/<id>`); `item-builder` does it too. Its
   `updated_at` is the lane's pulse
6. At the end, even after a failure: remove the label from the lane issue

## 1. Get the state

1. `git fetch origin develop pre-develop`
2. Read `agent-os/product/backlog.md` (both tables) and `agent-os/learnings.md`
3. Open autopilot PRs:
   `gh api "repos/edanglobus/jovi/pulls?state=open&per_page=100" --jq '.[]|select(any(.labels[];.name=="autopilot"))|[.number,.head.ref,.base.ref,.title]|@tsv'`
4. Open issues labeled `needs-edan` (questions still waiting)
5. **Edan's items** (hands off, see below): every open PR without the `autopilot` label, and
   every open PR or issue with the label `edan-working`:
   `gh api "repos/edanglobus/jovi/pulls?state=open&per_page=100" --jq '.[]|select(all(.labels[];.name!="autopilot") or any(.labels[];.name=="edan-working"))|[.number,.title]|@tsv'`
   `gh api "repos/edanglobus/jovi/issues?state=open&labels=edan-working&per_page=100" --jq '.[]|[.number,.title]|@tsv'`
   Every backlog ID (`B07`, `b07`) in those titles is on **Edan's list**: skip it this run.
   Titles only, so a passing mention in a body ("needs B54") blocks nothing

## Hands off Edan's work

Edan builds some items himself. All PRs come from his account, so the labels tell them apart:
a PR without `autopilot` is his, and `edan-working` marks anything he is working on now.

- Never pick, build or add rows for an ID on Edan's list (step 1.5)
- Never push to, fix, merge, close, comment on or label a PR or issue with `edan-working`, even
  one with `autopilot` (Edan took it over), and never a PR without `autopilot`
- Treat files his open PRs change like any open item PR for the overlap rule in step 4
- Mention skipped IDs in the run summary, once each

## Overlap guard (runs can overlap)

All runs commit as the same account, so ownership is a label, not a guess:

- **Own a PR before you touch it.** A PR with label `autopilot-running` belongs to another run:
  don't push to it, merge it or edit it. To take a free PR: add the label
  (`gh api -X POST repos/edanglobus/jovi/issues/<n>/labels -f "labels[]=autopilot-running"`) and
  post a comment `autopilot claim <run id>`. Then list the PR's `autopilot claim` comments
  from the last 5 minutes: the one with the lowest comment id wins. If it is not yours, that run won: leave the PR
  and its label alone (the label is the winner's now).
  Remove the label when you are done with it
  (`gh api -X DELETE repos/edanglobus/jovi/issues/<n>/labels/autopilot-running`), and always
  before your run ends, even after a failure
- **Stale claim**: the claiming run's lane heartbeat is older than 90 minutes, or no heartbeat
  names its run id and the label is older than 6 hours (label event time in `issues/<n>/events`). You may remove it and take the PR
- **Claim an item**: right before opening its draft PR, list open PRs and `edan-working` issues;
  skip the item if one names its ID. Open the draft PR with `autopilot` and `autopilot-running`, then list again: if an open
  PR with a lower number names the same ID, close yours and pick another item
- **New backlog rows**: take the number when you add the row, as the highest `B` number on
  `origin/pre-develop` and in every open PR's `backlog.md`, plus one. Read open PRs' rows with
  `gh api repos/edanglobus/jovi/pulls/<n>/files --jq '.[]|select(.filename=="agent-os/product/backlog.md")|.patch'`.
  Add new rows only at the bottom of the second table, "Continued (B95 and up)", in a
  bookkeeping PR (step 4.8). If two runs took the same number, renumber the later one on `pre-develop`
- The sync PR, the promotion PR and the lane issue follow the same label rule
- Every PR autopilot opens carries `autopilot`: without it, the next run takes it for Edan's

## 2. Keep branches in sync (lane `api` only)

- `develop` has file changes `pre-develop` lacks (`git diff --quiet origin/pre-develop...origin/develop`
  fails): merge `origin/develop` into a `chore/sync-develop-<date>` branch cut from `pre-develop`,
  fix any conflict, and PR it into `pre-develop`. Merge that PR with a **merge commit**
  (`merge_method=merge`), never squash, so the merge base moves and the check passes next run.
  The merges API is refused by the proxy (403).
  No file changes (only merge commits): skip
- `pre-develop` is ahead of `develop` and no promotion PR is open: open one **as a draft** (a ready one
  runs every check again after each merge; it turns ready when the release starts), head `pre-develop`,
  base `develop`, title `chore(release): promote pre-develop <yyyy-mm-dd>`, label `autopilot`,
  body = list of merged items and their PRs. Assign and request review from `edanglobus`.
  If one is open, update its body. **Never merge it**

## 3. Tend open item PRs (oldest first, base `pre-develop`, never one with `edan-working`)

Your lane's PRs first (lane `web`: PRs whose `Touches:` are in `apps/web`), then any free one.
Claim each before you touch it. Do this before every new item, not only at the start.

1. CI red, or a `blocker:` from the AI review or Edan: hand it to `item-builder` (phase `fix`).
   After fixing AI review blockers, add the `ai-review` label once: pushes don't re-run the
   review. Answer nits in the thread, don't push for them
2. "The AI review has run" means a green `review` check run on the head sha itself, with its
   `claude[bot]` summary comment (a comment can be newer than the commit but older than its push). A
   green `review` check with no comment was skipped: its annotation says the workflow file
   differs from the default branch (`main`). Then merge nothing that needs review, open or update
   one `needs-edan` issue asking Edan to promote `pre-develop` to `develop` and `main`, and keep
   building
3. Reviewers (step 4.6) not yet run on the head, or found blockers since: run them, then
   `item-builder` (phase `fix`) for blockers. Wait for CI again (next loop if still running).
   Each `gap:` becomes a new backlog row (step 4.8) or a `needs-edan` issue if it is a product call
4. `all-checks` green, no blockers, "Matches spec: yes": squash merge:
   `gh api -X PUT repos/edanglobus/jovi/pulls/<n>/merge -f merge_method=squash`, then note the
   row and the PR's `## Learnings` for the bookkeeping PR (step 4.8).
   Sync PRs from step 2 are the exception: `merge_method=merge`

## 4. Build items, up to 5 at a time

Loop until a stop rule hits. Stop rules: 40 or more item PRs open; nothing pickable; the run is 4.5
hours old (a dead run frees its claims through the 90-minute heartbeat rule); or the run's context or quota is nearly
used. An item you can't finish properly stays a draft PR with a note on what remains.

1. **Pick.** Lane `api`: first-table rows with no phone screen. Lane `mobile`: first-table rows
   whose main work is a phone screen (they may add the API they need). Lane `web`: rows with
   Feature `Web`. A lane with nothing pickable may take a row of another lane that passes 4.2. Take the first
   `ready` row whose `Needs` are all `done`, with no open PR naming its ID, not on Edan's list
2. **Touches.** Before claiming, write the item's planned `Touches:` list: module, feature and
   screen folders (`apps/api/src/modules/jobs`, `apps/mobile/src/features/board`, `apps/web/...`)
   and DB tables it changes. Skip the row if any open PR (other lane, other run, Edan) has an
   overlapping folder or table, in its `Touches:` line or its changed files
   (`gh api repos/edanglobus/jovi/pulls/<n>/files`). **Hot shared files never count as
   overlap**: `backlog.md`, `learnings.md`, `apps/api/openapi.yaml`, contract `routes.ts`,
   `packages/shared/src/index.ts`, `business_isolation.sql`, `standards/index.yml`. Each change
   there is a few added lines, and a conflict is fixed by keeping both sides (`pnpm contract`
   for `openapi.yaml`). New migration files never overlap; the same table does
3. **Claim.** Fresh branch `claude/<slice>-<run id>` from `origin/pre-develop`. Open a **draft**
   PR into `pre-develop`, title `feat(<scope>): <slice> [b07]` (lower case; scope from
   commitlint `scope-enum`), labels `autopilot` and `autopilot-running`, body with
   `Spec: agent-os/specs/<folder>`, `Touches: ...` and `Lane: <lane>` from the start (CI reads the
   body from the push event). Do not edit `backlog.md` in item PRs
4. **Spec.** `item-builder`, phase `spec`. Approval rule: if every acceptance line traces to
   `reference/v0-acceptance.md` or `reference/product-spec.md`, write
   `Spec approved by: Edan (V0 acceptance, derived by autopilot) on <date>`. A line that needs a
   new product decision goes into a `needs-edan` issue and "Out of scope"; build the rest
5. **Red, green.** `test-writer` writes the failing tests and pushes; then `item-builder`, phase
   `build`
6. **Review.** In parallel: `code-reviewer`, `spec-verifier`, `security-reviewer` (money, auth,
   RLS, permissions, secrets), `db-reviewer` (SQL changed). Blockers: `item-builder` phase `fix`,
   then run the reviewers again (re-runs find more). Ask every subagent for a 10-line answer
7. **Ready.** Mark ready (`pulls/<n>/ccr/ready_for_review`), fill the PR template, assign
   `edanglobus`, remove your `autopilot-running` label. It merges in a later loop through step 3
8. **Bookkeeping PR.** After merges, or new rows, or learnings: one small `docs(agents)` PR from
   a fresh branch off `origin/pre-develop`, label `autopilot`: merged rows set `done`, new rows at
   the bottom, PR `## Learnings` lines added to `learnings.md`. Merge it right away. Conflict:
   cut the branch again from the new `pre-develop`, don't hand-merge
9. PATCH the heartbeat, then go to step 3 and loop

**Parallel items** (Edan, 2026-12-14: use most of each 5-hour window). A lane keeps up to **5
items in flight** at once, each at its own step of 4.3 to 4.7. Each item gets its own full clone,
`git clone https://github.com/edanglobus/jovi /tmp/jovi-<run id>-<item id>` plus `pnpm install`
(never `git worktree`), and every subagent call for it names that folder. Items in flight never
overlap each other's `Touches:` (step 4.2). Start subagents for different items in one message so
they run side by side; when one finishes, take its next step or pick a new item. Delete a clone
once its PR is ready

Edan's model rule: `item-builder` (Opus) is the only writer of production code; tests, reviews
and docs use the cheaper models set in each agent file.

**UI built for change** (Edan, 2026-12-13): he fine-tunes the UI as it grows, so every UI item
must make later changes cheap in the app, API and DB. Screens are thin: logic in hooks and the
API, text through `t()`, values from tokens and `@jovi/shared` constants, small reusable `@jovi/ui`
components, the API client typed from the contract, flags and limits in config, additive
migrations. Build from the approved designs in `design/` (`design-sync` skill). While an open PR
changes `design/`, start no UI item. A screen with no approved design in `design/`: never invent
it; set the row `blocked`, "Design missing (Edan)" (bookkeeping PR), and move on.

## 5. Never

- Push to or merge into `develop` or `main`, or merge the promotion PR
- Change repo settings, secrets, infra apply, hosted databases, or sign up for paid services
- Skip, disable or weaken a test, hook, lint rule or boundary to get green
- Build behavior the specs do not ask for, or reorder or edit other backlog rows
- Start an item after the run is 4.5 hours old, run two runs in one lane, or touch a PR another
  run has labeled
- Use a git worktree (pushing from one corrupts the repo) or run two subagents on one checkout
- Touch Edan's work: a PR without `autopilot`, or anything labeled `edan-working`

## 6. Finish

Remove `autopilot-running` from every PR you labeled and from the lane issue. End with a short
summary (it is the run's notification): lane, PRs opened, fixed and merged, the promotion PR link,
items now blocked, each new `needs-edan` issue link, and why the run stopped. If credentials or a
decision block every `ready` item, say that in the first line.
