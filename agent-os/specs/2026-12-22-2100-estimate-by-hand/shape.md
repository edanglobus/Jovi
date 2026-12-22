# Shape: the owner marks an estimate approved or declined by hand (B385)

## Scope

Backlog B385. Edan on #633 (2026-12-22): yes, the owner can mark an estimate approved by hand, for
example after a phone call. Declined by hand and "no customer email needed" are small additions of
the backlog row. No change after approval stays (#633, question 2). Parent spec:
`agent-os/specs/2026-12-22-1400-estimates` (B332). API and database only; the button is B334.

## Which estimates

| Status now             | By hand                                                                       |
| ---------------------- | ----------------------------------------------------------------------------- |
| `draft` with lines     | yes: it freezes as it is and goes straight to `approved` or `declined`        |
| `draft` with no lines  | 422 `no_lines`                                                                |
| `sent`                 | yes, with or without a customer email today                                   |
| `expired`              | yes: the date protects the business, and the owner may still take a yes       |
| `replaced`             | 409 `estimate_replaced`                                                       |
| `approved`, `declined` | the same decision again: 200 with the first. The other: 409 `already_decided` |

- Another version is approved: 409 `already_decided`. Job done or canceled: 409 `job_closed`; deleted: 404
- **A draft that was never sent**: `send` needs a customer email, so a phone yes must not go through
  `send`. The draft is frozen by the decision. `sentAt` and `validUntil` stay null, because nothing
  was sent, and no `EstimateSent` is written (its listener would email the customer)
- Deciding a draft does to the version before it what `send` does: `sent` becomes `replaced`, so
  its old email link can't be approved after the customer answered the newer price
- Approve does what the link does, in one transaction: status, `decided_at`, the job's
  `quoted_price_cents` becomes the total, `EstimateDecided`. Decline leaves the price alone
- A declined one is not flipped to approved: revise it, then approve the new draft by hand

## Contract (`packages/shared/src/contract/estimates.ts`)

| id                     | method, path                             | access         | answer           |
| ---------------------- | ---------------------------------------- | -------------- | ---------------- |
| `decideEstimateByHand` | POST `/v1/estimates/{estimateId}/decide` | `job.view_all` | 200 `{estimate}` |

- Body: `businessId`, `decision` (`approved`, `declined`), `how` (`phone`, `in_person`, `message`),
  `totalCents` (the total on the screen). Idempotent (`Idempotency-Key`)
- Errors, checked in this order: 404 `not_found`; the same decision again answers 200;
  409 `already_decided`; 409 `job_closed`; 409 `estimate_replaced`; 422 `no_lines`;
  409 `total_changed`
- Every estimate answer gets two fields: `decidedHow` (`email_link`, `phone`, `in_person`,
  `message` or null) and `decidedBy` (user id, null for the link). The spec step can't put them in
  `estimateSchema` without breaking the served routes, so they sit in `decisionFields`; the red
  step spreads them into `estimateSchema` and drops the `.extend` in the new route
- `sendEstimate` and the others may have a stored answer (`Idempotency-Key`) from before the two
  fields. Reading a stored answer treats a missing one as null

## Database (`supabase/migrations/20261223000000_estimate_by_hand.sql`)

The new key's index is in `20261223000100`, the new constraints are validated in
`20261223000200` (`standards/database/migrations.md`: each in its own file).

- `jobs.estimates` gets `decided_how text` and `decided_by uuid` (references `identity.users`, with
  an index). When is the `decided_at` it has. Rows already decided get `decided_how = 'email_link'`
- Checks: `decided_how` is in the list and set exactly when `decided_at` is; `decided_by` is set
  exactly when `decided_how` is a way by hand; `sent_at` and `valid_until` are null together; a
  draft has no `sent_at`; `sent` and `replaced` have one; a decided row without one has a
  `decided_by`. These replace the old "sent fields are set exactly when not a draft" check
- `audit.columns`: both new columns, not personal. The audit trigger logs the change
- `jobs.keep_estimate_frozen`: a draft may also go to `approved` or `declined` when `decided_by` is
  set, and that update changes no line, price, rate, note or date but the decision. The three
  decision fields are written only with the move to `approved` or `declined`, never after
  (today `decided_at` is not guarded). The erase window stays as it is
- New `jobs.decide_estimate_by_hand(business, estimate_id, decision, how, total_cents)`, definer,
  `jovi_api` only, as the caller: `jobs.estimate_job` (live member, `job.close`, job lock) and a
  live `platform.can(..., 'job.view_all')` first, else 42501. Bad `decision` or `how`: 22023.
  `decided_by` is `auth.uid()`, never an input. Answers `decided` with `jobs.estimate_answer`, or
  the outcome
- `jobs.decide_estimate` (the link, no caller) keeps its rules and answer, and saves
  `decided_how = 'email_link'`. Both use one ungranted helper for the write (status, decision
  fields, price, event), so the two results can't drift apart
- `jobs.estimate_answer` adds `decided_how` and `decided_by`

## Event

`EstimateDecided {estimateId, decision}`, the same name and payload, ids only. B333's listeners
that need who or how read them from the estimate, for example to not tell the owner about their
own tap. After the save the API runs `deliverDue`, as `decideEstimate` does.

## Decisions (autopilot, small and reversible)

- Only the owner: the parts are a live `job.view_all` and `job.close`, like cancel. A tech, even on
  their own job, gets 403. No new permission key: no role needs one without the other in V0
- `how` is a short list, not free text: free text could hold customer details to erase
- `totalCents` in the body: a tech may edit a draft while the owner is on the phone, and approval
  can't be undone, so the owner approves only the price they see. Only the total is compared: a
  changed line text with the same sum is not caught (a backlog row will cover it)
- Expired may be decided by hand; the customer's link still can't
- First decision wins: link and hand wait on the job's lock. The same decision again keeps the
  first who, when and how

## Out of scope

- The button and the "are you sure" step (B334); notices (B333)
- See `acceptance.md`
