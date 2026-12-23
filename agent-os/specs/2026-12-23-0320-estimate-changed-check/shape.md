# Shape: editing and sending an estimate check what the person saw (B486)

## Scope

Backlog B486, from the review of #734. Parent specs: `2026-12-22-1400-estimates` (B332) and
`2026-12-23-0003-estimate-seen-version` (B417), which did this for the decision by hand. The web
page reads the estimate again before a save or a send, but another save can land between that read
and the write: it is then lost, or sent to the customer unseen. The API has to check, under the lock.

B417's rules for format, precision ("Precision" in its `shape.md`) and equal, not "at or before",
hold here unchanged.

## Contract (`packages/shared/src/contract/estimates.ts`)

| Route                                              | Change                                                 |
| -------------------------------------------------- | ------------------------------------------------------ |
| `editEstimate`, PATCH `/v1/estimates/{estimateId}` | body `updatedAt`, optional; new 409 `estimate_changed` |
| `sendEstimate`, POST `.../{estimateId}/send`       | the same                                               |

- Path, access (`job.close`) and answer stay. Left out, both work as today (old app versions, B498)
- The three routes share one `seenUpdatedAt` schema
- **Order, edit**: `not_found`, `job_closed`, `estimate_frozen`, `estimate_approved`,
  `estimate_changed`, `total_too_large`
- **Order, send**: `not_found`, `job_closed`, `estimate_frozen`, `estimate_approved`, `no_lines`,
  `estimate_changed`, `no_customer_email`

## Database (`supabase/migrations/20261223220000_estimate_changed_check.sql`)

- `jobs.edit_estimate` and `jobs.send_estimate` get a last argument,
  `seen_at timestamptz default null`, with B417's condition on `current`, the row read again under the job's lock
- Drop and create, revoke and grant again, one version of each function. The default keeps the
  running API's calls (three and two arguments) working
- **Start from the newest bodies**: `edit_estimate` from `20261222140000_estimates.sql`,
  `send_estimate` from `20261223213200_tech_adds_reads.sql` (its email rule, B435, must stay)
- No table, column, index or audit change

## API (`apps/api/src/modules/jobs`)

`updatedAt` goes beside `changes`, not into `EstimateChanges`: it is not a change. The
`estimate_changed` message no longer says "before you decide".

## Repeats

- **Send**, same `Idempotency-Key` and body: the first answer, though the send itself moved
  `updatedAt`. The same key with another `updatedAt`: 409 `idempotency_key_reused`. A refusal does
  not use up the key
- **Edit** has no key. Its answer holds the new `updatedAt`, and the next edit or send uses that
  one. The same edit sent again with the old one answers `estimate_changed`, though it landed: the
  app reads again and sees its own text saved (`holdsBody`, B334)

## Web (`apps/web/src/features/estimates`)

- A save sends the `updatedAt` of the estimate the typed text started from (`base`); a send, that
  of the estimate its check showed. Never of a later read
- The reads before a save and a send stay: they tell a lost answer from someone else's change
- The send's action key holds `updatedAt` too. Else a send tried before a change and one after it
  share an Idempotency-Key
- 409 `estimate_changed` on a **send** goes the way it does for a decision: check closed, read
  again, "This estimate changed. Check it, then try again."
- 409 `estimate_changed` on a **save** shows the conflict banner that the read before it shows: the
  typed text stays, with Show the saved one. The path for a refused decision would throw the text away

## Decisions (autopilot, small and reversible)

- Any save counts as a change, the note and the valid days too, as in B417
- No merge of two people's edits

## Out of scope

- See `acceptance.md`
