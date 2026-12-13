---

name: autopilot
description: Use when a scheduled run starts or someone says "autopilot". Tends open autopilot PRs, then builds the next V0 backlog item end to end on pre-develop.
---

# Autopilot run

One run = keep branches in sync, tend open PRs, then build up to **2** new backlog items, one
after the other. Runs start every hour (Claude Max plan), so a run may still be going when the
next starts: follow the overlap guard. Edan is not watching. Flow and merge rules: `agent-os/decisions/0008-autopilot-pre-develop.md`.

## 1. Get the state

1. `git fetch origin develop pre-develop`
2. Read `agent-os/product/backlog.md`, `agent-os/learnings.md`
3. Open autopilot PRs:
   `gh api "repos/edanglobus/jovi/pulls?state=open&per_page=100" --jq '.[]|select(any(.labels[];.name=="autopilot"))|[.number,.head.ref,.base.ref,.title]|@tsv'`
4. Open issues labeled `needs-edan` (questions still waiting)

## Overlap guard (runs can overlap)

- Every run commits as the same account, so tell runs apart by memory: keep a list of the PR
  numbers you opened or pushed to **in this run**. Those are yours
- **A PR is busy** when its newest commit or its creation is under 45 minutes old and it is not
  on your list. Don't push to a busy PR or merge it; another run owns it. Check with
  `gh api repos/edanglobus/jovi/commits/$(gh api repos/edanglobus/jovi/pulls/<n> --jq .head.sha) --jq .commit.committer.date`
  (the head commit; the commits list stops at 30). A run waiting on CI pushes nothing, so recheck
  right before you push or merge
- **Claim an item before you build it**: open its draft PR first (step 4). Right before that,
  list open PRs again; if one already names the item ID, pick another item
- **New backlog rows** take the next free number: the highest `B` number in `backlog.md` on
  `origin/pre-develop` and in every open PR, plus one. Right before you merge a PR that adds rows,
  fetch `pre-develop` again; if the number was taken meanwhile, renumber in a new commit
- The sync PR and the promotion PR are touched by one run at a time: skip them when busy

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

## 3. Tend open item PRs (oldest first, base `pre-develop`)

1. CI red, or a `blocker:` from the AI review or Edan: check out its branch, fix with new commits,
   push. No force push
2. When CI is green and the AI review has run, run on its branch: `code-reviewer`,
   `security-reviewer` (money, auth, RLS, permissions, secrets) and `spec-verifier`. Fix every
   `blocker:`, push, wait for CI again (next run if it is still running). Each `gap:` becomes a
   new backlog row at the bottom (in the same PR) or a `needs-edan` issue if it is a product call
3. All green, no blockers, "Matches spec: yes": set its backlog row to `done` in the PR, then
   squash merge: `gh api -X PUT repos/edanglobus/jovi/pulls/<n>/merge -f merge_method=squash`.
   Sync PRs from step 2 are the exception: `merge_method=merge`

## 4. Pick and build the next item

- 6 or more item PRs still open: stop (step 6)
- Take the first `ready` row whose `Needs` are all `done` and that has no open PR (search PR
  titles for its ID). Nothing to pick: stop
- **No overlap with open item PRs**: skip a row that would change the same module, migration
  folder, screen folder or shared file (`backlog.md` rows aside) as an open item PR. Compare
  with `gh api repos/edanglobus/jovi/pulls/<n>/files`. Two items in one module wait for each other
- After the first item's PR is ready for review, pick a second item the same way, from a fresh
  branch off `origin/pre-develop`. Don't start it if the run has used most of its context; end
  with the summary instead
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
- Start a third new item in the same run, or work on a busy PR (overlap guard)

## 6. Finish

End with a short summary (it is the run's notification): PRs opened, fixed and merged, the
promotion PR link, items now blocked, and each new `needs-edan` issue link. If credentials or a
decision block every `ready` item, say that in the first line.
