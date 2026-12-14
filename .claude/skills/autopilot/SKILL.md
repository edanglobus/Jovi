---

name: autopilot
description: Use when a scheduled run starts or someone says "autopilot". Tends open autopilot PRs, then builds up to 20 V0 backlog items end to end on pre-develop.
---

# Autopilot run

One run = keep branches in sync, tend open PRs, then build **up to 20** new backlog items, one
after the other, within the 24-open-PR cap. Runs can overlap: follow the overlap guard. Edan is not watching.
Flow, merge rules and pace: `agent-os/decisions/0008-autopilot-pre-develop.md`.

## 1. Get the state

1. `git fetch origin develop pre-develop`
2. Read `agent-os/product/backlog.md`, `agent-os/learnings.md`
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
  don't push to it, merge it or edit it. To take a free PR: pick a random run id once per run
  (`openssl rand -hex 4`), add the label
  (`gh api -X POST repos/edanglobus/jovi/issues/<n>/labels -f "labels[]=autopilot-running"`) and
  post a comment `autopilot claim <run id>`. Then list the PR's `autopilot claim` comments
  from the last 5 minutes: the one with the lowest comment id wins. If it is not yours, that run won: leave the PR
  and its label alone (the label is the winner's now).
  Remove the label when you are done with it
  (`gh api -X DELETE repos/edanglobus/jovi/issues/<n>/labels/autopilot-running`), and always
  before your run ends, even after a failure
- **Stale claim**: a label older than 5 hours (label event time in
  `issues/<n>/events`) is from a run that died. You may remove it and take the PR
- **Claim an item**: right before opening its draft PR, list open PRs and `edan-working` issues;
  skip the item if one names its ID. Open the draft PR with `autopilot` and `autopilot-running`, then list again: if an open
  PR with a lower number names the same ID, close yours and pick another item
- **New backlog rows**: take the number when you add the row, as the highest `B` number on
  `origin/pre-develop` and in every open PR's `backlog.md`, plus one. Read open PRs' rows with
  `gh api repos/edanglobus/jovi/pulls/<n>/files --jq '.[]|select(.filename=="agent-os/product/backlog.md")|.patch'`.
  The backlog has two tables: read both when picking items, and add new rows only at the bottom
  of the second one, "Continued (B95 and up)" (three-digit ids would re-pad the first table).
  Add new rows in their own small `docs(agents)` PR, labeled `autopilot`, and merge it right away, so the number is
  taken before anyone builds on it. If two runs took the same number, the second rows PR
  conflicts or shows a duplicate on `pre-develop`: renumber it there, before anything uses it
- The sync PR and the promotion PR follow the same label rule
- Every PR autopilot opens carries `autopilot`: without it, the next run takes it for Edan's

## 2. Keep branches in sync

- `develop` has file changes `pre-develop` lacks (`git diff --quiet origin/pre-develop...origin/develop`
  fails): merge `origin/develop` into a `chore/sync-develop-<date>` branch cut from `pre-develop`,
  fix any conflict, and PR it into `pre-develop`. Merge that PR with a **merge commit**
  (`merge_method=merge`), never squash, so the merge base moves and the check passes next run.
  The merges API is refused by the proxy (403).
  No file changes (only merge commits): skip
- `pre-develop` is ahead of `develop` and no promotion PR is open: open one, head `pre-develop`,
  base `develop`, title `chore(release): promote pre-develop <yyyy-mm-dd>`, label `autopilot`,
  body = list of merged items and their PRs. Assign and request review from `edanglobus`.
  If one is open, update its body. **Never merge it**

## 3. Tend open item PRs (oldest first, base `pre-develop`, never one with `edan-working`)

1. CI red, or a `blocker:` from the AI review or Edan: check out its branch, fix with new commits,
   push. No force push. After fixing AI review blockers, add the `ai-review` label once: pushes
   don't re-run the review. Answer nits in the thread, don't push for them
2. "The AI review has run" means a `claude[bot]` summary comment newer than the head commit. A
   green `review` check with no comment was skipped: its annotation says the workflow file
   differs from the default branch (`main`). Then merge nothing that needs review, open or update
   one `needs-edan` issue asking Edan to promote `pre-develop` to `develop` and `main`, and keep
   building
3. When CI is green and the AI review has run, run on its branch: `code-reviewer`,
   `security-reviewer` (money, auth, RLS, permissions, secrets), `db-reviewer` (SQL changed) and
   `spec-verifier`. Fix every
   `blocker:`, push, wait for CI again (next run if it is still running). Each `gap:` becomes a
   new backlog row at the bottom (in the same PR) or a `needs-edan` issue if it is a product call
4. All green, no blockers, "Matches spec: yes": set its backlog row to `done` in the PR, then
   squash merge: `gh api -X PUT repos/edanglobus/jovi/pulls/<n>/merge -f merge_method=squash`.
   Sync PRs from step 2 are the exception: `merge_method=merge`

## 4. Pick and build the next item

- 24 or more item PRs still open: stop (step 6)
- **UI built for change** (Edan, 2026-12-13): he fine-tunes the UI as it grows, so every UI
  item must make later changes cheap in the app, API and DB. Screens are thin: logic in hooks and
  the API, text through `t()`, values from tokens and `@jovi/shared` constants, small reusable
  `@jovi/ui` components, the API client typed from the contract, flags and limits in config,
  additive migrations. Build from the approved designs in `design/` (`design-sync` skill). While an open PR
  changes `design/`, start no UI item: build backend items until it merges. A screen with no
  approved design in `design/`: never invent it; set the row `blocked`, "Design missing (Edan)",
  and move on. Screens use `t()` and shared constants (`standards/global/constants-and-text.md`),
  so B54 is `done` before any screen ships
- Take the first `ready` row whose `Needs` are all `done`, that has no open PR (search PR
  titles for its ID) and that is not on Edan's list (step 1.5). Nothing to pick: stop
- **No overlap with open item PRs**: skip a row that would change the same module, migration
  folder, screen folder or shared file (`backlog.md` rows aside) as an open item PR. Compare
  with `gh api repos/edanglobus/jovi/pulls/<n>/files`. Two items in one module wait for each other
- Build up to 20 items per run, one after another (Edan, 2026-12-14: up to 20 per hourly
  run, was 10, before that 3 to 4). 20 is a ceiling, not a target: every rule applies to
  each one, no rush. Start no new item once the run is 4 hours old, so its claims never reach the 5-hour stale
  limit. After an item's PR is ready for review, merge the ones step 3 allows (green CI, a real
  AI review that says ready, no reviewer blockers; nothing else) and pick the next: check the
  24-PR cap and the overlap rule again, and start from a fresh branch off `origin/pre-develop`.
  Don't start one if the run has used most of its context or quota; end with the summary
  instead. An item you can't finish properly stays a draft PR with a note on what remains
- Branch from `origin/pre-develop` (your session branch is fine, it is a `claude/` branch)
- Open a **draft** PR into `pre-develop` right away, title `feat(<scope>): <slice> [b07]`
  (lower case: commitlint checks PR titles; scope from the commitlint `scope-enum`), label
  `autopilot`, row set to `in progress`, so the next run skips it. Put the planned
  `Spec: agent-os/specs/<folder>` line in the draft body from the start: CI reads the body from
  the push event, so a body fixed later stays red until the next push
- Run `spec-first`. Approval rule for autopilot: if every acceptance line traces to
  `reference/v0-acceptance.md` or `reference/product-spec.md`, write
  `Spec approved by: Edan (V0 acceptance, derived by autopilot) on <date>`. A line that needs a
  new product decision goes into a `needs-edan` issue and "Out of scope"; build the rest
- Item adds or changes an API route: the contract comes first (`standards/api/http-contract.md`):
  `defineRoute` in `packages/shared/src/contract/`, `pnpm contract`, commit `apps/api/openapi.yaml`,
  and list the routes (method, path, access, errors) in the spec's `shape.md` before any test
- Run `implement-spec`, but base everything on `pre-develop`, not `develop`. Then run
  `spec-verifier` too and fix what it finds
- Mark the PR ready (`pulls/<n>/ccr/ready_for_review`), fill the PR template, assign
  `edanglobus`. It merges in a later run through step 3, after the AI review has run

## 5. Never

- Push to or merge into `develop` or `main`, or merge the promotion PR
- Change repo settings, secrets, infra apply, hosted databases, or sign up for paid services
- Skip, disable or weaken a test, hook, lint rule or boundary to get green
- Build behavior the specs do not ask for, or reorder or edit other backlog rows
- Start a 21st new item in the same run, or touch a PR another run has labeled
- Touch Edan's work: a PR without `autopilot`, or anything labeled `edan-working`

## 6. Finish

Remove `autopilot-running` from every PR you labeled. End with a short summary (it is the run's notification): PRs opened, fixed and merged, the
promotion PR link, items now blocked, and each new `needs-edan` issue link. If credentials or a
decision block every `ready` item, say that in the first line.
